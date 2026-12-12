import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import {
  getAllowedClientOrigins,
  normalizeOrigin,
  resolveTrustProxySetting,
} from './config/env.js';
import { requestContext } from './middleware/requestContext.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import authRoutes from './routes/authRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import interviewRoutes from './routes/interviewRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import { logger } from './utils/logger.js';

const app = express();

app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY));

app.use(requestContext);
app.use(helmet());
app.use(
  cors({
    origin(requestOrigin, callback) {
      if (!requestOrigin) {
        return callback(null, true);
      }
      const normalized = normalizeOrigin(requestOrigin);
      const allowedOrigins = getAllowedClientOrigins();
      if (normalized && allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '16kb' }));

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/analytics', analyticsRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

export function errorHandler(err, req, res, _next) {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload',
    });
  }

  if (err?.name === 'ValidationError') {
    const errors = Object.values(err.errors ?? {}).map((item) => ({
      field: item.path || 'body',
      message: item.message,
    }));
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      ...(errors.length > 0 ? { errors } : {}),
    });
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid ID format',
    });
  }

  const statusCode = err?.statusCode || err?.status || 500;
  const isOperational = Boolean(err?.isOperational) || statusCode < 500;

  if (!isOperational || statusCode >= 500) {
    logger.error('API server error', {
      requestId: req?.requestId,
      method: req?.method,
      path: req?.path,
      statusCode,
      errorName: err?.name || 'Error',
      errorMessage: err?.message || 'Unknown error',
    });
  }

  const message =
    process.env.NODE_ENV === 'production' && !isOperational
      ? 'Internal server error'
      : err?.message || 'Internal server error';

  const payload = {
    success: false,
    message,
  };

  if (err?.details && statusCode < 500) {
    payload.errors = err.details;
  }

  return res.status(statusCode).json(payload);
}

app.use(errorHandler);

export default app;
