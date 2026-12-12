import User from '../models/User.js';
import { formatUser } from '../services/authService.js';
import { AUTH_COOKIE_NAME } from '../utils/cookies.js';
import { verifyAccessToken } from '../utils/jwt.js';

export function extractCredentials(req) {
  const rawCookie = req.cookies?.[AUTH_COOKIE_NAME];
  const cookieToken =
    typeof rawCookie === 'string' && rawCookie.trim().length > 0 ? rawCookie.trim() : null;
  const authHeader = req.get('authorization');

  if (cookieToken && authHeader !== undefined) {
    return {
      token: null,
      authMethod: null,
      error: 'Conflicting authentication credentials',
    };
  }

  if (cookieToken) {
    return { token: cookieToken, authMethod: 'cookie', error: null };
  }

  if (authHeader === undefined) {
    return { token: null, authMethod: null, error: null };
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return { token: null, authMethod: null, error: 'Invalid authentication token' };
  }

  return { token: parts[1], authMethod: 'bearer', error: null };
}

/**
 * Builds reusable JWT authentication middleware supporting HTTP-only cookies
 * and optional Bearer Authorization headers. Rejects conflicting dual credentials.
 * @param {{ UserModel?: typeof User, verifyToken?: typeof verifyAccessToken }} [deps]
 * @returns {import('express').RequestHandler}
 */
export function createAuthenticateMiddleware(deps = {}) {
  const UserModel = deps.UserModel ?? User;
  const verifyToken = deps.verifyToken ?? verifyAccessToken;

  return async (req, res, next) => {
    const { token, authMethod, error: headerError } = extractCredentials(req);

    if (headerError) {
      return res.status(401).json({
        success: false,
        message: headerError,
      });
    }

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (err) {
      if (err?.name === 'TokenExpiredError') {
        return res.status(401).json({
          success: false,
          message: 'Authentication token has expired',
        });
      }
      if (err?.name === 'JsonWebTokenError' || err?.name === 'NotBeforeError' || err?.statusCode === 401) {
        return res.status(401).json({
          success: false,
          message: 'Invalid authentication token',
        });
      }
      return next(err);
    }

    try {
      const user = await UserModel.findById(decoded.sub);
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Authentication failed: user no longer exists',
        });
      }

      const userTokenVersion = user.tokenVersion ?? 0;
      const decodedTokenVersion = decoded.tokenVersion ?? 0;
      if (decodedTokenVersion !== userTokenVersion) {
        return res.status(401).json({
          success: false,
          message: 'Authentication token is no longer valid',
        });
      }

      req.user = formatUser(user);
      req.authMethod = authMethod;
      return next();
    } catch (err) {
      if (err?.name === 'CastError') {
        return res.status(401).json({
          success: false,
          message: 'Invalid authentication token',
        });
      }
      return next(err);
    }
  };
}

export const authenticate = createAuthenticateMiddleware();
