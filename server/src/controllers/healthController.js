import { isDatabaseConnected } from '../config/db.js';

/**
 * Responds to API health checks without requiring database connectivity.
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 */
export function getHealth(_req, res) {
  res.status(200).json({
    success: true,
    message: 'ApplyTrack API is running',
  });
}

/**
 * Reports deployment readiness including active MongoDB connectivity.
 * @param {import('express').Request} _req
 * @param {import('express').Response} res
 */
export function getReadiness(_req, res) {
  const connected = isDatabaseConnected();
  if (!connected) {
    return res.status(503).json({
      success: false,
      message: 'Database connection unavailable',
      database: 'disconnected',
    });
  }

  return res.status(200).json({
    success: true,
    message: 'ApplyTrack API and database are ready',
    database: 'connected',
  });
}
