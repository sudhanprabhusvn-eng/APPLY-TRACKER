/**
 * Represents an expected operational error with an HTTP status code.
 */
export class AppError extends Error {
  /**
   * @param {string} message
   * @param {number} [statusCode=500]
   * @param {Array<{field: string, message: string}>} [details]
   */
  constructor(message, statusCode = 500, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.status = statusCode;
    this.statusCode = statusCode;
    this.isOperational = true;
    if (details) {
      this.details = details;
    }
  }
}
