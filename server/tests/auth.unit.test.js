import assert from 'node:assert/strict';
import test from 'node:test';
import bcryptjs from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import app from '../src/app.js';
import { connectDatabase } from '../src/config/db.js';
import { createAuthController } from '../src/controllers/authController.js';
import { createAuthenticateMiddleware } from '../src/middleware/authMiddleware.js';
import { createAuthRateLimiter } from '../src/middleware/rateLimiters.js';
import { validateRequest } from '../src/middleware/validateRequest.js';
import User from '../src/models/User.js';
import { createAuthRoutes } from '../src/routes/authRoutes.js';
import { loginUser, logoutUser, registerUser } from '../src/services/authService.js';
import { AUTH_COOKIE_NAME, getAuthCookieOptions, parseDurationToMs } from '../src/utils/cookies.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';
import { loginSchema, registerSchema } from '../src/validators/authValidators.js';

function startTestServer(expressApp) {
  return new Promise((resolve) => {
    const server = expressApp.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

function buildCookieTestApp(storedUsers) {
  const mockUserModel = {
    async findOne({ email }) {
      return storedUsers.find((u) => u.email === email) ?? null;
    },
    findById(id) {
      return storedUsers.find((u) => String(u._id) === String(id)) ?? null;
    },
    async findOneAndUpdate({ _id }, update) {
      const idx = storedUsers.findIndex((u) => String(u._id) === String(_id));
      if (idx === -1) return null;
      const next = { ...storedUsers[idx] };
      if (update?.$set) Object.assign(next, update.$set);
      if (update?.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          next[k] = (next[k] ?? 0) + delta;
        }
      }
      storedUsers[idx] = next;
      return next;
    },
    async create(doc) {
      const created = {
        _id: `65f00000000000000000000${storedUsers.length + 1}`,
        themePreference: 'system',
        tokenVersion: 0,
        ...doc,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      };
      storedUsers.push(created);
      return created;
    },
  };

  // Support .select('+passwordHash') chaining on findOne for loginUser
  const modelWithSelect = {
    findOne({ email }) {
      const match = storedUsers.find((u) => u.email === email) ?? null;
      const promise = Promise.resolve(match);
      promise.select = async () => match;
      return promise;
    },
    findById: mockUserModel.findById,
    findOneAndUpdate: mockUserModel.findOneAndUpdate,
    create: mockUserModel.create,
  };

  const controller = createAuthController({
    registerFn: (input) => registerUser(input, { UserModel: modelWithSelect }),
    loginFn: (input) => loginUser(input, { UserModel: modelWithSelect }),
    logoutFn: (uid) => logoutUser(uid, { UserModel: modelWithSelect }),
  });

  const authGuard = createAuthenticateMiddleware({ UserModel: modelWithSelect });
  const noopPass = (_req, _res, next) => next();

  const testApp = express();
  testApp.use(cookieParser());
  testApp.use(express.json({ limit: '16kb' }));
  testApp.use(
    '/api/auth',
    createAuthRoutes({
      rateLimiter: noopPass,
      dbGuard: noopPass,
      authGuard,
      controller,
    })
  );
  testApp.use((err, _req, res, _next) => {
    const statusCode = err?.statusCode || err?.status || 500;
    res.status(statusCode).json({
      success: false,
      message: err?.message || 'Internal server error',
    });
  });

  return testApp;
}

test('connectDatabase rejects missing MONGODB_URI without falling back', async () => {
  await assert.rejects(
    () => connectDatabase(''),
    /MONGODB_URI is not configured/
  );
});

test('JWT utility requires JWT_SECRET and round-trips tokens when configured', () => {
  const previousSecret = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;

  assert.throws(
    () => signAccessToken({ sub: 'u1', email: 'a@b.com' }),
    /JWT authentication is not configured/
  );

  process.env.JWT_SECRET = 'test-secret-for-unit-verification-only-32chars';
  try {
    const token = signAccessToken({ sub: 'user-123', email: 'student@applytrack.dev' });
    const decoded = verifyAccessToken(token);
    assert.equal(decoded.sub, 'user-123');
    assert.equal(decoded.email, 'student@applytrack.dev');

    // F10: Production enforces >= 32-char JWT_SECRET while dev permits shorter secrets
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'short-prod-secret';
    assert.throws(
      () => signAccessToken({ sub: 'u1', email: 'a@b.com' }),
      /at least 32 characters/
    );
    process.env.JWT_SECRET = 'test-secret-for-unit-verification-only-32chars';
    assert.equal(typeof signAccessToken({ sub: 'u1', email: 'a@b.com' }), 'string');
    process.env.NODE_ENV = prevEnv;
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('Cookie utilities compute expiration from JWT_EXPIRES_IN and align secure/SameSite flags', () => {
  assert.equal(parseDurationToMs('24h'), 24 * 60 * 60 * 1000);
  assert.equal(parseDurationToMs('30m'), 30 * 60 * 1000);
  assert.equal(parseDurationToMs('7d'), 7 * 24 * 60 * 60 * 1000);

  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.deepEqual(getAuthCookieOptions(), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    });
  } finally {
    process.env.NODE_ENV = prevEnv;
  }
});

test('Zod registerSchema and loginSchema normalize valid inputs and reject unexpected fields', () => {
  const validRegister = registerSchema.safeParse({
    name: '  Aarav Sharma  ',
    email: '  Aarav.Sharma@Example.COM ',
    password: 'StrongPassword123',
  });
  assert.equal(validRegister.success, true);
  assert.equal(validRegister.data.name, 'Aarav Sharma');
  assert.equal(validRegister.data.email, 'aarav.sharma@example.com');

  const extraFieldRegister = registerSchema.safeParse({
    name: 'Aarav',
    email: 'aarav@example.com',
    password: 'StrongPassword123',
    role: 'admin',
  });
  assert.equal(extraFieldRegister.success, false);

  const shortPassword = registerSchema.safeParse({
    name: 'Aarav',
    email: 'aarav@example.com',
    password: 'short',
  });
  assert.equal(shortPassword.success, false);

  // F7: 72-byte UTF-8 bcrypt ceiling enforced on registration (18 * 4 = 72 ok, 19 * 4 = 76 rejected)
  assert.equal(
    registerSchema.safeParse({
      name: 'Aarav',
      email: 'aarav@example.com',
      password: '🔐'.repeat(18),
    }).success,
    true
  );
  assert.equal(
    registerSchema.safeParse({
      name: 'Aarav',
      email: 'aarav@example.com',
      password: '🔐'.repeat(19),
    }).success,
    false
  );
  // Legacy >72-byte login passwords remain accepted for verification
  assert.equal(
    loginSchema.safeParse({
      email: 'aarav@example.com',
      password: 'a'.repeat(80),
    }).success,
    true
  );

  const invalidLogin = loginSchema.safeParse({
    email: 'not-an-email',
    password: '',
  });
  assert.equal(invalidLogin.success, false);
});

test('User Mongoose schema enforces normalization, select:false on passwordHash, and toJSON sanitization', async () => {
  assert.equal(User.schema.path('passwordHash').options.select, false);

  const user = new User({
    name: '  Priya Nair  ',
    email: '  PRIYA@Example.COM ',
    passwordHash: 'hashed-secret-value',
  });

  await user.validate();
  assert.equal(user.name, 'Priya Nair');
  assert.equal(user.email, 'priya@example.com');

  const serialized = user.toJSON();
  assert.equal(serialized.passwordHash, undefined);
  assert.equal(serialized.email, 'priya@example.com');
});

test('registerUser hashes password, prevents duplicates, and never exposes passwordHash', async () => {
  const users = [];
  const mockUserModel = {
    async findOne({ email }) {
      return users.find((u) => u.email === email) ?? null;
    },
    async create(doc) {
      const created = {
        _id: '65f000000000000000000001',
        ...doc,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      };
      users.push(created);
      return created;
    },
  };

  const result = await registerUser(
    {
      name: 'Rohan Verma',
      email: 'Rohan@Example.COM',
      password: 'SecurePassword99',
    },
    { UserModel: mockUserModel }
  );

  assert.equal(result.user.email, 'rohan@example.com');
  assert.equal(result.user.passwordHash, undefined);
  assert.equal(result.user.password, undefined);
  assert.notEqual(users[0].passwordHash, 'SecurePassword99');
  assert.equal(await bcryptjs.compare('SecurePassword99', users[0].passwordHash), true);

  await assert.rejects(
    () =>
      registerUser(
        {
          name: 'Rohan Verma',
          email: 'rohan@example.com',
          password: 'SecurePassword99',
        },
        { UserModel: mockUserModel }
      ),
    (err) => err.statusCode === 409 && /already exists/i.test(err.message)
  );

  const duplicateKeyModel = {
    async findOne() {
      return null;
    },
    async create() {
      const err = new Error('E11000 duplicate key error');
      err.code = 11000;
      throw err;
    },
  };

  await assert.rejects(
    () =>
      registerUser(
        {
          name: 'Rohan Verma',
          email: 'rohan@example.com',
          password: 'SecurePassword99',
        },
        { UserModel: duplicateKeyModel }
      ),
    (err) => err.statusCode === 409
  );
});

test('loginUser verifies password, issues JWT, and returns generic 401 without leaking email existence', async () => {
  const passwordHash = await bcryptjs.hash('CorrectPass123', 10);
  const storedUser = {
    _id: '65f000000000000000000002',
    name: 'Meera Iyer',
    email: 'meera@example.com',
    passwordHash,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };

  const mockUserModel = {
    findOne({ email }) {
      return {
        async select() {
          return email === storedUser.email ? storedUser : null;
        },
      };
    },
  };

  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-for-unit-verification-only-32chars';

  try {
    const loginResult = await loginUser(
      { email: '  MEERA@Example.COM ', password: 'CorrectPass123' },
      { UserModel: mockUserModel }
    );

    assert.equal(typeof loginResult.token, 'string');
    assert.equal(loginResult.user.email, 'meera@example.com');
    assert.equal(loginResult.user.passwordHash, undefined);

    const decoded = verifyAccessToken(loginResult.token);
    assert.equal(decoded.sub, storedUser._id);

    let unknownEmailMessage;
    await assert.rejects(
      () =>
        loginUser(
          { email: 'missing@example.com', password: 'WrongPassword' },
          { UserModel: mockUserModel }
        ),
      (err) => {
        unknownEmailMessage = err.message;
        return err.statusCode === 401;
      }
    );

    let wrongPasswordMessage;
    await assert.rejects(
      () =>
        loginUser(
          { email: 'meera@example.com', password: 'WrongPassword' },
          { UserModel: mockUserModel }
        ),
      (err) => {
        wrongPasswordMessage = err.message;
        return err.statusCode === 401;
      }
    );

    assert.equal(unknownEmailMessage, 'Invalid email or password');
    assert.equal(wrongPasswordMessage, unknownEmailMessage);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('HTTP cookie auth flow: login cookie issuance, /me verification (valid/missing/invalid/expired/deleted), CSRF, and logout', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-for-unit-verification-only-32chars';

  const users = [];
  const testApp = buildCookieTestApp(users);
  const { server, baseUrl } = await startTestServer(testApp);

  try {
    // 1. Register user via HTTP
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ananya Rao',
        email: 'ananya@example.com',
        password: 'StrongPassword123',
      }),
    });
    assert.equal(regRes.status, 201);
    const regJson = await regRes.json();
    assert.equal(regJson.data.user.passwordHash, undefined);

    // 2. Incorrect login must return 401 and must NOT set an auth cookie
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ananya@example.com',
        password: 'WrongPassword123',
      }),
    });
    assert.equal(badLoginRes.status, 401);
    assert.equal(badLoginRes.headers.get('set-cookie'), null);

    // 3. Successful login issues HTTP-only cookie and does NOT expose token in JSON
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ananya@example.com',
        password: 'StrongPassword123',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    assert.equal(loginJson.success, true);
    assert.equal(loginJson.data.token, undefined);
    assert.equal(loginJson.data.user.email, 'ananya@example.com');
    assert.equal(loginJson.data.user.passwordHash, undefined);

    const setCookieHeader = loginRes.headers.get('set-cookie');
    assert.ok(setCookieHeader, 'Expected Set-Cookie header on successful login');
    assert.match(setCookieHeader, new RegExp(`^${AUTH_COOKIE_NAME}=`));
    assert.match(setCookieHeader, /HttpOnly/i);
    assert.match(setCookieHeader, /SameSite=Lax/i);
    assert.match(setCookieHeader, /Path=\//i);

    const cookiePair = setCookieHeader.split(';')[0];

    // 4. Missing token on GET /api/auth/me -> 401
    const missingTokenRes = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(missingTokenRes.status, 401);
    assert.deepEqual(await missingTokenRes.json(), {
      success: false,
      message: 'Authentication required',
    });

    // 5. Invalid/malformed token on GET /api/auth/me -> 401
    const invalidCookieRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=not.a.valid.jwt` },
    });
    assert.equal(invalidCookieRes.status, 401);
    assert.deepEqual(await invalidCookieRes.json(), {
      success: false,
      message: 'Invalid authentication token',
    });

    // 6. Expired token on GET /api/auth/me -> 401
    const expiredToken = signAccessToken(
      { sub: users[0]._id, email: users[0].email },
      '-1s'
    );
    const expiredRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${expiredToken}` },
    });
    assert.equal(expiredRes.status, 401);
    assert.deepEqual(await expiredRes.json(), {
      success: false,
      message: 'Authentication token has expired',
    });

    // 7. Valid cookie token on GET /api/auth/me -> 200 with safe profile (no passwordHash)
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.success, true);
    assert.equal(meJson.data.user.email, 'ananya@example.com');
    assert.equal(meJson.data.user.name, 'Ananya Rao');
    assert.equal(meJson.data.user.passwordHash, undefined);

    // 8. Valid Bearer fallback on GET /api/auth/me -> 200
    const tokenValue = cookiePair.slice(AUTH_COOKIE_NAME.length + 1);
    const bearerRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokenValue}` },
    });
    assert.equal(bearerRes.status, 200);

    // 8b. F2: Dual conflicting Cookie + Authorization Bearer rejected -> 401
    const dualRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: {
        Cookie: cookiePair,
        Authorization: `Bearer ${tokenValue}`,
      },
    });
    assert.equal(dualRes.status, 401);

    // 9. F4: CSRF fail-closed blocks missing Origin+Referer, cross-origin, empty Origin, and opaque origins
    const missingOriginBlocked = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
      },
    });
    assert.equal(missingOriginBlocked.status, 403);

    const emptyOriginBlocked = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        Origin: '',
        Referer: 'http://localhost:5173/dashboard',
      },
    });
    assert.equal(emptyOriginBlocked.status, 403);

    const csrfBlockedRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        Origin: 'https://malicious.example.com',
      },
    });
    assert.equal(csrfBlockedRes.status, 403);

    const nullOriginBlockedRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        Origin: 'null',
      },
    });
    assert.equal(nullOriginBlockedRes.status, 403);

    const fileOriginBlockedRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        Origin: 'file://',
      },
    });
    assert.equal(fileOriginBlockedRes.status, 403);

    // Malformed CLIENT_URL must also fail closed rather than allowing cross-site origins
    const prevClientUrl = process.env.CLIENT_URL;
    process.env.CLIENT_URL = 'not-a-valid-url';
    try {
      const badClientUrlBlocked = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: cookiePair,
          Origin: 'http://localhost:5173',
        },
      });
      assert.equal(badClientUrlBlocked.status, 403);
    } finally {
      if (prevClientUrl === undefined) {
        delete process.env.CLIENT_URL;
      } else {
        process.env.CLIENT_URL = prevClientUrl;
      }
    }

    // Valid Referer fallback when Origin is absent succeeds
    const validRefererLogout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        Referer: 'http://localhost:5173/dashboard',
      },
    });
    assert.equal(validRefererLogout.status, 200);

    // Re-login to test Origin-based logout + global tokenVersion revocation
    const reloginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'ananya@example.com',
        password: 'StrongPassword123',
      }),
    });
    const freshCookie = reloginRes.headers.get('set-cookie').split(';')[0];
    const freshBearer = freshCookie.slice(AUTH_COOKIE_NAME.length + 1);

    // 10. Logout clears cookie with matching attributes, returns 200, and revokes Bearer & cookie tokens
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: freshCookie,
        Origin: 'http://localhost:5173',
      },
    });
    assert.equal(logoutRes.status, 200);
    assert.deepEqual(await logoutRes.json(), {
      success: true,
      message: 'Logged out successfully',
    });
    const clearCookieHeader = logoutRes.headers.get('set-cookie');
    assert.ok(clearCookieHeader, 'Expected Set-Cookie clearing header on logout');
    assert.match(clearCookieHeader, new RegExp(`^${AUTH_COOKIE_NAME}=;`));
    assert.match(clearCookieHeader, /Expires=Thu, 01 Jan 1970/i);
    assert.match(clearCookieHeader, /HttpOnly/i);
    assert.match(clearCookieHeader, /SameSite=Lax/i);
    assert.match(clearCookieHeader, /Path=\//i);

    // F6: Both cookie and Bearer token issued prior to logout are revoked -> 401
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Cookie: freshCookie },
        })
      ).status,
      401
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${freshBearer}` },
        })
      ).status,
      401
    );

    // 11. Deleted user with otherwise valid token -> 401
    users.length = 0;
    const deletedUserRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(deletedUserRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('HTTP endpoints preserve /api/health, return 503 without DB on auth routes, and reject malformed JSON', async () => {
  const { server, baseUrl } = await startTestServer(app);
  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), {
      success: true,
      message: 'ApplyTrack API is running',
    });

    const malformedRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name": ',
    });
    assert.equal(malformedRes.status, 400);
    assert.deepEqual(await malformedRes.json(), {
      success: false,
      message: 'Invalid JSON payload',
    });

    const noDbRegisterRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test User',
        email: 'test@example.com',
        password: 'StrongPassword123',
      }),
    });
    assert.equal(noDbRegisterRes.status, 503);
    assert.deepEqual(await noDbRegisterRes.json(), {
      success: false,
      message: 'Database connection unavailable',
    });

    const noDbLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'test@example.com',
        password: 'StrongPassword123',
      }),
    });
    assert.equal(noDbLoginRes.status, 503);

    const noDbMeRes = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(noDbMeRes.status, 503);

    const logoutWithoutDbRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
    });
    assert.equal(logoutWithoutDbRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('validateRequest rejects non-object JSON arrays and rate limiter enforces 429', async () => {
  const miniApp = express();
  miniApp.use(express.json());
  miniApp.post(
    '/limited',
    createAuthRateLimiter({ limit: 2, windowMs: 60_000 }),
    validateRequest(loginSchema),
    (_req, res) => res.status(200).json({ success: true })
  );

  const { server, baseUrl } = await startTestServer(miniApp);
  try {
    const arrayPayloadRes = await fetch(`${baseUrl}/limited`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(['not', 'an', 'object']),
    });
    assert.equal(arrayPayloadRes.status, 400);

    const secondRes = await fetch(`${baseUrl}/limited`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    assert.equal(secondRes.status, 200);

    const thirdRes = await fetch(`${baseUrl}/limited`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
    });
    assert.equal(thirdRes.status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
