import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const hasLiveMongoConfig = Boolean(process.env.MONGODB_URI?.trim() && process.env.JWT_SECRET?.trim());
const requireLiveDb = process.env.REQUIRE_LIVE_DB_TESTS === 'true';

test(
  'Live MongoDB Atlas integration: register, HTTP-only cookie login, /me, and logout',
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
    const testEmail = `applytrack.phase2.${Date.now()}@example.com`;
    await connectDatabase(process.env.MONGODB_URI);

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      const registerRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Integration Test User',
          email: testEmail,
          password: 'IntegrationPassword123',
        }),
      });
      assert.equal(registerRes.status, 201);
      const registerJson = await registerRes.json();
      assert.equal(registerJson.success, true);
      assert.equal(registerJson.data.user.passwordHash, undefined);

      const duplicateRes = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Integration Test User',
          email: testEmail,
          password: 'IntegrationPassword123',
        }),
      });
      assert.equal(duplicateRes.status, 409);

      const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: 'IntegrationPassword123',
        }),
      });
      assert.equal(loginRes.status, 200);
      const loginJson = await loginRes.json();
      assert.equal(loginJson.success, true);
      assert.equal(loginJson.data.token, undefined);
      assert.equal(loginJson.data.user.passwordHash, undefined);

      const setCookie = loginRes.headers.get('set-cookie');
      assert.ok(setCookie?.includes(`${AUTH_COOKIE_NAME}=`));
      const cookiePair = setCookie.split(';')[0];

      const meRes = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Cookie: cookiePair },
      });
      assert.equal(meRes.status, 200);
      const meJson = await meRes.json();
      assert.equal(meJson.data.user.email, testEmail);
      assert.equal(meJson.data.user.passwordHash, undefined);

      const wrongPassRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: 'WrongPassword123',
        }),
      });
      assert.equal(wrongPassRes.status, 401);
      assert.equal(wrongPassRes.headers.get('set-cookie'), null);

      const tokenRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: testEmail,
          password: 'IntegrationPassword123',
        }),
      });
      assert.equal(tokenRes.status, 200);
      const tokenCookiePair = tokenRes.headers.get('set-cookie').split(';')[0];

      const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: cookiePair,
          Origin: 'http://localhost:5173',
        },
      });
      assert.equal(logoutRes.status, 200);
      assert.match(logoutRes.headers.get('set-cookie') || '', new RegExp(`^${AUTH_COOKIE_NAME}=;`));

      // F6: Server-side tokenVersion revocation invalidates previously issued tokens across sessions
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: tokenCookiePair },
          })
        ).status,
        401
      );
      const bearerValue = tokenCookiePair.slice(AUTH_COOKIE_NAME.length + 1);
      assert.equal(
        (
          await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Authorization: `Bearer ${bearerValue}` },
          })
        ).status,
        401
      );
    } finally {
      await User.deleteOne({ email: testEmail });
      await new Promise((resolve) => server.close(resolve));
      await disconnectDatabase();
    }
  }
);
