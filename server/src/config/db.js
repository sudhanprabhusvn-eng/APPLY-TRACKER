import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';

let errorListenerRegistered = false;

const TRANSIENT_LABELS = new Set([
  'TransientTransactionError',
  'UnknownTransactionCommitResult',
]);

function isUnsupportedTopologyError(error) {
  const message = error?.message || '';
  return (
    error?.code === 20 ||
    error?.codeName === 'IllegalOperation' ||
    /Transaction numbers are only allowed on a replica set member or mongos|Sessions are not supported/i.test(
      message
    )
  );
}

function isTransientTransactionError(error) {
  if (!error) return false;
  if (error.code === 112 || error.codeName === 'WriteConflict') {
    return true;
  }
  if (typeof error.hasErrorLabel === 'function') {
    return (
      error.hasErrorLabel('TransientTransactionError') ||
      error.hasErrorLabel('UnknownTransactionCommitResult')
    );
  }
  if (Array.isArray(error.errorLabels)) {
    return error.errorLabels.some((label) => TRANSIENT_LABELS.has(label));
  }
  return false;
}

function classifyTransactionError(error) {
  if (error instanceof AppError) {
    return error;
  }
  if (isUnsupportedTopologyError(error)) {
    return new AppError(
      'MongoDB transactions require a replica set or supported sharded deployment (such as MongoDB Atlas).',
      503
    );
  }
  if (isTransientTransactionError(error)) {
    return new AppError(
      'Database transaction conflict after retries. Please retry the request.',
      409
    );
  }
  return error;
}

/**
 * Establishes a MongoDB connection using the provided URI.
 * Never logs connection strings or credentials and never falls back to another database.
 * @param {string} [uri]
 * @returns {Promise<import('mongoose').Connection>}
 */
export async function connectDatabase(uri = process.env.MONGODB_URI) {
  if (typeof uri !== 'string' || uri.trim().length === 0) {
    throw new Error(
      'MONGODB_URI is not configured. Set MONGODB_URI in server/.env to connect to MongoDB.'
    );
  }

  if (!errorListenerRegistered) {
    mongoose.connection.on('error', (error) => {
      console.error('MongoDB connection error:', error.message);
    });
    errorListenerRegistered = true;
  }

  await mongoose.connect(uri.trim(), {
    serverSelectionTimeoutMS: 5000,
  });

  console.log(`Connected to MongoDB database: ${mongoose.connection.name}`);
  return mongoose.connection;
}

/**
 * Verifies the connected MongoDB deployment supports multi-document transactions
 * (replica set or mongos sharded router, as provided by MongoDB Atlas).
 * @param {{ connection?: import('mongoose').Connection, requireConnection?: boolean }} [deps]
 * @returns {Promise<void>}
 */
export async function verifyTransactionTopology(deps = {}) {
  const connection = deps.connection ?? mongoose.connection;
  const requireConnection =
    deps.requireConnection ?? process.env.NODE_ENV === 'production';
  const connected = connection.readyState === 1;

  if (!connected || !connection.db) {
    if (requireConnection) {
      throw new Error(
        'Cannot verify MongoDB transaction topology without an active database connection.'
      );
    }
    return;
  }

  let hello;
  try {
    hello = await connection.db.admin().command({ hello: 1 });
  } catch (error) {
    const reason =
      error?.codeName ||
      (error?.code !== undefined ? `code ${error.code}` : error?.name || 'command error');
    throw new Error(
      `Failed to verify MongoDB transaction topology (${reason}). Ensure the deployment is a replica set or MongoDB Atlas and allows the hello command.`
    );
  }

  const isReplicaSet = Boolean(hello?.setName);
  const isSharded = hello?.msg === 'isdbgrid';

  if (!isReplicaSet && !isSharded) {
    throw new Error(
      'Connected MongoDB instance is standalone and does not support multi-document transactions. Use a replica set or MongoDB Atlas.'
    );
  }
}

/**
 * Closes the active MongoDB connection if open.
 * @returns {Promise<void>}
 */
export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

/**
 * Reports whether Mongoose currently holds an active database connection.
 * @returns {boolean}
 */
export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Executes `work(session)` inside a MongoDB transaction (fail-closed).
 * Never silently falls back to non-transactional execution when transactions
 * are unavailable, never masks primary operation errors during abort/endSession,
 * and always cleans up the session.
 * @template T
 * @param {(session: import('mongoose').ClientSession) => Promise<T>} work
 * @param {{
 *   runInTransaction?: (fn: any) => Promise<T>,
 *   startSession?: () => Promise<any>,
 *   maxRetries?: number
 * }} [deps]
 * @returns {Promise<T>}
 */
export async function runInTransaction(work, deps = {}) {
  if (typeof deps.runInTransaction === 'function') {
    return deps.runInTransaction(work);
  }

  let startSession = deps.startSession;
  if (!startSession) {
    if (!isDatabaseConnected()) {
      throw new AppError(
        'Database transaction unavailable without an active MongoDB connection.',
        503
      );
    }
    startSession = () => mongoose.startSession();
  }

  let session;
  try {
    session = await startSession();
  } catch (error) {
    throw classifyTransactionError(error);
  }

  let primaryError = null;

  try {
    if (typeof session.withTransaction === 'function') {
      const maxAttempts = deps.maxRetries ?? 3;
      let attempt = 0;
      let result;

      while (true) {
        attempt += 1;
        try {
          await session.withTransaction(async () => {
            result = await work(session);
          });
          return result;
        } catch (error) {
          if (isTransientTransactionError(error) && attempt < maxAttempts) {
            continue;
          }
          primaryError = error;
          throw classifyTransactionError(error);
        }
      }
    }

    session.startTransaction();
    try {
      const result = await work(session);
      await session.commitTransaction();
      return result;
    } catch (error) {
      primaryError = error;
      try {
        await session.abortTransaction();
      } catch (abortErr) {
        console.error('Failed to abort MongoDB transaction:', abortErr.message);
      }
      throw classifyTransactionError(primaryError);
    }
  } finally {
    if (session && typeof session.endSession === 'function') {
      try {
        await session.endSession();
      } catch (endErr) {
        console.error('Failed to end MongoDB session:', endErr.message);
        if (!primaryError) {
          // Do not throw if work succeeded, or log safely without masking errors
        }
      }
    }
  }
}
