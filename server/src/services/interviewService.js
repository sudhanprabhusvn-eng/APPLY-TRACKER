import { runInTransaction } from '../config/db.js';
import Application from '../models/Application.js';
import Interview from '../models/Interview.js';
import { AppError } from '../utils/AppError.js';
import { clampInt, escapeRegex } from '../utils/queryHelpers.js';

const ALLOWED_INTERVIEW_FIELDS = [
  'applicationId',
  'round',
  'interviewDate',
  'interviewType',
  'meetingLink',
  'notes',
  'status',
];

const ALLOWED_SORT_FIELDS = new Set([
  'interviewDate',
  'createdAt',
  'updatedAt',
  'status',
  'round',
]);

const APPLICATION_POPULATE_FIELDS = 'company role jobType status';

function pickInterviewFields(input) {
  const sanitized = {};
  for (const field of ALLOWED_INTERVIEW_FIELDS) {
    if (Object.hasOwn(input, field) && input[field] !== undefined) {
      sanitized[field] = input[field];
    }
  }
  return sanitized;
}

function applyPopulateIfSupported(queryOrDoc, session = null) {
  if (queryOrDoc && typeof queryOrDoc.populate === 'function') {
    const populateArg = session
      ? {
          path: 'applicationId',
          select: APPLICATION_POPULATE_FIELDS,
          options: { session },
        }
      : {
          path: 'applicationId',
          select: APPLICATION_POPULATE_FIELDS,
        };
    return queryOrDoc.populate(populateArg);
  }
  return queryOrDoc;
}

/**
 * Acquires a transactional write-lock on the parent Application document by
 * bumping internal `__v` with `timestamps: false` so `updatedAt` and user-visible
 * fields remain unchanged while preventing WiredTiger write-skew against concurrent
 * `deleteApplication` calls.
 */
async function lockOwnedApplication(userId, applicationId, ApplicationModel, session) {
  const options = {
    timestamps: false,
    returnDocument: 'after',
    ...(session ? { session } : {}),
  };

  const ownedApplication = await ApplicationModel.findOneAndUpdate(
    { _id: applicationId, userId },
    { $inc: { __v: 1 } },
    options
  );

  if (!ownedApplication) {
    throw new AppError('Application not found', 404);
  }

  return ownedApplication;
}

/**
 * Formats an Interview document into a clean API response object.
 * @param {Record<string, any>} doc
 */
export function formatInterview(doc) {
  const appRef = doc.applicationId;
  const isPopulatedApp = Boolean(
    appRef && typeof appRef === 'object' && appRef.company !== undefined
  );

  const formatted = {
    id: String(doc._id ?? doc.id),
    userId: String(doc.userId),
    applicationId: String(isPopulatedApp ? appRef._id : appRef),
    round: doc.round,
    interviewDate: doc.interviewDate,
    interviewType: doc.interviewType,
    meetingLink: doc.meetingLink ?? '',
    notes: doc.notes ?? '',
    status: doc.status,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };

  if (isPopulatedApp) {
    formatted.application = {
      id: String(appRef._id ?? appRef.id),
      company: appRef.company,
      role: appRef.role,
      jobType: appRef.jobType,
      status: appRef.status,
    };
  }

  return formatted;
}

/**
 * Creates a new interview atomically within a transaction (fail-closed whenever
 * real models are used), coordinating on the parent Application document so
 * concurrent deletion cannot leave an orphan.
 * @param {string} userId
 * @param {Record<string, any>} payload
 * @param {{
 *   InterviewModel?: typeof Interview,
 *   ApplicationModel?: typeof Application,
 *   startSession?: () => Promise<any>,
 *   runInTransaction?: (fn: any) => Promise<any>
 * }} [deps]
 */
export async function createInterview(userId, payload, deps = {}) {
  const InterviewModel = deps.InterviewModel ?? Interview;
  const ApplicationModel = deps.ApplicationModel ?? Application;
  const safeFields = pickInterviewFields(payload);

  const requiresTransaction =
    InterviewModel === Interview ||
    ApplicationModel === Application ||
    Boolean(deps.startSession || deps.runInTransaction);

  const executeCreate = async (session) => {
    await lockOwnedApplication(userId, safeFields.applicationId, ApplicationModel, session);

    const createdResult = session
      ? await InterviewModel.create([{ ...safeFields, userId }], { session })
      : await InterviewModel.create({ ...safeFields, userId });

    const created = Array.isArray(createdResult) ? createdResult[0] : createdResult;
    return {
      interview: formatInterview(created),
    };
  };

  if (!requiresTransaction) {
    return executeCreate(null);
  }

  return runInTransaction(executeCreate, {
    startSession: deps.startSession,
    runInTransaction: deps.runInTransaction,
  });
}

/**
 * Lists paginated, filtered, sorted, and searched interviews owned by the user.
 * @param {string} userId
 * @param {{
 *   search?: string,
 *   status?: string,
 *   interviewType?: string,
 *   applicationId?: string,
 *   timeframe?: 'all' | 'upcoming' | 'past',
 *   page?: number,
 *   limit?: number,
 *   sortBy?: string,
 *   sortOrder?: 'asc' | 'desc'
 * }} query
 * @param {{ InterviewModel?: typeof Interview, now?: Date }} [deps]
 */
export async function listInterviews(userId, query = {}, deps = {}) {
  const InterviewModel = deps.InterviewModel ?? Interview;
  const referenceNow = deps.now ?? new Date();

  const page = clampInt(query.page, 1, 1, 1000);
  const limit = clampInt(query.limit, 10, 1, 100);
  const timeframe = ['all', 'upcoming', 'past'].includes(query.timeframe)
    ? query.timeframe
    : 'all';
  const sortBy = ALLOWED_SORT_FIELDS.has(query.sortBy) ? query.sortBy : 'interviewDate';
  const resolvedOrder =
    query.sortOrder === 'asc' || query.sortOrder === 'desc'
      ? query.sortOrder
      : timeframe === 'past'
        ? 'desc'
        : 'asc';
  const sortDir = resolvedOrder === 'asc' ? 1 : -1;

  const filter = { userId };

  if (query.status) {
    filter.status = query.status;
  }

  if (query.interviewType) {
    filter.interviewType = query.interviewType;
  }

  if (query.applicationId) {
    filter.applicationId = query.applicationId;
  }

  if (timeframe === 'upcoming') {
    filter.interviewDate = { $gte: referenceNow };
  } else if (timeframe === 'past') {
    filter.interviewDate = { $lt: referenceNow };
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ round: pattern }, { notes: pattern }];
  }

  const skip = (page - 1) * limit;
  const sort = { [sortBy]: sortDir, _id: -1 };

  const listQuery = applyPopulateIfSupported(
    InterviewModel.find(filter).sort(sort).skip(skip).limit(limit)
  );

  const [docs, total] = await Promise.all([
    listQuery,
    InterviewModel.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    interviews: docs.map(formatInterview),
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
 * Retrieves a single interview owned by the authenticated user.
 * Returns 404 for missing records or records owned by another user to prevent IDOR.
 * @param {string} userId
 * @param {string} interviewId
 * @param {{ InterviewModel?: typeof Interview }} [deps]
 */
export async function getInterviewById(userId, interviewId, deps = {}) {
  const InterviewModel = deps.InterviewModel ?? Interview;
  const doc = await applyPopulateIfSupported(
    InterviewModel.findOne({ _id: interviewId, userId })
  );

  if (!doc) {
    throw new AppError('Interview not found', 404);
  }

  return {
    interview: formatInterview(doc),
  };
}

/**
 * Updates allowed fields of an interview owned by the authenticated user.
 * If applicationId is changed, coordinates transactionally (fail-closed) with
 * the target parent Application document so reassignment cannot create an orphan.
 * @param {string} userId
 * @param {string} interviewId
 * @param {Record<string, any>} payload
 * @param {{
 *   InterviewModel?: typeof Interview,
 *   ApplicationModel?: typeof Application,
 *   startSession?: () => Promise<any>,
 *   runInTransaction?: (fn: any) => Promise<any>
 * }} [deps]
 */
export async function updateInterview(userId, interviewId, payload, deps = {}) {
  const InterviewModel = deps.InterviewModel ?? Interview;
  const ApplicationModel = deps.ApplicationModel ?? Application;
  const safeUpdates = pickInterviewFields(payload);

  const needsParentLock = safeUpdates.applicationId !== undefined;
  const requiresTransaction =
    needsParentLock &&
    (InterviewModel === Interview ||
      ApplicationModel === Application ||
      Boolean(deps.startSession || deps.runInTransaction));

  const executeUpdate = async (session) => {
    if (needsParentLock) {
      await lockOwnedApplication(userId, safeUpdates.applicationId, ApplicationModel, session);
    }

    const updated = await applyPopulateIfSupported(
      InterviewModel.findOneAndUpdate(
        { _id: interviewId, userId },
        { $set: safeUpdates },
        {
          returnDocument: 'after',
          runValidators: true,
          ...(session ? { session } : {}),
        }
      ),
      session
    );

    if (!updated) {
      throw new AppError('Interview not found', 404);
    }

    return {
      interview: formatInterview(updated),
    };
  };

  if (!requiresTransaction) {
    return executeUpdate(null);
  }

  return runInTransaction(executeUpdate, {
    startSession: deps.startSession,
    runInTransaction: deps.runInTransaction,
  });
}

/**
 * Deletes an interview owned by the authenticated user.
 * @param {string} userId
 * @param {string} interviewId
 * @param {{ InterviewModel?: typeof Interview }} [deps]
 */
export async function deleteInterview(userId, interviewId, deps = {}) {
  const InterviewModel = deps.InterviewModel ?? Interview;
  const deleted = await InterviewModel.findOneAndDelete({
    _id: interviewId,
    userId,
  });

  if (!deleted) {
    throw new AppError('Interview not found', 404);
  }

  return {
    deletedId: String(deleted._id ?? deleted.id),
  };
}
