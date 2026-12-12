import { ROUTES } from './routes.js';

const AUTH_ROUTES = new Set([ROUTES.LOGIN, ROUTES.REGISTER]);

/**
 * Serializes the current React Router location into plain route state for post-login restoration.
 * @param {{ pathname?: string, search?: string, hash?: string } | null | undefined} location
 */
export function buildLoginRedirectState(location) {
  if (!location || typeof location.pathname !== 'string') {
    return undefined;
  }

  return {
    from: {
      pathname: location.pathname,
      search: typeof location.search === 'string' ? location.search : '',
      hash: typeof location.hash === 'string' ? location.hash : '',
    },
  };
}

/**
 * Resolves a safe internal redirect path from location state `from`, falling back to /dashboard
 * and preventing open redirects or loops back into /login or /register.
 * @param {string | { pathname?: string, search?: string, hash?: string } | null | undefined} from
 * @param {string} [fallback]
 * @returns {string}
 */
export function getSafeRedirectTarget(from, fallback = ROUTES.DASHBOARD) {
  if (!from) {
    return fallback;
  }

  let candidate = '';
  if (typeof from === 'string') {
    candidate = from.trim();
  } else if (typeof from === 'object' && typeof from.pathname === 'string') {
    candidate = `${from.pathname}${from.search || ''}${from.hash || ''}`.trim();
  }

  if (!candidate || !candidate.startsWith('/') || candidate.startsWith('//')) {
    return fallback;
  }

  const pathnameOnly = candidate.split(/[?#]/)[0];
  if (AUTH_ROUTES.has(pathnameOnly)) {
    return fallback;
  }

  return candidate;
}
