import { rateLimit } from 'express-rate-limit';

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
export const apiRateLimiter = createApiRateLimiter();
