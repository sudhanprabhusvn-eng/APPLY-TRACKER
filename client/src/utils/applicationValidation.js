import { APPLICATION_STATUSES, JOB_TYPES } from './constants.js';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidCalendarDateString(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_ONLY_PATTERN.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const utc = new Date(0);
  utc.setUTCFullYear(year, month - 1, day);
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

export function isValidOptionalHttpUrl(value) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Validates application create/edit form values against backend Application schema rules
 * and constructs a minimal sanitized payload without undefined/disallowed fields.
 * @param {Record<string, any>} input
 * @param {{ isEdit?: boolean }} [options]
 */
export function validateApplicationForm(input = {}, { isEdit = false } = {}) {
  const errors = {};
  const company = typeof input.company === 'string' ? input.company.trim() : '';
  const role = typeof input.role === 'string' ? input.role.trim() : '';
  const jobType = typeof input.jobType === 'string' ? input.jobType : '';
  const location = typeof input.location === 'string' ? input.location.trim() : '';
  const jobUrl = typeof input.jobUrl === 'string' ? input.jobUrl.trim() : '';
  const status = typeof input.status === 'string' ? input.status : 'Applied';
  const applicationDate =
    typeof input.applicationDate === 'string' ? input.applicationDate.trim() : '';
  const deadline = typeof input.deadline === 'string' ? input.deadline.trim() : '';
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';

  if (!company) {
    errors.company = 'Company is required';
  } else if (company.length > 120) {
    errors.company = 'Company must be at most 120 characters';
  }

  if (!role) {
    errors.role = 'Role is required';
  } else if (role.length > 120) {
    errors.role = 'Role must be at most 120 characters';
  }

  if (!JOB_TYPES.includes(jobType)) {
    errors.jobType = `Job type must be one of: ${JOB_TYPES.join(', ')}`;
  }

  if (location.length > 120) {
    errors.location = 'Location must be at most 120 characters';
  }

  if (jobUrl.length > 500) {
    errors.jobUrl = 'Job URL must be at most 500 characters';
  } else if (!isValidOptionalHttpUrl(jobUrl)) {
    errors.jobUrl = 'Job URL must be a valid http or https URL';
  }

  if (!APPLICATION_STATUSES.includes(status)) {
    errors.status = `Status must be one of: ${APPLICATION_STATUSES.join(', ')}`;
  }

  if (isEdit && !applicationDate) {
    errors.applicationDate = 'Applied date is required';
  } else if (applicationDate && !isValidCalendarDateString(applicationDate)) {
    errors.applicationDate = 'Invalid date format';
  }

  if (deadline && !isValidCalendarDateString(deadline)) {
    errors.deadline = 'Invalid date format';
  }

  if (notes.length > 4000) {
    errors.notes = 'Notes must be at most 4000 characters';
  }

  const payload = {
    company,
    role,
    jobType,
    location,
    jobUrl,
    status,
    deadline: deadline || null,
    notes,
  };

  if (applicationDate) {
    payload.applicationDate = applicationDate;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    payload,
  };
}
