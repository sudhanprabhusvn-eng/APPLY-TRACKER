import { isDatabaseConnected } from '../config/db.js';

/**
 * Ensures MongoDB is connected before executing database-backed handlers.
 * Prevents Mongoose command buffering timeouts when the DB is unavailable.
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requireDatabase(_req, res, next) {
  if (!isDatabaseConnected()) {
    return res.status(503).json({
      success: false,
      message: 'Database connection unavailable',
    });
  }
  return next();
}
