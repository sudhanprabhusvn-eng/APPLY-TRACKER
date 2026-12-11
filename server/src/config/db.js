import mongoose from 'mongoose';

let errorListenerRegistered = false;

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
