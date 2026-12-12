import { z } from 'zod';
import { THEME_PREFERENCES } from '../models/User.js';

export const MAX_BCRYPT_PASSWORD_BYTES = 72;

export function getUtf8ByteLength(value) {
  return Buffer.byteLength(value, 'utf8');
}

const normalizedEmailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Please provide a valid email address')
  .max(254, 'Email must be at most 254 characters');

const nameSchema = z
  .string({ error: 'Name is required' })
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(80, 'Name must be at most 80 characters');

const newPasswordPolicySchema = z
  .string({ error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((val) => getUtf8ByteLength(val) <= MAX_BCRYPT_PASSWORD_BYTES, {
    message: 'Password must not exceed 72 UTF-8 bytes',
  });

export const registerSchema = z
  .object({
    name: nameSchema,
    email: normalizedEmailSchema,
    password: newPasswordPolicySchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: normalizedEmailSchema,
    password: z
      .string({ error: 'Password is required' })
      .min(1, 'Password is required')
      .max(128, 'Password must be at most 128 characters'),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: nameSchema.optional(),
    themePreference: z
      .enum(THEME_PREFERENCES, {
        error: `Theme preference must be one of: ${THEME_PREFERENCES.join(', ')}`,
      })
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ error: 'Current password is required' })
      .min(1, 'Current password is required')
      .max(128, 'Password must be at most 128 characters'),
    newPassword: z
      .string({ error: 'New password is required' })
      .min(8, 'New password must be at least 8 characters')
      .max(128, 'New password must be at most 128 characters')
      .refine((val) => getUtf8ByteLength(val) <= MAX_BCRYPT_PASSWORD_BYTES, {
        message: 'New password must not exceed 72 UTF-8 bytes',
      }),
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from current password',
    path: ['newPassword'],
  });
