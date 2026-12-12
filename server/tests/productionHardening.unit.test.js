import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import app from '../src/app.js';
import {
  getAllowedClientOrigins,
  getCookieSameSiteSetting,
  normalizeOrigin,
  resolveTrustProxySetting,
  validateRuntimeEnvironment,
} from '../src/config/env.js';
import { getAuthCookieOptions } from '../src/utils/cookies.js';
import { logger } from '../src/utils/logger.js';

function startTestServer(expressApp) {
  return new Promise((resolve) => {
    const server = http.createServer(expressApp);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test('env validation enforces production requirements and parses multi-origin CLIENT_URL safely', () => {
  assert.equal(normalizeOrigin('https://applytrack.example.com/'), 'https://applytrack.example.com');
  assert.equal(normalizeOrigin('null'), null);
  assert.equal(normalizeOrigin('file:///tmp/index.html'), null);

  assert.deepEqual(
    getAllowedClientOrigins('https://app.example.com/, https://admin.example.com, invalid-url'),
    ['https://app.example.com', 'https://admin.example.com']
  );

  assert.equal(resolveTrustProxySetting(undefined), false);
  assert.equal(resolveTrustProxySetting('1'), 1);
  assert.equal(resolveTrustProxySetting('loopback'), 'loopback');

  const prodMissing = validateRuntimeEnvironment({ NODE_ENV: 'production' });
  assert.equal(prodMissing.errors.length >= 3, true);

  const prodShortSecret = validateRuntimeEnvironment({
    NODE_ENV: 'production',
    JWT_SECRET: 'too-short',
    MONGODB_URI: 'mongodb+srv://cluster.example/db',
    CLIENT_URL: 'https://applytrack.vercel.app',
  });
  assert.match(prodShortSecret.errors[0], /32 characters/);

  const prodValid = validateRuntimeEnvironment({
    NODE_ENV: 'production',
    JWT_SECRET: 'a-very-strong-production-secret-at-least-32-chars',
    MONGODB_URI: 'mongodb+srv://cluster.example/db',
    CLIENT_URL: 'https://applytrack.vercel.app',
    COOKIE_SAMESITE: 'none',
  });
  assert.deepEqual(prodValid.errors, []);
});

test('getAuthCookieOptions forces secure=true when COOKIE_SAMESITE=none or NODE_ENV=production', () => {
  const prevSameSite = process.env.COOKIE_SAMESITE;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'development';
    process.env.COOKIE_SAMESITE = 'none';
    assert.equal(getCookieSameSiteSetting(), 'none');
    assert.deepEqual(getAuthCookieOptions(), {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
    });

    process.env.COOKIE_SAMESITE = 'lax';
    assert.deepEqual(getAuthCookieOptions(), {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    });
  } finally {
    if (prevSameSite === undefined) delete process.env.COOKIE_SAMESITE;
    else process.env.COOKIE_SAMESITE = prevSameSite;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test('requestContext emits X-Request-Id and /api/health/ready reports 503 when DB disconnected', async () => {
  const { server, baseUrl } = await startTestServer(app);
  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.ok(healthRes.headers.get('x-request-id'));

    const customId = 'req-trace-123456';
    const readyRes = await fetch(`${baseUrl}/api/health/ready`, {
      headers: { 'X-Request-Id': customId },
    });
    assert.equal(readyRes.status, 503);
    assert.equal(readyRes.headers.get('x-request-id'), customId);
    assert.deepEqual(await readyRes.json(), {
      success: false,
      message: 'Database connection unavailable',
      database: 'disconnected',
    });
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test('logger redacts sensitive credential keys before writing structured output', () => {
  const logged = [];
  const origLog = console.log;
  console.log = (msg) => logged.push(msg);
  try {
    logger.info('Audit event', {
      requestId: 'req-1',
      password: 'secret-password',
      jwtSecret: 'secret-jwt',
      mongoUri: 'mongodb://user:pass@host/db',
    });
    assert.equal(logged.length, 1);
    const parsed = JSON.parse(logged[0]);
    assert.equal(parsed.meta.requestId, 'req-1');
    assert.equal(parsed.meta.password, '[REDACTED]');
    assert.equal(parsed.meta.jwtSecret, '[REDACTED]');
    assert.equal(parsed.meta.mongoUri, '[REDACTED]');
  } finally {
    console.log = origLog;
  }
});
