import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import {
  buildLoginRedirectState,
  getSafeRedirectTarget,
} from '../src/utils/authNavigation.js';
import { ApiError } from '../src/utils/apiError.js';
import { ROUTES } from '../src/utils/routes.js';
import { loadClientTestBundle } from './testBundleHelper.mjs';

const { mod: bundle, cleanup } = await loadClientTestBundle(
  'applytrack-routing-test-bundle',
  `
    export { AppRoutes } from './src/App.jsx';
    export { AuthContext } from './src/context/AuthContext.jsx';
    export { ProtectedRoute } from './src/components/auth/ProtectedRoute.jsx';
    export { GuestRoute } from './src/components/auth/GuestRoute.jsx';
  `
);
const { AppRoutes, AuthContext } = bundle;

after(cleanup);

function createAuthValue(overrides = {}) {
  return {
    user: null,
    isAuthenticated: false,
    isLoading: false,
    authError: null,
    login: async () => ({}),
    register: async () => ({ authenticated: false }),
    logout: async () => ({ message: 'Logged out successfully' }),
    refreshSession: async () => null,
    clearError: () => {},
    ...overrides,
  };
}

function renderAtPath(initialEntry, authOverrides = {}) {
  const authValue = createAuthValue(authOverrides);
  return renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: authValue },
      React.createElement(
        MemoryRouter,
        { initialEntries: [initialEntry] },
        React.createElement(AppRoutes)
      )
    )
  );
}

test('authNavigation preserves internal redirect paths with query/hash and blocks loops or external URLs', () => {
  const state = buildLoginRedirectState({
    pathname: '/applications/new',
    search: '?source=nav',
    hash: '#details',
  });
  assert.deepEqual(state, {
    from: {
      pathname: '/applications/new',
      search: '?source=nav',
      hash: '#details',
    },
  });

  assert.equal(getSafeRedirectTarget(state.from), '/applications/new?source=nav#details');
  assert.equal(getSafeRedirectTarget('/interviews'), '/interviews');
  assert.equal(getSafeRedirectTarget('/login'), ROUTES.DASHBOARD);
  assert.equal(getSafeRedirectTarget('/register?ref=home'), ROUTES.DASHBOARD);
  assert.equal(getSafeRedirectTarget('//evil.example.com'), ROUTES.DASHBOARD);
  assert.equal(getSafeRedirectTarget('https://evil.example.com'), ROUTES.DASHBOARD);
  assert.equal(getSafeRedirectTarget(null), ROUTES.DASHBOARD);
});

test('ProtectedRoute waits on loading state and never renders protected content while unauthenticated', () => {
  const protectedPaths = [
    '/dashboard',
    '/applications',
    '/applications/new',
    '/applications/507f1f77bcf86cd799439011',
    '/applications/507f1f77bcf86cd799439011/edit',
    '/interviews',
    '/analytics',
    '/profile',
    '/settings',
  ];

  for (const targetPath of protectedPaths) {
    const loadingHtml = renderAtPath(targetPath, { isLoading: true, isAuthenticated: false });
    assert.match(loadingHtml, /Verifying your session\.\.\./);
    assert.doesNotMatch(loadingHtml, /Route foundation active/);
    assert.doesNotMatch(loadingHtml, /Sign out/);

    const unauthedHtml = renderAtPath(targetPath, { isLoading: false, isAuthenticated: false });
    assert.equal(unauthedHtml, '');
  }
});

test('Protected routes render full AppLayout with user identity and Logout control when authenticated', () => {
  const authedUser = {
    id: 'user-1',
    name: 'Sudhan Prabhu',
    email: 'sudhan@example.com',
  };

  const dashboardHtml = renderAtPath('/dashboard', {
    isLoading: false,
    isAuthenticated: true,
    user: authedUser,
  });
  assert.match(dashboardHtml, /Sudhan Prabhu/);
  assert.match(dashboardHtml, /sudhan@example\.com/);
  assert.match(dashboardHtml, /Sign out/);
  assert.match(dashboardHtml, /Welcome back, Sudhan/);
  assert.match(dashboardHtml, /View Applications/);

  const appsHtml = renderAtPath('/applications', {
    isLoading: false,
    isAuthenticated: true,
    user: authedUser,
  });
  assert.match(appsHtml, /Export CSV/);
  assert.match(appsHtml, /Add Application/);

  const interviewsHtml = renderAtPath('/interviews', {
    isLoading: false,
    isAuthenticated: true,
    user: authedUser,
  });
  assert.match(interviewsHtml, /Schedule Interview/);

  const analyticsHtml = renderAtPath('/analytics', {
    isLoading: false,
    isAuthenticated: true,
    user: authedUser,
  });
  assert.match(analyticsHtml, /Last 6 Months/);

  const profileHtml = renderAtPath('/profile', {
    isLoading: false,
    isAuthenticated: true,
    user: authedUser,
  });
  assert.match(profileHtml, /Profile Information/);
  assert.match(profileHtml, /Password &amp; Security/);

  const settingsHtml = renderAtPath('/settings', {
    isLoading: false,
    isAuthenticated: true,
    user: authedUser,
  });
  assert.match(settingsHtml, /Appearance/);
  assert.match(settingsHtml, /Session &amp; Security/);

  const detailHtml = renderAtPath('/applications/app-42', {
    isLoading: false,
    isAuthenticated: true,
    user: authedUser,
  });
  assert.match(detailHtml, /Application Details/);
  assert.match(detailHtml, /Loading records/);
});

test('GuestRoute blocks authenticated users on /login and /register and allows guests', () => {
  const guestLoginHtml = renderAtPath('/login', { isLoading: false, isAuthenticated: false });
  assert.match(guestLoginHtml, /Sign in to ApplyTrack/);

  const guestRegisterHtml = renderAtPath('/register', { isLoading: false, isAuthenticated: false });
  assert.match(guestRegisterHtml, /Create your ApplyTrack account/);

  const loadingGuestHtml = renderAtPath('/login', { isLoading: true, isAuthenticated: false });
  assert.match(loadingGuestHtml, /Loading authentication\.\.\./);
  assert.doesNotMatch(loadingGuestHtml, /Sign in to ApplyTrack/);

  const authedLoginHtml = renderAtPath('/login', {
    isLoading: false,
    isAuthenticated: true,
    user: { id: 'u-1', name: 'Sudhan', email: 'sudhan@example.com' },
  });
  assert.equal(authedLoginHtml, '');

  const authedRegisterHtml = renderAtPath('/register', {
    isLoading: false,
    isAuthenticated: true,
    user: { id: 'u-1', name: 'Sudhan', email: 'sudhan@example.com' },
  });
  assert.equal(authedRegisterHtml, '');
});

test('Public SystemStatusPage (/) and NotFoundPage (*) remain accessible cleanly', () => {
  const homeGuestHtml = renderAtPath('/', { isLoading: false, isAuthenticated: false });
  assert.match(homeGuestHtml, /Frontend Foundation/);
  assert.match(homeGuestHtml, /Sign In/);
  assert.doesNotMatch(homeGuestHtml, /Sign out/);

  const notFoundHtml = renderAtPath('/nonexistent-route', {
    isLoading: false,
    isAuthenticated: false,
  });
  assert.match(notFoundHtml, /Page not found/);
  assert.match(notFoundHtml, /\/nonexistent-route/);
});

test('LoginPage displays post-logout success message, failed-logout error, and 401 session-expiry error', () => {
  const afterLogoutHtml = renderAtPath(
    {
      pathname: '/login',
      state: { successMessage: 'Logged out successfully' },
    },
    { isLoading: false, isAuthenticated: false }
  );
  assert.match(afterLogoutHtml, /Logged out successfully/);

  const failedLogoutHtml = renderAtPath(
    {
      pathname: '/login',
      state: {
        errorMessage:
          'Signed out of this browser, but server-side logout failed (Network Error). Your session cookie may still be active until it expires.',
      },
    },
    { isLoading: false, isAuthenticated: false }
  );
  assert.match(failedLogoutHtml, /server-side logout failed/i);

  const expiredHtml = renderAtPath('/login', {
    isLoading: false,
    isAuthenticated: false,
    authError: new ApiError('Your session expired. Please sign in again.', { status: 401 }),
  });
  assert.match(expiredHtml, /Your session expired/);
});
