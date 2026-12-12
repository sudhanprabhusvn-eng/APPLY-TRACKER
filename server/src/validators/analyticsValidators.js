import { z } from 'zod';
import { emptyStringToUndefined } from './commonSchemas.js';

function boundedIntQueryParam(min, max, defaultValue, label) {
  return z.preprocess(
    (value) => {
      const normalized = emptyStringToUndefined(value);
      if (normalized === undefined) {
        return undefined;
      }
      if (typeof normalized === 'string' && /^-?\d+$/.test(normalized.trim())) {
        return Number(normalized.trim());
      }
      if (typeof normalized === 'number') {
        return normalized;
      }
      return normalized;
    },
    z
      .number({ error: `${label} must be an integer` })
      .int(`${label} must be an integer`)
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`)
      .default(defaultValue)
  );
}

export const dashboardQuerySchema = z
  .object({
    deadlineDays: boundedIntQueryParam(1, 90, 14, 'deadlineDays'),
    interviewDays: boundedIntQueryParam(1, 90, 14, 'interviewDays'),
    recentLimit: boundedIntQueryParam(1, 20, 5, 'recentLimit'),
    months: boundedIntQueryParam(1, 24, 6, 'months'),
  })
  .strict();
