import 'dotenv/config';
import app from './app.js';
import {
  connectDatabase,
  disconnectDatabase,
  verifyTransactionTopology,
} from './config/db.js';
import Application from './models/Application.js';
import Interview from './models/Interview.js';
import User from './models/User.js';

import { MIN_PRODUCTION_JWT_SECRET_LENGTH } from './utils/jwt.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  const mongoUri = process.env.MONGODB_URI?.trim();
  const jwtSecret = process.env.JWT_SECRET?.trim();

  if (process.env.NODE_ENV === 'production') {
    if (!jwtSecret) {
      console.error('JWT_SECRET is required in production mode.');
      process.exit(1);
    }
    if (jwtSecret.length < MIN_PRODUCTION_JWT_SECRET_LENGTH) {
      console.error(
        `JWT_SECRET must be at least ${MIN_PRODUCTION_JWT_SECRET_LENGTH} characters in production mode.`
      );
      process.exit(1);
    }
  } else if (!jwtSecret) {
    console.warn('JWT_SECRET is not set. Authentication token issuance and verification will fail until configured.');
  }

  if (mongoUri) {
    try {
      await connectDatabase(mongoUri);
      await verifyTransactionTopology({ requireConnection: true });
      await Promise.all([User.init(), Application.init(), Interview.init()]);
    } catch (error) {
      console.error('Failed to connect to MongoDB:', error.message);
      process.exit(1);
    }
  } else if (process.env.NODE_ENV === 'production') {
    console.error('MONGODB_URI is required in production mode.');
    process.exit(1);
  } else {
    console.warn(
      'MONGODB_URI is not set. Starting server without MongoDB; /api/health remains active while database-backed routes return 503.'
    );
  }

  const server = app.listen(PORT, () => {
    console.log(`ApplyTrack API server listening on port ${PORT}`);
  });

  server.on('error', async (error) => {
    console.error('Failed to start ApplyTrack API server:', error.message);
    await disconnectDatabase();
    process.exit(1);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}. Shutting down ApplyTrack API server...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
