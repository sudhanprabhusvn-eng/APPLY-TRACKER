import { Router } from 'express';
import { getCurrentUser, login, logout, register } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { authRateLimiter } from '../middleware/rateLimiters.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginSchema, registerSchema } from '../validators/authValidators.js';

/**
 * Builds the authentication router with rate limiting, CSRF defense, DB guard,
 * validation, and JWT authentication middleware.
 * @param {{
 *   rateLimiter?: import('express').RequestHandler,
 *   dbGuard?: import('express').RequestHandler,
 *   authGuard?: import('express').RequestHandler,
 *   csrfGuard?: import('express').RequestHandler,
 *   controller?: { register: any, login: any, logout: any, getCurrentUser: any }
 * }} [options]
 */
export function createAuthRoutes(options = {}) {
  const router = Router();
  const limiter = options.rateLimiter ?? authRateLimiter;
  const dbGuard = options.dbGuard ?? requireDatabase;
  const authGuard = options.authGuard ?? authenticate;
  const csrfGuard = options.csrfGuard ?? csrfProtection;
  const controller = options.controller ?? { register, login, logout, getCurrentUser };

  router.use(limiter);
  router.use(csrfGuard);

  router.post('/register', dbGuard, validateRequest(registerSchema), controller.register);
  router.post('/login', dbGuard, validateRequest(loginSchema), controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', dbGuard, authGuard, controller.getCurrentUser);

  return router;
}

export default createAuthRoutes();
