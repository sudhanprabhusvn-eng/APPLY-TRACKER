import jwt from 'jsonwebtoken';
import { AppError } from './AppError.js';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new AppError('JWT authentication is not configured on the server.', 500);
  }
  return secret;
}

export function getJwtExpiresIn() {
  return process.env.JWT_EXPIRES_IN?.trim() || '7d';
}

/**
 * Signs a JWT access token for an authenticated user.
 * @param {{ sub: string, email: string }} payload
 * @param {string | number} [expiresInOverride]
 * @returns {string}
 */
export function signAccessToken(payload, expiresInOverride = undefined) {
  const secret = getJwtSecret();
  const expiresIn = expiresInOverride ?? getJwtExpiresIn();

  return jwt.sign(payload, secret, {
    expiresIn,
    algorithm: 'HS256',
  });
}

/**
 * Verifies a JWT access token and returns its decoded payload.
 * @param {string} token
 * @returns {import('jsonwebtoken').JwtPayload}
 */
export function verifyAccessToken(token) {
  const secret = getJwtSecret();
  const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });

  if (!decoded || typeof decoded !== 'object' || typeof decoded.sub !== 'string' || !decoded.sub) {
    throw new AppError('Invalid authentication token', 401);
  }

  return decoded;
}
