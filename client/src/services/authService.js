import apiClient from './api.js';

/**
 * Fetches the currently authenticated user's safe profile using the HTTP-only auth cookie.
 * Throws ApiError (status 401) when unauthenticated or when the session cookie is expired/invalid.
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<object>}
 */
export async function getCurrentUser({ signal } = {}) {
  const response = await apiClient.get('/auth/me', { signal });
  return response.data?.data?.user ?? null;
}

/**
 * Authenticates a user with email and password.
 * Backend sets the HTTP-only `applytrack_token` cookie and returns `{ user }` without a JSON token.
 * @param {{ email: string, password: string }} credentials
 * @returns {Promise<{ user: object | null, message: string }>}
 */
export async function login(credentials) {
  const response = await apiClient.post('/auth/login', credentials);
  return {
    user: response.data?.data?.user ?? null,
    message: response.data?.message || 'Login successful',
  };
}

/**
 * Registers a new user account.
 * Note: Backend `POST /api/auth/register` creates the account and returns `{ user }`
 * without issuing an auth cookie; explicit login is required to start a session.
 * @param {{ name: string, email: string, password: string }} payload
 * @returns {Promise<{ user: object | null, message: string, authenticated: boolean }>}
 */
export async function register(payload) {
  const response = await apiClient.post('/auth/register', payload);
  return {
    user: response.data?.data?.user ?? null,
    message: response.data?.message || 'User registered successfully',
    authenticated: false,
  };
}

/**
 * Logs out the current user by revoking server tokens and clearing the HTTP-only auth cookie.
 * @returns {Promise<{ message: string }>}
 */
export async function logout() {
  const response = await apiClient.post('/auth/logout');
  return {
    message: response.data?.message || 'Logged out successfully',
  };
}

const authService = {
  getCurrentUser,
  login,
  register,
  logout,
};

export default authService;
