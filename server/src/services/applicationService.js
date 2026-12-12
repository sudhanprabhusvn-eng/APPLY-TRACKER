import { runInTransaction } from '../config/db.js';
import Application from '../models/Application.js';
import Interview from '../models/Interview.js';
import { AppError } from '../utils/AppError.js';
import { buildCsvDocument } from '../utils/csv.js';
import { clampInt, escapeRegex } from '../utils/queryHelpers.js';

const ALLOWED_APPLICATION_FIELDS = [
  'company',
  'role',
  'jobType',
  'location',
  'jobUrl',
  'status',
  'applicationDate',
  'deadline',
  'notes',
];

const ALLOWED_SORT_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'applicationDate',
  'deadline',
  'company',
  'role',
  'status',
]);

function pickApplicationFields(input) {
  const sanitized = {};
  for (const field of ALLOWED_APPLICATION_FIELDS) {
    if (Object.hasOwn(input, field) && input[field] !== undefined) {
      sanitized[field] = input[field];
    }
  }
  return sanitized;
}

/**
 * Formats an Application document into a clean API response object.
 * @param {Record<string, any>} doc
 */
export function formatApplication(doc) {
  return {
    id: String(doc._id ?? doc.id),
    userId: String(doc.userId),
    company: doc.company,
    role: doc.role,
    jobType: doc.jobType,
    location: doc.location ?? '',
    jobUrl: doc.jobUrl ?? '',
    status: doc.status,
    applicationDate: doc.applicationDate,
    deadline: doc.deadline ?? null,
    notes: doc.notes ?? '',
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * Creates a new application strictly owned by the authenticated user.
 * @param {string} userId
 * @param {Record<string, any>} payload
 * @param {{ ApplicationModel?: typeof Application }} [deps]
 */
export async function createApplication(userId, payload, deps = {}) {
  const ApplicationModel = deps.ApplicationModel ?? Application;
  const safeFields = pickApplicationFields(payload);

  const created = await ApplicationModel.create({
    ...safeFields,
    userId,
  });

  return {
    application: formatApplication(created),
  };
}

export const APPLICATION_CSV_HEADERS = [
  'Company',
  'Job Role',
  'Job Type',
  'Location',
  'Job URL',
  'Application Status',
  'Applied Date',
  'Deadline',
  'Notes',
  'Created At',
  'Updated At',
];

function buildApplicationFilter(userId, query = {}) {
  const filter = { userId };

  if (query.status) {
    filter.status = query.status;
  }

  if (query.jobType) {
    filter.jobType = query.jobType;
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ company: pattern }, { role: pattern }];
  }

  return filter;
}

function buildApplicationSort(query = {}) {
  const sortBy = ALLOWED_SORT_FIELDS.has(query.sortBy) ? query.sortBy : 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 1 : -1;
  return { [sortBy]: sortOrder, _id: -1 };
}

/**
 * Lists paginated, filtered, sorted, and searched applications owned by the user.
 * @param {string} userId
 * @param {{
 *   search?: string,
 *   status?: string,
 *   jobType?: string,
 *   page?: number,
 *   limit?: number,
 *   sortBy?: string,
 *   sortOrder?: 'asc' | 'desc'
 * }} query
 * @param {{ ApplicationModel?: typeof Application }} [deps]
 */
export async function listApplications(userId, query = {}, deps = {}) {
  const ApplicationModel = deps.ApplicationModel ?? Application;

  const page = clampInt(query.page, 1, 1, 1000);
  const limit = clampInt(query.limit, 10, 1, 100);
  const filter = buildApplicationFilter(userId, query);
  const skip = (page - 1) * limit;
  const sort = buildApplicationSort(query);

  const [docs, total] = await Promise.all([
    ApplicationModel.find(filter).sort(sort).skip(skip).limit(limit),
    ApplicationModel.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    applications: docs.map(formatApplication),
    pagination: {
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page * limit < total,
      hasPrevPage: page > 1,
    },
  };
}

/**
 * Exports all filtered & deterministically sorted applications owned by the user as CSV.
 * @param {string} userId
 * @param {{
 *   search?: string,
 *   status?: string,
 *   jobType?: string,
 *   sortBy?: string,
 *   sortOrder?: 'asc' | 'desc'
 * }} [query]
 * @param {{ ApplicationModel?: typeof Application }} [deps]
 * @returns {Promise<string>}
 */
export async function exportApplicationsCsv(userId, query = {}, deps = {}) {
  const ApplicationModel = deps.ApplicationModel ?? Application;
  const filter = buildApplicationFilter(userId, query);
  const sort = buildApplicationSort(query);

  const dbQuery = ApplicationModel.find(filter).sort(sort);
  const docs = typeof dbQuery?.lean === 'function' ? await dbQuery.lean() : await dbQuery;

  const rows = (docs ?? []).map((doc) => [
    doc.company,
    doc.role,
    doc.jobType,
    doc.location ?? '',
    doc.jobUrl ?? '',
    doc.status,
    doc.applicationDate,
    doc.deadline ?? null,
    doc.notes ?? '',
    doc.createdAt,
    doc.updatedAt,
  ]);

  return buildCsvDocument(APPLICATION_CSV_HEADERS, rows);
}

/**
 * Retrieves a single application owned by the authenticated user.
 * Returns 404 for missing records or records owned by another user to prevent IDOR.
 * @param {string} userId
 * @param {string} applicationId
 * @param {{ ApplicationModel?: typeof Application }} [deps]
 */
export async function getApplicationById(userId, applicationId, deps = {}) {
  const ApplicationModel = deps.ApplicationModel ?? Application;
  const doc = await ApplicationModel.findOne({ _id: applicationId, userId });

  if (!doc) {
    throw new AppError('Application not found', 404);
  }

  return {
    application: formatApplication(doc),
  };
}

/**
 * Updates allowed fields of an application owned by the authenticated user.
 * @param {string} userId
 * @param {string} applicationId
 * @param {Record<string, any>} payload
 * @param {{ ApplicationModel?: typeof Application }} [deps]
 */
export async function updateApplication(userId, applicationId, payload, deps = {}) {
  const ApplicationModel = deps.ApplicationModel ?? Application;
  const safeUpdates = pickApplicationFields(payload);

  const updated = await ApplicationModel.findOneAndUpdate(
    { _id: applicationId, userId },
    { $set: safeUpdates },
    { returnDocument: 'after', runValidators: true }
  );

  if (!updated) {
    throw new AppError('Application not found', 404);
  }

  return {
    application: formatApplication(updated),
  };
}

/**
 * Deletes an application owned by the authenticated user and atomically cascades deletion
 * to any associated user-owned interviews inside a MongoDB transaction (fail-closed).
 * Only unit tests injecting mock models without a session bypass real transactions.
 * @param {string} userId
 * @param {string} applicationId
 * @param {{
 *   ApplicationModel?: typeof Application,
 *   InterviewModel?: typeof Interview,
 *   startSession?: () => Promise<any>,
 *   runInTransaction?: (fn: any) => Promise<any>
 * }} [deps]
 */
export async function deleteApplication(userId, applicationId, deps = {}) {
  const ApplicationModel = deps.ApplicationModel ?? Application;
  const InterviewModel = deps.InterviewModel ?? Interview;

  // Capture cascade requirement once up front before entering the transaction.
  const shouldCascade = Boolean(deps.InterviewModel) || InterviewModel === Interview;
  const requiresTransaction =
    ApplicationModel === Application ||
    (shouldCascade && InterviewModel === Interview) ||
    Boolean(deps.startSession || deps.runInTransaction);

  const executeDelete = async (session) => {
    const sessionOpts = session ? { session } : undefined;

    const deleted = await ApplicationModel.findOneAndDelete(
      { _id: applicationId, userId },
      sessionOpts
    );

    if (!deleted) {
      throw new AppError('Application not found', 404);
    }

    let deletedInterviewsCount = 0;
    if (shouldCascade) {
      const cascadeResult = await InterviewModel.deleteMany(
        { applicationId, userId },
        sessionOpts
      );
      deletedInterviewsCount = cascadeResult?.deletedCount ?? 0;
    }

    return {
      deletedId: String(deleted._id ?? deleted.id),
      deletedInterviewsCount,
    };
  };

  if (!requiresTransaction) {
    return executeDelete(null);
  }

  return runInTransaction(executeDelete, {
    startSession: deps.startSession,
    runInTransaction: deps.runInTransaction,
  });
}
