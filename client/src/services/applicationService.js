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
 * Extracts a sanitized download filename from an HTTP Content-Disposition header.
 * @param {string | undefined} header
 * @param {string} [fallback]
 * @returns {string}
 */
export function parseCsvFilename(header, fallback = 'applytrack-applications.csv') {
  if (!header || typeof header !== 'string') return fallback;
  const match = /filename="?([^";\r\n]+)"?/i.exec(header);
  if (!match || !match[1]) return fallback;
  const cleaned = match[1].replace(/[\\/:*?"<>|]/g, '').trim();
  return cleaned || fallback;
}

/**
 * Fetches paginated, searched, filtered, and sorted applications for the authenticated user.
 */
export async function listApplications({
  search,
  status,
  jobType,
  sortBy,
  sortOrder,
  page,
  limit,
  signal,
} = {}) {
  const params = cleanQueryParams({
    search,
    status,
    jobType,
    sortBy,
    sortOrder,
    page,
    limit,
  });

  const response = await apiClient.get('/applications', { params, signal });
  const data = response.data?.data ?? {};

  return {
    applications: Array.isArray(data.applications) ? data.applications : [],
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
 * Retrieves an individual application owned by the current user (`GET /api/applications/:id`).
 */
export async function getApplicationById(id, { signal } = {}) {
  const response = await apiClient.get(`/applications/${encodeURIComponent(id)}`, {
    signal,
  });
  return response.data?.data?.application ?? null;
}

/**
 * Creates a new application (`POST /api/applications`).
 */
export async function createApplication(payload) {
  const response = await apiClient.post('/applications', payload);
  return {
    application: response.data?.data?.application ?? null,
    message: response.data?.message || 'Application created successfully',
  };
}

/**
 * Partially updates an existing application (`PATCH /api/applications/:id`).
 */
export async function updateApplication(id, payload) {
  const response = await apiClient.patch(
    `/applications/${encodeURIComponent(id)}`,
    payload
  );
  return {
    application: response.data?.data?.application ?? null,
    message: response.data?.message || 'Application updated successfully',
  };
}

/**
 * Deletes an application permanently (`DELETE /api/applications/:id`).
 */
export async function deleteApplication(id) {
  const response = await apiClient.delete(`/applications/${encodeURIComponent(id)}`);
  return {
    deletedId: response.data?.data?.deletedId ?? id,
    deletedInterviewsCount: response.data?.data?.deletedInterviewsCount ?? 0,
    message: response.data?.message || 'Application deleted successfully',
  };
}

/**
 * Downloads CSV output from `GET /api/applications/export` using active filters & sorting.
 * Note: intentionally excludes `page` and `limit` per backend `exportApplicationsQuerySchema`.
 */
export async function exportApplicationsCsv({
  search,
  status,
  jobType,
  sortBy,
  sortOrder,
  signal,
} = {}) {
  const params = cleanQueryParams({
    search,
    status,
    jobType,
    sortBy,
    sortOrder,
  });

  const response = await apiClient.get('/applications/export', {
    params,
    signal,
    responseType: 'text',
    headers: {
      Accept: 'text/csv, application/json',
    },
  });

  const filename = parseCsvFilename(response.headers?.['content-disposition']);
  return {
    csvText: typeof response.data === 'string' ? response.data : String(response.data ?? ''),
    filename,
  };
}

/**
 * Triggers a browser file download for an exported CSV payload.
 */
export function triggerCsvDownload(csvText, filename) {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

const applicationService = {
  listApplications,
  getApplicationById,
  createApplication,
  updateApplication,
  deleteApplication,
  exportApplicationsCsv,
  triggerCsvDownload,
  parseCsvFilename,
};

export default applicationService;
