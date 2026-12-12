import mongoose from 'mongoose';
import { z } from 'zod';

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

function createUtcDate(year, month, day) {
  const utc = new Date(0);
  utc.setUTCFullYear(year, month - 1, day);
  return utc;
}

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const utc = createUtcDate(year, month, day);
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function parseStrictIsoDate(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const dateOnlyMatch = DATE_ONLY_PATTERN.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) {
      return null;
    }
    return createUtcDate(year, month, day);
  }

  const tsMatch = ISO_TIMESTAMP_PATTERN.exec(trimmed);
  if (!tsMatch) {
    return null;
  }

  const year = Number(tsMatch[1]);
  const month = Number(tsMatch[2]);
  const day = Number(tsMatch[3]);
  const hour = Number(tsMatch[4]);
  const minute = Number(tsMatch[5]);
  const second = tsMatch[6] !== undefined ? Number(tsMatch[6]) : 0;

  if (
    !isValidCalendarDate(year, month, day) ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  if (tsMatch[8] !== 'Z') {
    const offsetHour = Number(tsMatch[10]);
    const offsetMinute = Number(tsMatch[11]);
    if (offsetHour > 23 || offsetMinute > 59) {
      return null;
    }
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function emptyStringToUndefined(value) {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
}

export function emptyStringToNull(value) {
  if (value === null || (typeof value === 'string' && value.trim() === '')) {
    return null;
  }
  return value;
}

export function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createOptionalHttpUrlSchema(label = 'URL') {
  return z.preprocess(
    (value) => (value === null ? '' : value),
    z
      .string({ error: `${label} must be a string` })
      .trim()
      .max(500, `${label} must be at most 500 characters`)
      .refine((val) => val === '' || isValidHttpUrl(val), {
        message: `${label} must be a valid http or https URL`,
      })
  );
}

/**
 * Strictly parses YYYY-MM-DD (including years 0000-0099), ISO-8601 timestamps
 * (with Z or +-HH:MM offset), or valid Date objects while rejecting "0",
 * "2026-02-30", null, booleans, and numbers.
 */
export const strictDateSchema = z
  .custom((value) => parseStrictIsoDate(value) !== null, {
    message: 'Invalid date format',
  })
  .transform((value) => parseStrictIsoDate(value));

/**
 * Nullable optional date schema (used by Application deadline) that preserves
 * the specific "Invalid date format" message instead of Zod union's generic "Invalid input".
 */
export const optionalNullableDateSchema = z.preprocess(
  emptyStringToNull,
  z
    .custom((value) => value === null || parseStrictIsoDate(value) !== null, {
      message: 'Invalid date format',
    })
    .transform((value) => (value === null ? null : parseStrictIsoDate(value)))
);

export function createObjectIdSchema(label = 'resource') {
  return z
    .string({ error: `${label} ID is required` })
    .trim()
    .refine((value) => mongoose.isValidObjectId(value), {
      message: `Invalid ${label.toLowerCase()} ID format`,
    });
}
