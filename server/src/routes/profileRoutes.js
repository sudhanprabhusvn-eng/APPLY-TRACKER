import { Router } from 'express';
import { updateProfile } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { apiRateLimiter } from '../middleware/rateLimiters.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { updateProfileSchema } from '../validators/authValidators.js';

/**
 * Builds the profile management router.
 * Enforces rate limiting, database readiness, CSRF checks, JWT authentication, and strict body validation.
 * @param {{
 *   rateLimiter?: import('express').RequestHandler,
 *   dbGuard?: import('express').RequestHandler,
 *   authGuard?: import('express').RequestHandler,
 *   csrfGuard?: import('express').RequestHandler,
 *   controller?: { updateProfile: any }
 * }} [options]
 */
export function createProfileRoutes(options = {}) {
  const router = Router();
  const limiter = options.rateLimiter ?? apiRateLimiter;
  const dbGuard = options.dbGuard ?? requireDatabase;
  const authGuard = options.authGuard ?? authenticate;
  const csrfGuard = options.csrfGuard ?? csrfProtection;
  const controller = options.controller ?? { updateProfile };

  router.use(limiter);
  router.use(dbGuard);
  router.use(csrfGuard);
  router.use(authGuard);

  router.patch('/', validateRequest(updateProfileSchema), controller.updateProfile);

  return router;
}

export default createProfileRoutes();
