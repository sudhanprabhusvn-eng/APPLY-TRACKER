import { format, isValid, parseISO } from 'date-fns';

/**
 * Safely parses ISO strings, YYYY-MM-DD strings, or Date objects.
 * Returns null if invalid.
 * @param {string | Date | null | undefined} value
 * @returns {Date | null}
 */
export function parseDateValue(value) {
  if (!value) return null;
  if (value instanceof Date) {
    return isValid(value) ? value : null;
  }
  if (typeof value === 'string') {
    const parsed = parseISO(value);
    if (isValid(parsed)) return parsed;
    const fallback = new Date(value);
    return isValid(fallback) ? fallback : null;
  }
  return null;
}

/**
 * Formats a calendar date cleanly (e.g., "Dec 12, 2026").
 * Uses UTC date parts for ISO date-only or midnight UTC stamps so deadlines do not shift across timezones.
 * @param {string | Date | null | undefined} value
 * @param {string} [fallback]
 * @returns {string}
 */
export function formatCalendarDate(value, fallback = '—') {
  const date = parseDateValue(value);
  if (!date) return fallback;
  const normalizedUtcDate = new Date(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate()
  );
  return format(normalizedUtcDate, 'MMM d, yyyy');
}

/**
 * Formats a full local date and time (used for interviews & timestamps).
 * @param {string | Date | null | undefined} value
 */
export function formatDateTimeParts(value) {
  const date = parseDateValue(value);
  if (!date) {
    return { date: '—', time: '—', full: '—' };
  }
  const dateLabel = format(date, 'MMM d, yyyy');
  const timeLabel = format(date, 'h:mm a');
  return {
    date: dateLabel,
    time: timeLabel,
    full: `${dateLabel} · ${timeLabel}`,
  };
}

/**
 * Converts a stored date into a YYYY-MM-DD input string using UTC date parts.
 * @param {string | Date | null | undefined} value
 * @returns {string}
 */
export function toDateInputValue(value) {
  const date = parseDateValue(value);
  if (!date) return '';
  const year = String(date.getUTCFullYear()).padStart(4, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converts an ISO timestamp into local `<input type="date">` and `<input type="time">` values.
 * @param {string | Date | null | undefined} value
 * @returns {{ date: string, time: string }}
 */
export function toLocalDateAndTimeInputs(value) {
  const date = parseDateValue(value);
  if (!date) return { date: '', time: '' };
  return {
    date: format(date, 'yyyy-MM-dd'),
    time: format(date, 'HH:mm'),
  };
}

/**
 * Combines local date (`YYYY-MM-DD`) and time (`HH:mm`) strings into a valid ISO-8601 UTC string.
 * @param {string} dateStr
 * @param {string} timeStr
 * @returns {string | null}
 */
export function combineLocalDateAndTimeToIso(dateStr, timeStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return null;
  }
  const normalizedTime = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '09:00';
  const combined = new Date(`${dateStr}T${normalizedTime}:00`);
  if (!isValid(combined)) {
    return null;
  }
  return combined.toISOString();
}

/**
 * Formats a backend YYYY-MM month key (UTC) into a human-friendly chart label (e.g., "Dec 2026").
 * @param {string} monthKey
 * @returns {string}
 */
export function formatMonthKeyLabel(monthKey) {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) {
    return monthKey || '';
  }
  const [year, month] = monthKey.split('-').map(Number);
  return format(new Date(year, month - 1, 1), 'MMM yyyy');
}
