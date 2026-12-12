import apiClient from './api.js';

/**
 * Updates allowed profile fields (`name`, `themePreference`) via `PATCH /api/profile`.
 * Never transmits protected fields like email, id, passwordHash, or tokenVersion.
 * @param {{ name?: string, themePreference?: 'system' | 'light' | 'dark' }} input
 */
export async function updateProfile(input = {}) {
  const payload = {};
  if (input.name !== undefined) payload.name = String(input.name).trim();
  if (input.themePreference !== undefined) payload.themePreference = input.themePreference;

  const response = await apiClient.patch('/profile', payload);
  return {
    user: response.data?.data?.user ?? null,
    message: response.data?.message || 'Profile updated successfully',
  };
}

/**
 * Changes the authenticated user's password via `PATCH /api/auth/password`.
 * Backend rotates the HTTP-only auth cookie and returns the refreshed user profile.
 * Never logs or persists password fields.
 * @param {{ currentPassword: string, newPassword: string }} input
 */
export async function changePassword(input) {
  const response = await apiClient.patch('/auth/password', {
    currentPassword: input.currentPassword,
    newPassword: input.newPassword,
  });

  return {
    user: response.data?.data?.user ?? null,
    message: response.data?.message || 'Password updated successfully',
  };
}

const profileService = {
  updateProfile,
  changePassword,
};

export default profileService;
