import { Router } from 'express';
import {
  create,
  getById,
  list,
  remove,
  update,
} from '../controllers/interviewController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { apiRateLimiter } from '../middleware/rateLimiters.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { validateQuery, validateRequest } from '../middleware/validateRequest.js';
import {
  createInterviewSchema,
  listInterviewsQuerySchema,
  updateInterviewSchema,
} from '../validators/interviewValidators.js';

/**
 * Builds the interview management router.
 * Every endpoint requires database readiness, rate limiting, CSRF checks, and JWT authentication.
 * @param {{
 *   rateLimiter?: import('express').RequestHandler,
 *   dbGuard?: import('express').RequestHandler,
 *   authGuard?: import('express').RequestHandler,
 *   csrfGuard?: import('express').RequestHandler,
 *   controller?: { create: any, list: any, getById: any, update: any, remove: any }
 * }} [options]
 */
export function createInterviewRoutes(options = {}) {
  const router = Router();
  const limiter = options.rateLimiter ?? apiRateLimiter;
  const dbGuard = options.dbGuard ?? requireDatabase;
  const authGuard = options.authGuard ?? authenticate;
  const csrfGuard = options.csrfGuard ?? csrfProtection;
  const controller = options.controller ?? { create, list, getById, update, remove };
  const idGuard = validateObjectId('id', 'interview');

  router.use(limiter);
  router.use(dbGuard);
  router.use(csrfGuard);
  router.use(authGuard);

  router.post('/', validateRequest(createInterviewSchema), controller.create);
  router.get('/', validateQuery(listInterviewsQuerySchema), controller.list);
  router.get('/:id', idGuard, controller.getById);
  router.patch('/:id', idGuard, validateRequest(updateInterviewSchema), controller.update);
  router.delete('/:id', idGuard, controller.remove);

  return router;
}

export default createInterviewRoutes();
