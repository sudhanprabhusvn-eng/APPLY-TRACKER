import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import analyticsRoutes from './routes/analyticsRoutes.js';
import applicationRoutes from './routes/applicationRoutes.js';
import authRoutes from './routes/authRoutes.js';
import healthRoutes from './routes/healthRoutes.js';
import interviewRoutes from './routes/interviewRoutes.js';
import profileRoutes from './routes/profileRoutes.js';

const app = express();

function resolveTrustProxySetting(rawValue) {
  if (!rawValue) return false;
  const normalized = String(rawValue).trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return false;
  if (/^\d+$/.test(normalized)) return Number(normalized);
  if (normalized === 'loopback') return 'loopback';
  return false;
}

app.set('trust proxy', resolveTrustProxySetting(process.env.TRUST_PROXY));

const allowedOrigin = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(helmet());
app.use(
  cors({
    origin: allowedOrigin,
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

export function errorHandler(err, _req, res, _next) {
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
