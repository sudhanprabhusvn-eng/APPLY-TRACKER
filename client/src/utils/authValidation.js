export const MAX_BCRYPT_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const MIN_NAME_LENGTH = 2;
export const MAX_NAME_LENGTH = 80;
export const MAX_EMAIL_LENGTH = 254;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Computes UTF-8 byte length using standard TextEncoder so browser and Node behave identically.
 * @param {string} value
 * @returns {number}
 */
export function getUtf8ByteLength(value) {
  if (typeof value !== 'string') return 0;
  return new TextEncoder().encode(value).length;
}

/**
 * Validates login form inputs cleanly against backend loginSchema constraints.
 * @param {{ email?: string, password?: string }} input
 */
export function validateLoginForm(input = {}) {
  const errors = {};
  const normalizedEmail = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (!normalizedEmail) {
    errors.email = 'Email is required';
  } else if (normalizedEmail.length > MAX_EMAIL_LENGTH) {
    errors.email = `Email must be at most ${MAX_EMAIL_LENGTH} characters`;
  } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
    errors.email = 'Please provide a valid email address';
  }

  if (!password) {
    errors.password = 'Password is required';
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = `Password must be at most ${MAX_PASSWORD_LENGTH} characters`;
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values: {
      email: normalizedEmail,
      password,
    },
  };
}

/**
 * Validates registration form inputs against backend registerSchema rules plus confirmPassword.
 * @param {{ name?: string, email?: string, password?: string, confirmPassword?: string }} input
 */
export function validateRegisterForm(input = {}) {
  const errors = {};
  const normalizedName = typeof input.name === 'string' ? input.name.trim() : '';
  const normalizedEmail = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const confirmPassword = typeof input.confirmPassword === 'string' ? input.confirmPassword : '';

  if (!normalizedName) {
    errors.name = 'Full name is required';
  } else if (normalizedName.length < MIN_NAME_LENGTH) {
    errors.name = `Name must be at least ${MIN_NAME_LENGTH} characters`;
  } else if (normalizedName.length > MAX_NAME_LENGTH) {
    errors.name = `Name must be at most ${MAX_NAME_LENGTH} characters`;
  }

  if (!normalizedEmail) {
    errors.email = 'Email is required';
  } else if (normalizedEmail.length > MAX_EMAIL_LENGTH) {
    errors.email = `Email must be at most ${MAX_EMAIL_LENGTH} characters`;
  } else if (!EMAIL_PATTERN.test(normalizedEmail)) {
    errors.email = 'Please provide a valid email address';
  }

  if (!password) {
    errors.password = 'Password is required';
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  } else if (password.length > MAX_PASSWORD_LENGTH) {
    errors.password = `Password must be at most ${MAX_PASSWORD_LENGTH} characters`;
  } else if (getUtf8ByteLength(password) > MAX_BCRYPT_PASSWORD_BYTES) {
    errors.password = `Password must not exceed ${MAX_BCRYPT_PASSWORD_BYTES} UTF-8 bytes`;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password';
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    values: {
      name: normalizedName,
      email: normalizedEmail,
      password,
    },
  };
}

/**
 * Extracts per-field errors and a top-level alert message from normalized ApiError instances.
 * @param {unknown} error
 * @param {string} fallbackMessage
 * @returns {{ fieldErrors: Record<string, string>, formError: string }}
 */
export function extractApiFormErrors(error, fallbackMessage = 'Request failed. Please try again.') {
  const fieldErrors = {};
  const details = Array.isArray(error?.details) ? error.details : [];

  for (const issue of details) {
    if (issue?.field && issue.field !== 'body' && typeof issue.message === 'string') {
      if (!fieldErrors[issue.field]) {
        fieldErrors[issue.field] = issue.message;
      }
    }
  }

  const formError =
    (typeof error?.message === 'string' && error.message.trim()) || fallbackMessage;

  return { fieldErrors, formError };
}
