const FORMULA_PREFIX_AFTER_WS_OR_CTRL = /^[\s\u0000-\u001F\u007F]*[=+\-@]/;
const LEADING_CTRL_TRIGGER = /^[\t\r]/;
const NEEDS_CSV_QUOTING = /[",\r\n]/;

/**
 * Neutralizes spreadsheet formula injection (including payloads prefixed with
 * whitespace or control characters) by prepending a single quote (`'`).
 * @param {string} str
 * @returns {string}
 */
export function neutralizeCsvFormula(str) {
  if (FORMULA_PREFIX_AFTER_WS_OR_CTRL.test(str) || LEADING_CTRL_TRIGGER.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Formats and escapes a single cell according to RFC 4180 after formula neutralization.
 * @param {unknown} value
 * @returns {string}
 */
export function formatCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  let raw;
  if (value instanceof Date) {
    raw = Number.isNaN(value.getTime()) ? '' : value.toISOString();
  } else {
    raw = String(value);
  }

  if (raw === '') {
    return '';
  }

  const safeValue = neutralizeCsvFormula(raw);
  if (NEEDS_CSV_QUOTING.test(safeValue)) {
    return `"${safeValue.replace(/"/g, '""')}"`;
  }

  return safeValue;
}

/**
 * Serializes rows into an RFC 4180 CSV string with headers.
 * Returns a valid CSV containing only the header row when `rows` is empty.
 * @param {string[]} headers
 * @param {Array<Array<unknown>>} rows
 * @returns {string}
 */
export function buildCsvDocument(headers, rows = []) {
  const lines = [headers.map(formatCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(formatCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
