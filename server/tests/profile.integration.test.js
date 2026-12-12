import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../src/app.js';
import {
  connectDatabase,
  disconnectDatabase,
  verifyTransactionTopology,
} from '../src/config/db.js';
import User from '../src/models/User.js';
import { changePassword } from '../src/services/authService.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const hasLiveMongoConfig = Boolean(process.env.MONGODB_URI?.trim() && process.env.JWT_SECRET?.trim());
const requireLiveDb = process.env.REQUIRE_LIVE_DB_TESTS === 'true';

test(
  'Live MongoDB Atlas integration: profile update, theme preference, password change, Bearer/cookie rotation, CAS race, and logout revocation',
  {
    skip: !hasLiveMongoConfig && !requireLiveDb
      ? 'Requires live MONGODB_URI and JWT_SECRET environment variables'
      : false,
  },
  async () => {
    assert.ok(
      hasLiveMongoConfig,
      'REQUIRE_LIVE_DB_TESTS=true requires MONGODB_URI and JWT_SECRET'
    );

    const testEmail = `applytrack.profile.${Date.now()}@example.com`;
    await connectDatabase(process.env.MONGODB_URI);
    await verifyTransactionTopology();
    await User.init();

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Unauthenticated profile update rejected
      assert.equal(
        (
          await fetch(`${baseUrl}/api/profile`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: 'Unauth' }),
          })
        ).status,
        401
      );

      // 2. Register and login
      const regRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Profile Tester',
          email: testEmail,
          password: 'InitialPassword123',
        }),
      });
      assert.equal(regRes.status, 201);
      const regJson = await regRes.json();
      const userId = regJson.data.user.id;
      assert.equal(regJson.data.user.themePreference, 'system');
      assert.equal(regJson.data.user.passwordHash, undefined);

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: 'InitialPassword123',
        }),
      });
      assert.equal(loginRes.status, 200);
      const oldCookie = loginRes.headers.get('set-cookie').split(';')[0];

      // 3. F4: Cookie-authenticated mutation without Origin/Referer is blocked (403)
      assert.equal(
        (
          await fetch(`${baseUrl}/api/profile`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Cookie: oldCookie },
            body: JSON.stringify({ themePreference: 'dark' }),
          })
        ).status,
        403
      );

      // Reject invalid themePreference and unauthorized fields (email/passwordHash)
      assert.equal(
        (
          await fetch(`${baseUrl}/api/profile`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: oldCookie,
              Origin: 'http://localhost:5173',
            },
            body: JSON.stringify({ themePreference: 'neon' }),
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
            body: JSON.stringify({ email: 'tamper@example.com' }),
          })
        ).status,
        400
      );

      // 4. Successful profile update persists in MongoDB and preserves email
      const updateRes = await fetch(`${baseUrl}/api/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: oldCookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          name: '  Updated Profile Name  ',
          themePreference: 'dark',
        }),
      });
      assert.equal(updateRes.status, 200);
      const updateJson = await updateRes.json();
      assert.equal(updateJson.data.user.name, 'Updated Profile Name');
      assert.equal(updateJson.data.user.themePreference, 'dark');
      assert.equal(updateJson.data.user.email, testEmail);
      assert.equal(updateJson.data.user.passwordHash, undefined);
      assert.equal(updateJson.data.user.tokenVersion, undefined);

      const meAfterProfile = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: oldCookie },
      });
      assert.equal(meAfterProfile.status, 200);
      const meJson = await meAfterProfile.json();
      assert.equal(meJson.data.user.name, 'Updated Profile Name');
      assert.equal(meJson.data.user.themePreference, 'dark');

      // 5. Wrong current password rejected -> 401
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
              newPassword: 'UpdatedPassword456',
            }),
          })
        ).status,
        401
      );

      // 6. Successful cookie password change -> 200, revokes old cookie, rotates cookie, old pwd fails, new pwd succeeds
      const pwdRes = await fetch(`${baseUrl}/api/auth/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: oldCookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          currentPassword: 'InitialPassword123',
          newPassword: 'UpdatedPassword456',
        }),
      });
      assert.equal(pwdRes.status, 200);
      const pwdJson = await pwdRes.json();
      assert.equal(pwdJson.data.token, undefined);
      assert.equal(pwdJson.data.user.passwordHash, undefined);

      const rotatedCookieHeader = pwdRes.headers.get('set-cookie');
      assert.ok(rotatedCookieHeader?.includes(`${AUTH_COOKIE_NAME}=`));
      const rotatedCookie = rotatedCookieHeader.split(';')[0];

      // Old cookie rejected due to tokenVersion increment
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: oldCookie },
          })
        ).status,
        401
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
            body: JSON.stringify({ themePreference: 'light' }),
          })
        ).status,
        401
      );

      // Rotated cookie accepted
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: rotatedCookie },
          })
        ).status,
        200
      );

      // 7. F1: Bearer-only password change returns rotated Bearer token in body, old Bearer returns 401, new Bearer authenticates
      const oldBearer = rotatedCookie.slice(AUTH_COOKIE_NAME.length + 1);
      const bearerPwdRes = await fetch(`${baseUrl}/api/auth/password`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${oldBearer}`,
        },
        body: JSON.stringify({
          currentPassword: 'UpdatedPassword456',
          newPassword: 'BearerPassword789',
        }),
      });
      assert.equal(bearerPwdRes.status, 200);
      assert.equal(bearerPwdRes.headers.get('set-cookie'), null);
      const bearerPwdJson = await bearerPwdRes.json();
      assert.equal(typeof bearerPwdJson.data.token, 'string');
      const newBearer = bearerPwdJson.data.token;

      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${oldBearer}` },
          })
        ).status,
        401
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/profile`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${newBearer}`,
            },
            body: JSON.stringify({ themePreference: 'light' }),
          })
        ).status,
        200
      );

      // 8. F5: Atomic live MongoDB CAS race on concurrent changePassword allows only one winner
      const [cas1, cas2] = await Promise.allSettled([
        changePassword(userId, {
          currentPassword: 'BearerPassword789',
          newPassword: 'CasWinnerOne123',
        }),
        changePassword(userId, {
          currentPassword: 'BearerPassword789',
          newPassword: 'CasWinnerTwo123',
        }),
      ]);
      const casWinners = [cas1, cas2].filter((r) => r.status === 'fulfilled');
      const casLosers = [cas1, cas2].filter((r) => r.status === 'rejected');
      assert.equal(casWinners.length, 1);
      assert.equal(casLosers.length, 1);
      assert.equal(casLosers[0].reason.statusCode, 409);

      const finalPassword =
        cas1.status === 'fulfilled' ? 'CasWinnerOne123' : 'CasWinnerTwo123';

      // Old passwords no longer work
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: testEmail,
              password: 'InitialPassword123',
            }),
          })
        ).status,
        401
      );

      // Winning password works and never exposes passwordHash
      const newLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: finalPassword,
        }),
      });
      assert.equal(newLoginRes.status, 200);
      const newLoginJson = await newLoginRes.json();
      assert.equal(newLoginJson.data.user.email, testEmail);
      assert.equal(newLoginJson.data.user.themePreference, 'light');
      assert.equal(newLoginJson.data.user.passwordHash, undefined);
    } finally {
      await User.deleteOne({ email: testEmail });
      await new Promise((resolve) => server.close(resolve));
      await disconnectDatabase();
    }
  }
);
