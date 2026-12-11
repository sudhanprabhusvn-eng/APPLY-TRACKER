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
