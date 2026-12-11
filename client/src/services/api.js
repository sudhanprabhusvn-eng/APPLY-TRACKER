import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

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
