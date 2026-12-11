import User from '../models/User.js';
import { formatUser } from '../services/authService.js';
import { AUTH_COOKIE_NAME } from '../utils/cookies.js';
import { verifyAccessToken } from '../utils/jwt.js';

function extractToken(req) {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim().length > 0) {
    return { token: cookieToken.trim(), error: null };
  }

  const authHeader = req.get('authorization');
  if (!authHeader) {
    return { token: null, error: null };
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer' || !parts[1]) {
    return { token: null, error: 'Invalid authentication token' };
  }

  return { token: parts[1], error: null };
}

/**
 * Builds reusable JWT authentication middleware supporting HTTP-only cookies
 * and optional Bearer Authorization headers.
 * @param {{ UserModel?: typeof User, verifyToken?: typeof verifyAccessToken }} [deps]
 * @returns {import('express').RequestHandler}
 */
export function createAuthenticateMiddleware(deps = {}) {
  const UserModel = deps.UserModel ?? User;
  const verifyToken = deps.verifyToken ?? verifyAccessToken;

  return async (req, res, next) => {
    const { token, error: headerError } = extractToken(req);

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

      req.user = formatUser(user);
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
