import {
  MAX_BCRYPT_PASSWORD_BYTES,
  MAX_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  getUtf8ByteLength,
} from './authValidation.js';
import { THEME_PREFERENCES } from './constants.js';

/**
 * Validates profile updates (`name`, `themePreference`) against backend updateProfileSchema.
 */
export function validateProfileForm(input = {}) {
  const errors = {};
  const payload = {};

  if (input.name !== undefined) {
    const trimmedName = typeof input.name === 'string' ? input.name.trim() : '';
    if (!trimmedName) {
      errors.name = 'Name is required';
    } else if (trimmedName.length < MIN_NAME_LENGTH) {
      errors.name = `Name must be at least ${MIN_NAME_LENGTH} characters`;
    } else if (trimmedName.length > MAX_NAME_LENGTH) {
      errors.name = `Name must be at most ${MAX_NAME_LENGTH} characters`;
    } else {
      payload.name = trimmedName;
    }
  }

  if (input.themePreference !== undefined) {
    if (!THEME_PREFERENCES.includes(input.themePreference)) {
      errors.themePreference = `Theme preference must be one of: ${THEME_PREFERENCES.join(', ')}`;
    } else {
      payload.themePreference = input.themePreference;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0 && Object.keys(payload).length > 0,
    errors,
    payload,
  };
}

/**
 * Validates password-change inputs strictly against backend changePasswordSchema,
 * including the 72-byte bcrypt UTF-8 ceiling and non-equality with currentPassword.
 */
export function validatePasswordChangeForm(input = {}) {
  const errors = {};
  const currentPassword =
    typeof input.currentPassword === 'string' ? input.currentPassword : '';
  const newPassword =
    typeof input.newPassword === 'string' ? input.newPassword : '';
  const confirmNewPassword =
    typeof input.confirmNewPassword === 'string' ? input.confirmNewPassword : '';

  if (!currentPassword) {
    errors.currentPassword = 'Current password is required';
  } else if (currentPassword.length > MAX_PASSWORD_LENGTH) {
    errors.currentPassword = `Password must be at most ${MAX_PASSWORD_LENGTH} characters`;
  }

  if (!newPassword) {
    errors.newPassword = 'New password is required';
  } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
    errors.newPassword = `New password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  } else if (newPassword.length > MAX_PASSWORD_LENGTH) {
    errors.newPassword = `New password must be at most ${MAX_PASSWORD_LENGTH} characters`;
  } else if (getUtf8ByteLength(newPassword) > MAX_BCRYPT_PASSWORD_BYTES) {
    errors.newPassword = `New password must not exceed ${MAX_BCRYPT_PASSWORD_BYTES} UTF-8 bytes`;
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = 'New password must be different from current password';
  }

  if (!confirmNewPassword) {
    errors.confirmNewPassword = 'Please confirm your new password';
  } else if (confirmNewPassword !== newPassword) {
    errors.confirmNewPassword = 'Passwords do not match';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    payload: {
      currentPassword,
      newPassword,
    },
  };
}
