import apiClient from './api.js';

function cleanQueryParams(rawParams = {}) {
  const params = {};
  for (const [key, value] of Object.entries(rawParams)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params[key] = typeof value === 'string' ? value.trim() : value;
    }
  }
  return params;
}

/**
 * Lists interviews for the authenticated user with filters, timeframe, sort, and pagination.
 */
export async function listInterviews({
  search,
  status,
  interviewType,
  applicationId,
  timeframe,
  sortBy,
  sortOrder,
  page,
  limit,
  signal,
} = {}) {
  const params = cleanQueryParams({
    search,
    status,
    interviewType,
    applicationId,
    timeframe,
    sortBy,
    sortOrder,
    page,
    limit,
  });

  const response = await apiClient.get('/interviews', { params, signal });
  const data = response.data?.data ?? {};

  return {
    interviews: Array.isArray(data.interviews) ? data.interviews : [],
    pagination: data.pagination ?? {
      total: 0,
      page: Number(page) || 1,
      limit: Number(limit) || 10,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  };
}

/**
 * Fetches an individual interview by ID (`GET /api/interviews/:id`).
 */
export async function getInterviewById(id, { signal } = {}) {
  const response = await apiClient.get(`/interviews/${encodeURIComponent(id)}`, {
    signal,
  });
  return response.data?.data?.interview ?? null;
}

/**
 * Creates a new interview (`POST /api/interviews`).
 */
export async function createInterview(payload) {
  const response = await apiClient.post('/interviews', payload);
  return {
    interview: response.data?.data?.interview ?? null,
    message: response.data?.message || 'Interview created successfully',
  };
}

/**
 * Updates an existing interview (`PATCH /api/interviews/:id`).
 */
export async function updateInterview(id, payload) {
  const response = await apiClient.patch(
    `/interviews/${encodeURIComponent(id)}`,
    payload
  );
  return {
    interview: response.data?.data?.interview ?? null,
    message: response.data?.message || 'Interview updated successfully',
  };
}

/**
 * Deletes an interview (`DELETE /api/interviews/:id`).
 */
export async function deleteInterview(id) {
  const response = await apiClient.delete(`/interviews/${encodeURIComponent(id)}`);
  return {
    deletedId: response.data?.data?.deletedId ?? id,
    message: response.data?.message || 'Interview deleted successfully',
  };
}

const interviewService = {
  listInterviews,
  getInterviewById,
  createInterview,
  updateInterview,
  deleteInterview,
};

export default interviewService;
