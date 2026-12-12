import axios from 'axios';
import { normalizeApiError } from '../utils/apiError.js';

const RAW_API_BASE_URL =
  import.meta.env?.VITE_API_BASE_URL ||
  import.meta.env?.VITE_API_URL ||
  'http://localhost:5000/api';

const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, '');

const unauthorizedListeners = new Set();

const NON_SESSION_EXPIRY_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/logout',
  '/auth/password',
];

function isSessionExpiryCandidate(requestUrl = '') {
  const normalizedUrl = String(requestUrl).toLowerCase();
  return !NON_SESSION_EXPIRY_AUTH_PATHS.some((path) => normalizedUrl.includes(path));
}

/**
 * Registers a listener invoked when a protected endpoint returns HTTP 401.
 * Returns an unsubscribe callback.
 * @param {(error: import('../utils/apiError').ApiError) => void} listener
 * @returns {() => void}
 */
export function subscribeToUnauthorized(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

/**
 * Shared Axios HTTP client configured for ApplyTrack's HTTP-only cookie auth.
 * Never persists or reads JWTs from localStorage or sessionStorage.
 */
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const normalized = normalizeApiError(error);
    const requestUrl = error?.config?.url || '';

    if (normalized.status === 401 && isSessionExpiryCandidate(requestUrl)) {
      for (const listener of unauthorizedListeners) {
        try {
          listener(normalized);
        } catch {
          // Listener failures must not break error propagation.
        }
      }
    }

    return Promise.reject(normalized);
  }
);

/**
 * Queries the backend health endpoint without requiring authentication or database access.
 * @param {AbortSignal} [signal]
 * @returns {Promise<{success: boolean, message: string}>}
 */
export async function checkApiHealth(signal) {
  const response = await apiClient.get('/health', { signal });
  return response.data;
}

export { API_BASE_URL };
export default apiClient;
