import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

/**
 * Builds a rate limiter middleware for authentication routes.
 * @param {Partial<import('express-rate-limit').Options>} [overrides]
 */
export function createAuthRateLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
    },
    ...overrides,
  });
}

/**
 * Builds a dedicated, stricter rate limiter for authenticated password changes,
 * keying by authenticated user identity combined with normalized client IP.
 * @param {Partial<import('express-rate-limit').Options>} [overrides]
 */
export function createPasswordChangeRateLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) =>
      `${req.user?.id || 'anonymous'}:${ipKeyGenerator(req.ip || '127.0.0.1')}`,
    message: {
      success: false,
      message: 'Too many password change attempts. Please try again later.',
    },
    ...overrides,
  });
}

/**
 * Builds a general API rate limiter middleware for authenticated resource routes.
 * @param {Partial<import('express-rate-limit').Options>} [overrides]
 */
export function createApiRateLimiter(overrides = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests. Please try again later.',
    },
    ...overrides,
  });
}

export const authRateLimiter = createAuthRateLimiter();
export const passwordChangeRateLimiter = createPasswordChangeRateLimiter();
export const apiRateLimiter = createApiRateLimiter();
