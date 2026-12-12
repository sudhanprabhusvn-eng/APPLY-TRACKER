import { z } from 'zod';
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../models/Interview.js';
import {
  createObjectIdSchema,
  createOptionalHttpUrlSchema,
  emptyStringToUndefined,
  strictDateSchema,
} from './commonSchemas.js';

export const INTERVIEW_SORT_FIELDS = [
  'interviewDate',
  'createdAt',
  'updatedAt',
  'status',
  'round',
];

export const INTERVIEW_TIMEFRAMES = ['all', 'upcoming', 'past'];

const applicationIdSchema = createObjectIdSchema('Application');
const optionalMeetingLinkSchema = createOptionalHttpUrlSchema('Meeting link');

export const createInterviewSchema = z
  .object({
    applicationId: applicationIdSchema,
    round: z
      .string({ error: 'Interview round is required' })
      .trim()
      .min(1, 'Interview round is required')
      .max(120, 'Interview round must be at most 120 characters'),
    interviewDate: strictDateSchema,
    interviewType: z
      .enum(INTERVIEW_TYPES, {
        error: `Interview type must be one of: ${INTERVIEW_TYPES.join(', ')}`,
      })
      .optional()
      .default('Video'),
    meetingLink: optionalMeetingLinkSchema.optional().default(''),
    notes: z
      .string({ error: 'Notes must be a string' })
      .trim()
      .max(4000, 'Notes must be at most 4000 characters')
      .optional()
      .default(''),
    status: z
      .enum(INTERVIEW_STATUSES, {
        error: `Status must be one of: ${INTERVIEW_STATUSES.join(', ')}`,
      })
      .optional()
      .default('Scheduled'),
  })
  .strict();

export const updateInterviewSchema = z
  .object({
    applicationId: applicationIdSchema.optional(),
    round: z
      .string({ error: 'Interview round must be a string' })
      .trim()
      .min(1, 'Interview round cannot be empty')
      .max(120, 'Interview round must be at most 120 characters')
      .optional(),
    interviewDate: strictDateSchema.optional(),
    interviewType: z
      .enum(INTERVIEW_TYPES, {
        error: `Interview type must be one of: ${INTERVIEW_TYPES.join(', ')}`,
      })
      .optional(),
    meetingLink: optionalMeetingLinkSchema.optional(),
    notes: z
      .string({ error: 'Notes must be a string' })
      .trim()
      .max(4000, 'Notes must be at most 4000 characters')
      .optional(),
    status: z
      .enum(INTERVIEW_STATUSES, {
        error: `Status must be one of: ${INTERVIEW_STATUSES.join(', ')}`,
      })
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const listInterviewsQuerySchema = z
  .object({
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
        .enum(INTERVIEW_STATUSES, {
          error: `Status filter must be one of: ${INTERVIEW_STATUSES.join(', ')}`,
        })
        .optional()
    ),
    interviewType: z.preprocess(
      emptyStringToUndefined,
      z
        .enum(INTERVIEW_TYPES, {
          error: `Interview type filter must be one of: ${INTERVIEW_TYPES.join(', ')}`,
        })
        .optional()
    ),
    applicationId: z.preprocess(
      emptyStringToUndefined,
      applicationIdSchema.optional()
    ),
    timeframe: z.preprocess(
      emptyStringToUndefined,
      z.enum(INTERVIEW_TIMEFRAMES).default('all')
    ),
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
    sortBy: z.preprocess(
      emptyStringToUndefined,
      z.enum(INTERVIEW_SORT_FIELDS).default('interviewDate')
    ),
    sortOrder: z.preprocess(
      emptyStringToUndefined,
      z.enum(['asc', 'desc']).optional()
    ),
  })
  .strict();
