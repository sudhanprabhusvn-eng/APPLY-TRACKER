import { Router } from 'express';
import {
  changePassword,
  getCurrentUser,
  login,
  logout,
  register,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfProtection.js';
import { authRateLimiter, passwordChangeRateLimiter } from '../middleware/rateLimiters.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
} from '../validators/authValidators.js';

/**
 * Builds the authentication router with rate limiting, CSRF defense, DB guard,
 * validation, and JWT authentication middleware.
 * @param {{
 *   rateLimiter?: import('express').RequestHandler,
 *   passwordRateLimiter?: import('express').RequestHandler,
 *   dbGuard?: import('express').RequestHandler,
 *   authGuard?: import('express').RequestHandler,
 *   csrfGuard?: import('express').RequestHandler,
 *   controller?: { register: any, login: any, logout: any, getCurrentUser: any, changePassword?: any }
 * }} [options]
 */
export function createAuthRoutes(options = {}) {
  const router = Router();
  const limiter = options.rateLimiter ?? authRateLimiter;
  const passwordLimiter = options.passwordRateLimiter ?? passwordChangeRateLimiter;
  const dbGuard = options.dbGuard ?? requireDatabase;
  const authGuard = options.authGuard ?? authenticate;
  const csrfGuard = options.csrfGuard ?? csrfProtection;
  const controller = options.controller ?? {
    register,
    login,
    logout,
    getCurrentUser,
    changePassword,
  };

  router.use(limiter);
  router.use(csrfGuard);

  router.post('/register', dbGuard, validateRequest(registerSchema), controller.register);
  router.post('/login', dbGuard, validateRequest(loginSchema), controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', dbGuard, authGuard, controller.getCurrentUser);
  router.patch(
    '/password',
    dbGuard,
    authGuard,
    passwordLimiter,
    validateRequest(changePasswordSchema),
    controller.changePassword
  );

  return router;
}

export default createAuthRoutes();
