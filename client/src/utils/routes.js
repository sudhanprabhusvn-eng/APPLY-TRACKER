export const ROUTES = Object.freeze({
  HOME: '/',
  LOGIN: '/login',
  REGISTER: '/register',
  DASHBOARD: '/dashboard',
  APPLICATIONS: '/applications',
  APPLICATIONS_NEW: '/applications/new',
  APPLICATION_DETAIL: '/applications/:id',
  APPLICATION_EDIT: '/applications/:id/edit',
  INTERVIEWS: '/interviews',
  ANALYTICS: '/analytics',
  PROFILE: '/profile',
  SETTINGS: '/settings',
});

export function getApplicationDetailRoute(id) {
  return `/applications/${encodeURIComponent(id)}`;
}

export function getApplicationEditRoute(id) {
  return `/applications/${encodeURIComponent(id)}/edit`;
}

export const APP_NAV_ITEMS = [
  { label: 'Dashboard', to: ROUTES.DASHBOARD, icon: 'dashboard' },
  { label: 'Applications', to: ROUTES.APPLICATIONS, icon: 'applications' },
  { label: 'Interviews', to: ROUTES.INTERVIEWS, icon: 'interviews' },
  { label: 'Analytics', to: ROUTES.ANALYTICS, icon: 'analytics' },
  { label: 'Profile', to: ROUTES.PROFILE, icon: 'profile' },
  { label: 'Settings', to: ROUTES.SETTINGS, icon: 'settings' },
];
