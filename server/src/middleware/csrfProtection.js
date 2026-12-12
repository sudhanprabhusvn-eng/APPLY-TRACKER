import { AUTH_COOKIE_NAME } from '../utils/cookies.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') {
    return null;
  }
  try {
    const { origin } = new URL(value);
    return origin && origin !== 'null' ? origin : null;
  } catch {
    return null;
  }
}

/**
 * Fail-closed CSRF verification on cookie-authenticated state-changing requests.
 * Checks Origin (preferred) or Referer against CLIENT_URL, rejecting missing headers,
 * mismatched origins, and opaque origins (`Origin: null`, `file://`).
 * Bearer-only API requests without an auth cookie pass through.
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function csrfProtection(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  const hasAuthCookie = Boolean(req.cookies?.[AUTH_COOKIE_NAME]);
  if (!hasAuthCookie) {
    return next();
  }

  const originHeader = req.get('origin');
  const refererHeader = req.get('referer');
  const rawHeader = originHeader !== undefined ? originHeader : refererHeader;

  if (!rawHeader) {
    return res.status(403).json({
      success: false,
      message: 'Cross-site request blocked',
    });
  }

  const requestOrigin = normalizeOrigin(rawHeader);
  const allowedOrigin = normalizeOrigin(process.env.CLIENT_URL || 'http://localhost:5173');

  if (!requestOrigin || !allowedOrigin || requestOrigin !== allowedOrigin) {
    return res.status(403).json({
      success: false,
      message: 'Cross-site request blocked',
    });
  }

  return next();
}
