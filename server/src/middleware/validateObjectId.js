import mongoose from 'mongoose';

/**
 * Validates that a route parameter is a valid MongoDB ObjectId.
 * @param {string} [paramName='id']
 * @param {string} [label='resource']
 * @returns {import('express').RequestHandler}
 */
export function validateObjectId(paramName = 'id', label = 'resource') {
  return (req, res, next) => {
    const value = req.params?.[paramName];
    if (!value || !mongoose.isValidObjectId(value)) {
      return res.status(400).json({
        success: false,
        message: `Invalid ${label} ID format`,
      });
    }
    return next();
  };
}
