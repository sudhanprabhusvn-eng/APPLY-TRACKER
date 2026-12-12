/**
 * Consistent UI-safe error object produced by the Axios response interceptor.
 */
export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {object} [meta]
   * @param {number|null} [meta.status]
   * @param {string|null} [meta.code]
   * @param {Array<{field?: string, message: string}>} [meta.details]
   * @param {boolean} [meta.isCanceled]
   * @param {boolean} [meta.isNetworkError]
   */
  constructor(
    message,
    {
      status = null,
      code = null,
      details = [],
      isCanceled = false,
      isNetworkError = false,
    } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isCanceled = isCanceled;
    this.isNetworkError = isNetworkError;
  }
}

function getFallbackStatusMessage(status) {
  if (status === 400) return 'Please check your input and try again.';
  if (status === 401) return 'Authentication is required to continue.';
  if (status === 403) return 'You do not have permission to perform this action.';
  if (status === 404) return 'The requested resource was not found.';
  if (status === 409) return 'A conflict occurred with the current state.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status >= 500) return 'Server is currently unavailable. Please try again later.';
  return 'Request failed.';
}

/**
 * Normalizes Axios, network, and cancellation errors into an ApiError instance.
 * Does not expose request credentials, cookies, or internal stack traces.
 * @param {unknown} error
 * @returns {ApiError}
 */
export function normalizeApiError(error) {
  if (error instanceof ApiError) {
    return error;
  }

  if (error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError') {
    return new ApiError('Request was canceled.', {
      code: 'ERR_CANCELED',
      isCanceled: true,
    });
  }

  if (error?.response) {
    const { status } = error.response;
    let { data } = error.response;
    if (typeof data === 'string' && data.trim().startsWith('{')) {
      try {
        data = JSON.parse(data);
      } catch {
        // Leave non-JSON string bodies intact.
      }
    }
    const message =
      (typeof data?.message === 'string' && data.message.trim()) ||
      getFallbackStatusMessage(status);
    const details = Array.isArray(data?.errors) ? data.errors : [];

    return new ApiError(message, {
      status,
      code: data?.code || error.code || null,
      details,
    });
  }

  if (error?.request) {
    const message =
      error.code === 'ECONNABORTED'
        ? 'Request timed out. Please try again.'
        : 'Unable to reach the backend API. Please verify the server is running.';

    return new ApiError(message, {
      code: error.code || 'NETWORK_ERROR',
      isNetworkError: true,
    });
  }

  return new ApiError(error?.message || 'An unexpected error occurred.');
}
