import { Router } from 'express';
import { getDashboard } from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { apiRateLimiter } from '../middleware/rateLimiters.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { validateQuery } from '../middleware/validateRequest.js';
import { dashboardQuerySchema } from '../validators/analyticsValidators.js';

/**
 * Builds the dashboard analytics router.
 * Enforces rate limiting, database readiness, CSRF protection, and JWT authentication.
 * @param {{
 *   rateLimiter?: import('express').RequestHandler,
 *   dbGuard?: import('express').RequestHandler,
 *   authGuard?: import('express').RequestHandler,
 *   csrfGuard?: import('express').RequestHandler,
 *   controller?: { getDashboard: any }
 * }} [options]
 */
export function createAnalyticsRoutes(options = {}) {
  const router = Router();
  const limiter = options.rateLimiter ?? apiRateLimiter;
  const dbGuard = options.dbGuard ?? requireDatabase;
  const authGuard = options.authGuard ?? authenticate;
  const csrfGuard = options.csrfGuard ?? csrfProtection;
  const controller = options.controller ?? { getDashboard };

  router.use(limiter);
  router.use(dbGuard);
  router.use(csrfGuard);
  router.use(authGuard);

  router.get('/', validateQuery(dashboardQuerySchema), controller.getDashboard);

  return router;
}

export default createAnalyticsRoutes();
