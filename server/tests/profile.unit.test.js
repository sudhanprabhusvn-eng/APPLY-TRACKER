import assert from 'node:assert/strict';
import test from 'node:test';
import bcryptjs from 'bcryptjs';
import cookieParser from 'cookie-parser';
import express from 'express';
import app, { errorHandler } from '../src/app.js';
import { createAuthController } from '../src/controllers/authController.js';
import { createAuthenticateMiddleware } from '../src/middleware/authMiddleware.js';
import {
  createApiRateLimiter,
  createAuthRateLimiter,
  createPasswordChangeRateLimiter,
} from '../src/middleware/rateLimiters.js';
import User, { THEME_PREFERENCES } from '../src/models/User.js';
import { createAuthRoutes } from '../src/routes/authRoutes.js';
import { createProfileRoutes } from '../src/routes/profileRoutes.js';
import {
  changePassword,
  loginUser,
  logoutUser,
  registerUser,
  updateProfile,
} from '../src/services/authService.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';
import { changePasswordSchema, updateProfileSchema } from '../src/validators/authValidators.js';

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

function createInMemoryUserModel(users) {
  return {
    async findOne({ email }) {
      const match = users.find((u) => u.email === email) ?? null;
      return match;
    },
    findOneWithSelect(filter) {
      const match = users.find((u) => u.email === filter.email) ?? null;
      const promise = Promise.resolve(match);
      promise.select = async () => match;
      return promise;
    },
    findById(id) {
      const match = users.find((u) => String(u._id) === String(id)) ?? null;
      const promise = Promise.resolve(match);
      promise.select = async () => match;
      return promise;
    },
    async create(doc) {
      const created = {
        _id: `65f00000000000000000000${users.length + 1}`,
        themePreference: 'system',
        tokenVersion: 0,
        ...doc,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      };
      users.push(created);
      return created;
    },
    async findOneAndUpdate(filter, update) {
      const idx = users.findIndex((u) => {
        if (String(u._id) !== String(filter._id)) return false;
        if (filter.passwordHash !== undefined && u.passwordHash !== filter.passwordHash) {
          return false;
        }
        if (filter.tokenVersion !== undefined && (u.tokenVersion ?? 0) !== filter.tokenVersion) {
          return false;
        }
        if (filter.$or) {
          const tv = u.tokenVersion;
          const matchesOr = filter.$or.some((cond) => {
            if (cond.tokenVersion === 0) return tv === 0;
            if (cond.tokenVersion?.$exists === false) return tv === undefined;
            return false;
          });
          if (!matchesOr) return false;
        }
        return true;
      });
      if (idx === -1) return null;
      const next = { ...users[idx] };
      if (update?.$set) {
        Object.assign(next, update.$set);
      }
      if (update?.$inc) {
        for (const [k, delta] of Object.entries(update.$inc)) {
          next[k] = (next[k] ?? 0) + delta;
        }
      }
      next.updatedAt = new Date();
      users[idx] = next;
      return next;
    },
  };
}

test('Zod updateProfileSchema and changePasswordSchema enforce bounds, enums, and reject unauthorized fields', () => {
  for (const theme of THEME_PREFERENCES) {
    const parsed = updateProfileSchema.safeParse({ name: '  Priya Nair  ', themePreference: theme });
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.name, 'Priya Nair');
    assert.equal(parsed.data.themePreference, theme);
  }

  for (const badProfile of [
    {},
    { name: 'A' },
    { themePreference: 'neon' },
    { email: 'hacked@example.com' },
    { passwordHash: 'fake' },
    { tokenVersion: 99 },
    { name: 'Valid Name', role: 'admin' },
  ]) {
    assert.equal(
      updateProfileSchema.safeParse(badProfile).success,
      false,
      `Expected updateProfile payload ${JSON.stringify(badProfile)} to fail`
    );
  }

  const validPwd = changePasswordSchema.safeParse({
    currentPassword: 'OldPassword123',
    newPassword: 'NewPassword456',
  });
  assert.equal(validPwd.success, true);

  // F7: Multibyte UTF-8 passwords enforce 72-byte limit on newPassword while allowing legacy currentPassword
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'a'.repeat(80),
      newPassword: '🔐'.repeat(18),
    }).success,
    true
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'OldPassword123',
      newPassword: '🔐'.repeat(19),
    }).success,
    false
  );
  assert.equal(
    changePasswordSchema.safeParse({
      currentPassword: 'OldPassword123',
      newPassword: 'é'.repeat(37),
    }).success,
    false
  );

  for (const badPwd of [
    { currentPassword: '', newPassword: 'NewPassword456' },
    { currentPassword: 'OldPassword123', newPassword: 'short' },
    { currentPassword: 'SamePassword123', newPassword: 'SamePassword123' },
    { currentPassword: 'OldPassword123', newPassword: 'NewPassword456', email: 'a@b.com' },
  ]) {
    assert.equal(
      changePasswordSchema.safeParse(badPwd).success,
      false,
      `Expected changePassword payload to fail`
    );
  }
});

test('User Mongoose schema enforces themePreference enum/default and strips passwordHash and tokenVersion in toJSON', async () => {
  assert.deepEqual(THEME_PREFERENCES, ['system', 'light', 'dark']);
  const user = new User({
    name: 'Test User',
    email: 'test.profile@example.com',
    passwordHash: 'hashed-pw',
  });
  await user.validate();
  assert.equal(user.themePreference, 'system');
  assert.equal(user.tokenVersion, 0);

  const json = user.toJSON();
  assert.equal(json.passwordHash, undefined);
  assert.equal(json.tokenVersion, undefined);
  assert.equal(json.__v, undefined);
  assert.equal(json.themePreference, 'system');

  await assert.rejects(() =>
    new User({
      name: 'Test User',
      email: 'test.badtheme@example.com',
      passwordHash: 'hashed-pw',
      themePreference: 'midnight',
    }).validate()
  );
});

test('updateProfile and changePassword enforce field allowlist, bcrypt verification, old/new password behavior, and tokenVersion bump', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'unit-test-profile-secret-key-32-chars!!';

  const users = [];
  const baseModel = createInMemoryUserModel(users);
  const UserModel = {
    ...baseModel,
    findOne: baseModel.findOneWithSelect,
  };

  try {
    const reg = await registerUser(
      { name: 'Riya Sen', email: 'riya@example.com', password: 'InitialPassword123' },
      { UserModel }
    );
    const userId = reg.user.id;
    assert.equal(reg.user.themePreference, 'system');

    // Attempt direct bypass with extra unauthorized fields -> allowlist strips email & passwordHash
    const updated = await updateProfile(
      userId,
      {
        name: '  Riya Updated  ',
        themePreference: 'dark',
        email: 'evil@example.com',
        passwordHash: 'tampered',
      },
      { UserModel }
    );
    assert.equal(updated.user.name, 'Riya Updated');
    assert.equal(updated.user.themePreference, 'dark');
    assert.equal(updated.user.email, 'riya@example.com');
    assert.equal(updated.user.passwordHash, undefined);
    assert.equal(updated.user.tokenVersion, undefined);

    // Wrong current password -> 401 and hash/tokenVersion unchanged
    await assert.rejects(
      () =>
        changePassword(
          userId,
          { currentPassword: 'WrongPassword123', newPassword: 'RotatedPassword123' },
          { UserModel }
        ),
      (err) => err.statusCode === 401
    );
    assert.equal(users[0].tokenVersion, 0);

    // Successful password change -> increments tokenVersion, rotates JWT, revokes old password
    const pwdRes = await changePassword(
      userId,
      { currentPassword: 'InitialPassword123', newPassword: 'RotatedPassword123' },
      { UserModel }
    );
    assert.equal(typeof pwdRes.token, 'string');
    assert.equal(pwdRes.user.passwordHash, undefined);
    assert.equal(users[0].tokenVersion, 1);
    assert.equal(await bcryptjs.compare('RotatedPassword123', users[0].passwordHash), true);

    // Old password no longer works
    await assert.rejects(
      () =>
        loginUser(
          { email: 'riya@example.com', password: 'InitialPassword123' },
          { UserModel }
        ),
      (err) => err.statusCode === 401
    );

    // New password works
    const newLogin = await loginUser(
      { email: 'riya@example.com', password: 'RotatedPassword123' },
      { UserModel }
    );
    assert.equal(newLogin.user.email, 'riya@example.com');
    assert.equal(newLogin.user.themePreference, 'dark');
    assert.equal(newLogin.user.passwordHash, undefined);

    // F8: Service-level empty / all-stripped profile updates reject with 400 before hitting DB
    let findOneAndUpdateCalled = false;
    const guardModel = {
      async findOneAndUpdate() {
        findOneAndUpdateCalled = true;
        return null;
      },
    };
    for (const emptyInput of [
      {},
      { email: 'evil@example.com', passwordHash: 'x', tokenVersion: 5 },
      { name: undefined, themePreference: undefined },
      null,
    ]) {
      await assert.rejects(
        () => updateProfile(userId, emptyInput, { UserModel: guardModel }),
        (err) => err.statusCode === 400
      );
    }
    assert.equal(findOneAndUpdateCalled, false);

    // F7: Legacy >72-byte password user can still log in and rotate to <=72-byte password
    const legacyHash = await bcryptjs.hash('a'.repeat(80), 10);
    users.push({
      _id: '65f000000000000000000088',
      name: 'Legacy User',
      email: 'legacy@example.com',
      passwordHash: legacyHash,
      themePreference: 'system',
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const legacyLogin = await loginUser(
      { email: 'legacy@example.com', password: 'a'.repeat(80) },
      { UserModel }
    );
    assert.equal(legacyLogin.user.email, 'legacy@example.com');
    await changePassword(
      '65f000000000000000000088',
      { currentPassword: 'a'.repeat(80), newPassword: '🔐'.repeat(18) },
      { UserModel }
    );

    // F5: Concurrent changePassword calls with identical old password allow only one winner; loser gets 409
    const raceUserId = '65f000000000000000000099';
    const raceHash = await bcryptjs.hash('ConcurrentOld123', 10);
    users.push({
      _id: raceUserId,
      name: 'Race User',
      email: 'race@example.com',
      passwordHash: raceHash,
      themePreference: 'system',
      tokenVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const [race1, race2] = await Promise.allSettled([
      changePassword(
        raceUserId,
        { currentPassword: 'ConcurrentOld123', newPassword: 'WinnerOne123!' },
        { UserModel }
      ),
      changePassword(
        raceUserId,
        { currentPassword: 'ConcurrentOld123', newPassword: 'WinnerTwo123!' },
        { UserModel }
      ),
    ]);
    const fulfilled = [race1, race2].filter((r) => r.status === 'fulfilled');
    const rejected = [race1, race2].filter((r) => r.status === 'rejected');
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    assert.equal(rejected[0].reason.statusCode, 409);
  } finally {
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('HTTP /api/profile and /api/auth/password enforce auth, CSRF, strict validation, cookie rotation, and old token revocation', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'unit-test-profile-secret-key-32-chars!!';

  const users = [];
  const baseModel = createInMemoryUserModel(users);
  const UserModel = {
    ...baseModel,
    findOne: baseModel.findOneWithSelect,
  };

  const controller = createAuthController({
    registerFn: (input) => registerUser(input, { UserModel }),
    loginFn: (input) => loginUser(input, { UserModel }),
    logoutFn: (uid) => logoutUser(uid, { UserModel }),
    updateProfileFn: (uid, input) => updateProfile(uid, input, { UserModel }),
    changePasswordFn: (uid, input) => changePassword(uid, input, { UserModel }),
  });

  const authGuard = createAuthenticateMiddleware({ UserModel });
  const noopDb = (_req, _res, next) => next();

  const testApp = express();
  testApp.use(cookieParser());
  testApp.use(express.json({ limit: '16kb' }));
  testApp.use(
    '/api/auth',
    createAuthRoutes({
      rateLimiter: createAuthRateLimiter({ limit: 30, windowMs: 60_000 }),
      passwordRateLimiter: createPasswordChangeRateLimiter({ limit: 5, windowMs: 60_000 }),
      dbGuard: noopDb,
      authGuard,
      controller,
    })
  );
  testApp.use(
    '/api/profile',
    createProfileRoutes({
      rateLimiter: createApiRateLimiter({ limit: 5, windowMs: 60_000 }),
      dbGuard: noopDb,
      authGuard,
      controller,
    })
  );
  testApp.use(errorHandler);

  const { server, baseUrl } = await startTestServer(testApp);

  try {
    // 1. Unauthenticated requests rejected -> 401
    assert.equal(
      (
        await fetch(`${baseUrl}/api/profile`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'No Auth' }),
        })
      ).status,
      401
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/password`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPassword: 'Password123',
            newPassword: 'Password456',
          }),
        })
      ).status,
      401
    );

    // 2. Register & login
    await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Kabir Mehta',
        email: 'kabir@example.com',
        password: 'InitialPassword123',
      }),
    });
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'kabir@example.com',
        password: 'InitialPassword123',
      }),
    });
    const oldCookie = loginRes.headers.get('set-cookie').split(';')[0];

    // 3. CSRF origin check blocks cross-origin cookie mutation -> 403
    assert.equal(
      (
        await fetch(`${baseUrl}/api/profile`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: oldCookie,
            Origin: 'null',
          },
          body: JSON.stringify({ name: 'Blocked CSRF' }),
        })
      ).status,
      403
    );

    // 4. Invalid themePreference and unauthorized fields rejected -> 400
    assert.equal(
      (
        await fetch(`${baseUrl}/api/profile`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: oldCookie,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ themePreference: 'solarized' }),
        })
      ).status,
      400
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/profile`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: oldCookie,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ email: 'other@example.com' }),
        })
      ).status,
      400
    );

    // 5. Valid profile update -> 200
    const profileRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: oldCookie,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({ name: 'Kabir M.', themePreference: 'light' }),
    });
    assert.equal(profileRes.status, 200);
    const profileJson = await profileRes.json();
    assert.equal(profileJson.data.user.name, 'Kabir M.');
    assert.equal(profileJson.data.user.themePreference, 'light');
    assert.equal(profileJson.data.user.email, 'kabir@example.com');
    assert.equal(profileJson.data.user.passwordHash, undefined);
    assert.equal(profileJson.data.user.tokenVersion, undefined);

    // 6. Rate limiter on /api/profile enforces 429 on 6th request
    await fetch(`${baseUrl}/api/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: oldCookie,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({ themePreference: 'dark' }),
    });
    const limitedProfile = await fetch(`${baseUrl}/api/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: oldCookie,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({ themePreference: 'system' }),
    });
    assert.equal(limitedProfile.status, 429);

    // 7. Password change with wrong current password -> 401
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/password`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: oldCookie,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({
            currentPassword: 'WrongPassword123',
            newPassword: 'UpdatedPassword123',
          }),
        })
      ).status,
      401
    );

    // 8. Successful cookie password change rotates cookie, never leaks token/hash, and revokes oldCookie
    const changePwdRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: oldCookie,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        currentPassword: 'InitialPassword123',
        newPassword: 'UpdatedPassword123',
      }),
    });
    assert.equal(changePwdRes.status, 200);
    const changePwdJson = await changePwdRes.json();
    assert.equal(changePwdJson.data.token, undefined);
    assert.equal(changePwdJson.data.user.passwordHash, undefined);

    const rotatedCookieHeader = changePwdRes.headers.get('set-cookie');
    assert.ok(rotatedCookieHeader?.includes(`${AUTH_COOKIE_NAME}=`));
    const rotatedCookie = rotatedCookieHeader.split(';')[0];
    assert.notEqual(rotatedCookie, oldCookie);

    // Old cookie is revoked -> 401
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Cookie: oldCookie },
        })
      ).status,
      401
    );

    // Rotated cookie works -> 200
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Cookie: rotatedCookie },
        })
      ).status,
      200
    );

    // 9. F1: Bearer-only password change returns rotated token in JSON without Set-Cookie, revokes old Bearer token
    const oldBearerToken = rotatedCookie.slice(AUTH_COOKIE_NAME.length + 1);
    const bearerPwdRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${oldBearerToken}`,
      },
      body: JSON.stringify({
        currentPassword: 'UpdatedPassword123',
        newPassword: 'BearerPassword456',
      }),
    });
    assert.equal(bearerPwdRes.status, 200);
    assert.equal(bearerPwdRes.headers.get('set-cookie'), null);
    const bearerPwdJson = await bearerPwdRes.json();
    assert.equal(typeof bearerPwdJson.data.token, 'string');
    assert.equal(bearerPwdJson.data.user.passwordHash, undefined);
    const newBearerToken = bearerPwdJson.data.token;
    assert.notEqual(newBearerToken, oldBearerToken);

    // Old Bearer token returns 401
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${oldBearerToken}` },
        })
      ).status,
      401
    );

    // New Bearer token authenticates subsequent requests -> 200
    assert.equal(
      (
        await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${newBearerToken}` },
        })
      ).status,
      200
    );

    // 10. F3: Dedicated password-change rate limiter enforces 429 on 6th attempt even with spoofed X-Forwarded-For
    await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newBearerToken}`,
        'X-Forwarded-For': '203.0.113.10',
      },
      body: JSON.stringify({ currentPassword: 'Wrong', newPassword: 'AnotherPassword1' }),
    });
    await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newBearerToken}`,
        'X-Forwarded-For': '203.0.113.11',
      },
      body: JSON.stringify({ currentPassword: 'Wrong', newPassword: 'AnotherPassword1' }),
    });
    const limitedPwdRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newBearerToken}`,
        'X-Forwarded-For': '203.0.113.12',
      },
      body: JSON.stringify({ currentPassword: 'Wrong', newPassword: 'AnotherPassword1' }),
    });
    assert.equal(limitedPwdRes.status, 429);

    // Register User B and verify per-user key isolation allows User B's password change despite User A's 429
    await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Second User',
        email: 'second@example.com',
        password: 'SecondPassword123',
      }),
    });
    const loginBRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'second@example.com',
        password: 'SecondPassword123',
      }),
    });
    const bearerB = loginBRes.headers.get('set-cookie').split(';')[0].slice(AUTH_COOKIE_NAME.length + 1);
    const pwdBRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bearerB}`,
      },
      body: JSON.stringify({
        currentPassword: 'SecondPassword123',
        newPassword: 'SecondPassword456',
      }),
    });
    assert.equal(pwdBRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('Real app returns 503 for PATCH /api/profile and PATCH /api/auth/password when DB is disconnected', async () => {
  const { server, baseUrl } = await startTestServer(app);
  try {
    const profileRes = await fetch(`${baseUrl}/api/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Offline' }),
    });
    assert.equal(profileRes.status, 503);

    const passwordRes = await fetch(`${baseUrl}/api/auth/password`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: 'OldPassword123',
        newPassword: 'NewPassword456',
      }),
    });
    assert.equal(passwordRes.status, 503);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
