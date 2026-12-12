import { z } from 'zod';
import { APPLICATION_STATUSES, JOB_TYPES } from '../models/Application.js';
import {
  createOptionalHttpUrlSchema,
  emptyStringToUndefined,
  optionalNullableDateSchema,
  strictDateSchema,
} from './commonSchemas.js';

export const APPLICATION_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'applicationDate',
  'deadline',
  'company',
  'role',
  'status',
];

const optionalUrlSchema = createOptionalHttpUrlSchema('Job URL');

export const createApplicationSchema = z
  .object({
    company: z
      .string({ error: 'Company is required' })
      .trim()
      .min(1, 'Company is required')
      .max(120, 'Company must be at most 120 characters'),
    role: z
      .string({ error: 'Role is required' })
      .trim()
      .min(1, 'Role is required')
      .max(120, 'Role must be at most 120 characters'),
    jobType: z.enum(JOB_TYPES, {
      error: `Job type must be one of: ${JOB_TYPES.join(', ')}`,
    }),
    location: z
      .string({ error: 'Location must be a string' })
      .trim()
      .max(120, 'Location must be at most 120 characters')
      .optional()
      .default(''),
    jobUrl: optionalUrlSchema.optional().default(''),
    status: z
      .enum(APPLICATION_STATUSES, {
        error: `Status must be one of: ${APPLICATION_STATUSES.join(', ')}`,
      })
      .optional()
      .default('Applied'),
    applicationDate: z.preprocess(
      emptyStringToUndefined,
      strictDateSchema.optional()
    ),
    deadline: optionalNullableDateSchema.optional().default(null),
    notes: z
      .string({ error: 'Notes must be a string' })
      .trim()
      .max(4000, 'Notes must be at most 4000 characters')
      .optional()
      .default(''),
  })
  .strict();

export const updateApplicationSchema = z
  .object({
    company: z
      .string({ error: 'Company must be a string' })
      .trim()
      .min(1, 'Company cannot be empty')
      .max(120, 'Company must be at most 120 characters')
      .optional(),
    role: z
      .string({ error: 'Role must be a string' })
      .trim()
      .min(1, 'Role cannot be empty')
      .max(120, 'Role must be at most 120 characters')
      .optional(),
    jobType: z
      .enum(JOB_TYPES, {
        error: `Job type must be one of: ${JOB_TYPES.join(', ')}`,
      })
      .optional(),
    location: z
      .string({ error: 'Location must be a string' })
      .trim()
      .max(120, 'Location must be at most 120 characters')
      .optional(),
    jobUrl: optionalUrlSchema.optional(),
    status: z
      .enum(APPLICATION_STATUSES, {
        error: `Status must be one of: ${APPLICATION_STATUSES.join(', ')}`,
      })
      .optional(),
    applicationDate: strictDateSchema.optional(),
    deadline: optionalNullableDateSchema.optional(),
    notes: z
      .string({ error: 'Notes must be a string' })
      .trim()
      .max(4000, 'Notes must be at most 4000 characters')
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const sharedFilterAndSortFields = {
  search: z.preprocess(
    emptyStringToUndefined,
    z
      .string()
      .trim()
      .max(120, 'Search term must be at most 120 characters')
      .optional()
  ),
  status: z.preprocess(
    emptyStringToUndefined,
    z
      .enum(APPLICATION_STATUSES, {
        error: `Status filter must be one of: ${APPLICATION_STATUSES.join(', ')}`,
      })
      .optional()
  ),
  jobType: z.preprocess(
    emptyStringToUndefined,
    z
      .enum(JOB_TYPES, {
        error: `Job type filter must be one of: ${JOB_TYPES.join(', ')}`,
      })
      .optional()
  ),
  sortBy: z.preprocess(
    emptyStringToUndefined,
    z.enum(APPLICATION_SORT_FIELDS).default('createdAt')
  ),
  sortOrder: z.preprocess(
    emptyStringToUndefined,
    z.enum(['asc', 'desc']).default('desc')
  ),
};

export const listApplicationsQuerySchema = z
  .object({
    ...sharedFilterAndSortFields,
    page: z.preprocess(
      emptyStringToUndefined,
      z.coerce
        .number()
        .int()
        .min(1, 'Page must be at least 1')
        .max(1000, 'Page must be at most 1000')
        .default(1)
    ),
    limit: z.preprocess(
      emptyStringToUndefined,
      z.coerce
        .number()
        .int()
        .min(1, 'Limit must be at least 1')
        .max(100, 'Limit must be at most 100')
        .default(10)
    ),
  })
  .strict();

export const exportApplicationsQuerySchema = z
  .object({
    ...sharedFilterAndSortFields,
  })
  .strict();
