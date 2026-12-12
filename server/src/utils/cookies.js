import { getCookieSameSiteSetting } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'applytrack_token';

const UNIT_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

const DEFAULT_EXPIRES_MS = 7 * UNIT_MS.d;

/**
 * Converts JWT_EXPIRES_IN strings (e.g. "7d", "12h", "30m", "60s", or seconds) to milliseconds.
 * @param {string} [expiresIn]
 * @returns {number}
 */
export function parseDurationToMs(expiresIn = process.env.JWT_EXPIRES_IN) {
  if (!expiresIn || typeof expiresIn !== 'string' || !expiresIn.trim()) {
    return DEFAULT_EXPIRES_MS;
  }

  const trimmed = expiresIn.trim();
  if (/^\d+$/.test(trimmed)) {
    return Number(trimmed) * 1000;
  }

  const match = /^(\d+)([smhd])$/i.exec(trimmed);
  if (!match) {
    return DEFAULT_EXPIRES_MS;
  }

  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  return amount * UNIT_MS[unit];
}

/**
 * Returns base cookie attributes shared across issuance and clearing.
 * Forces `secure: true` in production or whenever `COOKIE_SAMESITE=none`.
 * @returns {import('express').CookieOptions}
 */
export function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  const sameSite = getCookieSameSiteSetting();

  return {
    httpOnly: true,
    secure: isProduction || sameSite === 'none',
    sameSite,
    path: '/',
  };
}

/**
 * Returns cookie attributes including maxAge for issuing an auth cookie.
 * @param {string} [expiresIn]
 * @returns {import('express').CookieOptions}
 */
export function getAuthCookieSetOptions(expiresIn = process.env.JWT_EXPIRES_IN) {
  return {
    ...getAuthCookieOptions(),
    maxAge: parseDurationToMs(expiresIn),
  };
}
