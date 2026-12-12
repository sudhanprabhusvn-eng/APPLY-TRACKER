export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function clampInt(value, fallback, min, max) {
  const num = Number(value);
  if (!Number.isInteger(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}
