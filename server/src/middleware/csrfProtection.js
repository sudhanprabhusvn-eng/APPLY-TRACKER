import { AUTH_COOKIE_NAME } from '../utils/cookies.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function normalizeOrigin(value) {
  if (!value || typeof value !== 'string') {
    return null;
  }
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * Verifies Origin/Referer on cookie-authenticated state-changing requests
 * to defend against cross-site request forgery alongside SameSite=Lax cookies.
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

  const requestOrigin = normalizeOrigin(req.get('origin') || req.get('referer'));
  if (!requestOrigin) {
    return next();
  }

  const allowedOrigin = normalizeOrigin(process.env.CLIENT_URL || 'http://localhost:5173');
  if (allowedOrigin && requestOrigin !== allowedOrigin) {
    return res.status(403).json({
      success: false,
      message: 'Cross-site request blocked',
    });
  }

  return next();
}
