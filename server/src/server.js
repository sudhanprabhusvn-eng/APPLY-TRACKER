import 'dotenv/config';
import app from './app.js';
import {
  connectDatabase,
  disconnectDatabase,
  verifyTransactionTopology,
} from './config/db.js';
import { validateRuntimeEnvironment } from './config/env.js';
import Application from './models/Application.js';
import Interview from './models/Interview.js';
import User from './models/User.js';
import { logger } from './utils/logger.js';

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  const { errors, warnings } = validateRuntimeEnvironment(process.env);

  for (const warning of warnings) {
    logger.warn(warning);
  }

  if (errors.length > 0) {
    for (const err of errors) {
      logger.error(err);
    }
    process.exit(1);
  }

  const mongoUri = process.env.MONGODB_URI?.trim();

  if (mongoUri) {
    try {
      await connectDatabase(mongoUri);
      await verifyTransactionTopology({ requireConnection: true });
      await Promise.all([User.init(), Application.init(), Interview.init()]);
    } catch (error) {
      logger.error('Failed to connect to MongoDB', {
        errorMessage: error.message,
      });
      process.exit(1);
    }
  }

  const server = app.listen(PORT, () => {
    logger.info(`ApplyTrack API server listening on port ${PORT}`);
  });

  server.on('error', async (error) => {
    logger.error('Failed to start ApplyTrack API server', {
      errorMessage: error.message,
    });
    await disconnectDatabase();
    process.exit(1);
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}. Shutting down ApplyTrack API server...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
