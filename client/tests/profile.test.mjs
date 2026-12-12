import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '../src/services/api.js';
import profileService from '../src/services/profileService.js';
import { ApiError } from '../src/utils/apiError.js';
import {
  validatePasswordChangeForm,
  validateProfileForm,
} from '../src/utils/profileValidation.js';
import { resolveEffectiveTheme } from '../src/utils/theme.js';
import { loadClientTestBundle } from './testBundleHelper.mjs';

const { mod: bundle, cleanup } = await loadClientTestBundle(
  'applytrack-profile-test-bundle',
  `
    export { ProfilePage } from './src/pages/profile/ProfilePage.jsx';
    export { SettingsPage } from './src/pages/profile/SettingsPage.jsx';
    export { ThemeSelector } from './src/components/profile/ThemeSelector.jsx';
    export { AuthContext } from './src/context/AuthContext.jsx';
  `
);

const { ProfilePage, SettingsPage, ThemeSelector, AuthContext } = bundle;

after(cleanup);

test('profileService updates allowed profile fields safely and handles password rotation or wrong password 401', async () => {
  const origAdapter = apiClient.defaults.adapter;
  try {
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/profile' && config.method === 'patch') {
        const parsed = JSON.parse(config.data);
        assert.deepEqual(Object.keys(parsed).sort(), ['name', 'themePreference']);
        assert.equal(parsed.email, undefined);
        return {
          status: 200,
          statusText: '200',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Profile updated successfully',
            data: {
              user: {
                id: 'u-1',
                name: parsed.name,
                email: 'sudhan@example.com',
                themePreference: parsed.themePreference,
              },
            },
          },
        };
      }

      if (config.url === '/auth/password' && config.method === 'patch') {
        const parsed = JSON.parse(config.data);
        assert.equal(parsed.confirmNewPassword, undefined);
        if (parsed.currentPassword === 'WrongPass!') {
          const err = new Error('Unauthorized');
          err.config = config;
          err.request = {};
          err.response = {
            status: 401,
            statusText: '401',
            headers: {},
            config,
            data: { success: false, message: 'Current password is incorrect' },
          };
          throw err;
        }
        return {
          status: 200,
          statusText: '200',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Password updated successfully',
            data: {
              user: { id: 'u-1', name: 'Sudhan', email: 'sudhan@example.com', themePreference: 'dark' },
            },
          },
        };
      }

      throw new Error(`Unexpected request ${config.method} ${config.url}`);
    };

    const updated = await profileService.updateProfile({
      name: '  Sudhan Updated ',
      themePreference: 'dark',
      email: 'ignored@hacker.com',
      tokenVersion: 99,
    });
    assert.equal(updated.user.name, 'Sudhan Updated');
    assert.equal(updated.user.themePreference, 'dark');

    await assert.rejects(
      () =>
        profileService.changePassword({
          currentPassword: 'WrongPass!',
          newPassword: 'NewStrongPassword123!',
        }),
      (err) => err instanceof ApiError && err.status === 401 && err.message === 'Current password is incorrect'
    );

    const rotated = await profileService.changePassword({
      currentPassword: 'OldPassword123!',
      newPassword: 'NewStrongPassword123!',
    });
    assert.equal(rotated.message, 'Password updated successfully');
    assert.equal(rotated.user.id, 'u-1');
  } finally {
    apiClient.defaults.adapter = origAdapter;
  }
});

test('validateProfileForm and validatePasswordChangeForm enforce name, theme, mismatch, sameness, and 72-byte ceiling', () => {
  const badProfile = validateProfileForm({ name: 'A', themePreference: 'neon' });
  assert.equal(badProfile.isValid, false);
  assert.equal(badProfile.errors.name, 'Name must be at least 2 characters');
  assert.match(badProfile.errors.themePreference, /Theme preference must be one of/);

  const validProfile = validateProfileForm({ name: '  Alex Rivera ', themePreference: 'dark' });
  assert.equal(validProfile.isValid, true);
  assert.deepEqual(validProfile.payload, { name: 'Alex Rivera', themePreference: 'dark' });

  const samePassword = validatePasswordChangeForm({
    currentPassword: 'SamePassword123!',
    newPassword: 'SamePassword123!',
    confirmNewPassword: 'SamePassword123!',
  });
  assert.equal(samePassword.isValid, false);
  assert.equal(samePassword.errors.newPassword, 'New password must be different from current password');

  const multibyteOver = '🚀'.repeat(19); // 76 UTF-8 bytes
  const tooLongBytes = validatePasswordChangeForm({
    currentPassword: 'CurrentPassword123!',
    newPassword: multibyteOver,
    confirmNewPassword: 'different',
  });
  assert.equal(tooLongBytes.isValid, false);
  assert.equal(tooLongBytes.errors.newPassword, 'New password must not exceed 72 UTF-8 bytes');
  assert.equal(tooLongBytes.errors.confirmNewPassword, 'Passwords do not match');

  const validPassword = validatePasswordChangeForm({
    currentPassword: 'OldPassword123!',
    newPassword: 'NewPassword123!',
    confirmNewPassword: 'NewPassword123!',
  });
  assert.equal(validPassword.isValid, true);
});

test('Theme resolver and Profile/Settings pages render user details, read-only email, theme options, and security controls', () => {
  assert.equal(resolveEffectiveTheme('dark'), 'dark');
  assert.equal(resolveEffectiveTheme('light'), 'light');
  assert.equal(resolveEffectiveTheme('system'), 'light');

  const authVal = {
    user: {
      id: 'u-1',
      name: 'Alex Rivera',
      email: 'alex@example.com',
      themePreference: 'dark',
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    isAuthenticated: true,
    isLoading: false,
    authError: null,
    login: async () => ({}),
    register: async () => ({}),
    logout: async () => ({}),
    refreshSession: async () => null,
    updateUser: () => {},
    clearError: () => {},
  };

  const profileHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: authVal },
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(ProfilePage)
      )
    )
  );
  assert.match(profileHtml, /Alex Rivera/);
  assert.match(profileHtml, /alex@example\.com/);
  assert.match(profileHtml, /readOnly=""/);
  assert.match(profileHtml, /Update Password/);

  const settingsHtml = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      { value: authVal },
      React.createElement(
        MemoryRouter,
        null,
        React.createElement(SettingsPage)
      )
    )
  );
  assert.match(settingsHtml, /Appearance/);
  assert.match(settingsHtml, /HTTP-Only Cookie Session Active/);
  assert.match(settingsHtml, /Sign out of ApplyTrack/);

  const themeHtml = renderToStaticMarkup(
    React.createElement(ThemeSelector, { value: 'dark' })
  );
  assert.match(themeHtml, /aria-checked="true"/);
});
