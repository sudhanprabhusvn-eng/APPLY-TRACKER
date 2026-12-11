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

export const authRateLimiter = createAuthRateLimiter();
