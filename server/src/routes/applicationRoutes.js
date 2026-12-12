import { Router } from 'express';
import {
  create,
  exportCsv,
  getById,
  list,
  remove,
  update,
} from '../controllers/applicationController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { apiRateLimiter } from '../middleware/rateLimiters.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { validateObjectId } from '../middleware/validateObjectId.js';
import { validateQuery, validateRequest } from '../middleware/validateRequest.js';
import {
  createApplicationSchema,
  exportApplicationsQuerySchema,
  listApplicationsQuerySchema,
  updateApplicationSchema,
} from '../validators/applicationValidators.js';

/**
 * Builds the application management router.
 * Every endpoint requires database readiness, rate limiting, CSRF checks, and JWT authentication.
 * @param {{
 *   rateLimiter?: import('express').RequestHandler,
 *   dbGuard?: import('express').RequestHandler,
 *   authGuard?: import('express').RequestHandler,
 *   csrfGuard?: import('express').RequestHandler,
 *   controller?: { create: any, list: any, exportCsv?: any, getById: any, update: any, remove: any }
 * }} [options]
 */
export function createApplicationRoutes(options = {}) {
  const router = Router();
  const limiter = options.rateLimiter ?? apiRateLimiter;
  const dbGuard = options.dbGuard ?? requireDatabase;
  const authGuard = options.authGuard ?? authenticate;
  const csrfGuard = options.csrfGuard ?? csrfProtection;
  const controller = {
    create,
    list,
    exportCsv,
    getById,
    update,
    remove,
    ...options.controller,
  };
  const idGuard = validateObjectId('id', 'application');

  router.use(limiter);
  router.use(dbGuard);
  router.use(csrfGuard);
  router.use(authGuard);

  router.post('/', validateRequest(createApplicationSchema), controller.create);
  router.get('/', validateQuery(listApplicationsQuerySchema), controller.list);
  router.get('/export', validateQuery(exportApplicationsQuerySchema), controller.exportCsv);
  router.get('/:id', idGuard, controller.getById);
  router.patch('/:id', idGuard, validateRequest(updateApplicationSchema), controller.update);
  router.delete('/:id', idGuard, controller.remove);

  return router;
}

export default createApplicationRoutes();
