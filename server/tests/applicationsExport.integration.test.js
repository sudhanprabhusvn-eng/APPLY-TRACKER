import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../src/app.js';
import {
  connectDatabase,
  disconnectDatabase,
  verifyTransactionTopology,
} from '../src/config/db.js';
import Application from '../src/models/Application.js';
import User from '../src/models/User.js';
import { APPLICATION_CSV_HEADERS } from '../src/services/applicationService.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const hasLiveMongoConfig = Boolean(process.env.MONGODB_URI?.trim() && process.env.JWT_SECRET?.trim());
const requireLiveDb = process.env.REQUIRE_LIVE_DB_TESTS === 'true';

function parseRfc4180Csv(csvText) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && csvText[i + 1] === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += 1;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

async function registerAndLoginUser(baseUrl, { name, email, password }) {
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get('set-cookie');
  assert.ok(setCookie?.includes(`${AUTH_COOKIE_NAME}=`));

  return {
    userId: regJson.data.user.id,
    cookie: setCookie.split(';')[0],
  };
}

test(
  'Live MongoDB Atlas integration: Applications CSV export, multi-page completeness, filtering, escaping, formula neutralization, and user isolation',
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

    const suffix = Date.now();
    const createdUserIds = [];

    await connectDatabase(process.env.MONGODB_URI);
    await verifyTransactionTopology();
    await Promise.all([User.init(), Application.init()]);

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Unauthenticated export rejected -> 401
      assert.equal((await fetch(`${baseUrl}/api/applications/export`)).status, 401);

      const userA = await registerAndLoginUser(baseUrl, {
        name: 'CSV User A',
        email: `applytrack.csv.a.${suffix}@example.com`,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userA.userId);

      const userB = await registerAndLoginUser(baseUrl, {
        name: 'CSV User B',
        email: `applytrack.csv.b.${suffix}@example.com`,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userB.userId);

      const userEmpty = await registerAndLoginUser(baseUrl, {
        name: 'CSV Empty User',
        email: `applytrack.csv.empty.${suffix}@example.com`,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userEmpty.userId);

      // 2. Empty application list returns valid CSV with headers and exact HTTP headers
      const emptyExportRes = await fetch(`${baseUrl}/api/applications/export`, {
        headers: { Cookie: userEmpty.cookie },
      });
      assert.equal(emptyExportRes.status, 200);
      assert.match(emptyExportRes.headers.get('content-type') || '', /^text\/csv;\s*charset=utf-8/i);
      assert.equal(
        emptyExportRes.headers.get('content-disposition'),
        'attachment; filename="applytrack-applications.csv"'
      );
      const emptyRows = parseRfc4180Csv(await emptyExportRes.text());
      assert.equal(emptyRows.length, 1);
      assert.deepEqual(emptyRows[0], APPLICATION_CSV_HEADERS);

      // 3. Seed 14 applications for User A (> default page size 10), including commas, quotes, newlines, and formula payloads
      await Application.create({
        userId: userA.userId,
        company: 'Acme, "Cloud" Systems',
        role: '=CMD("evil")',
        jobType: 'Internship',
        location: 'Bengaluru, IN',
        jobUrl: 'https://example.com/jobs/1',
        status: 'Interview',
        applicationDate: new Date('2026-12-01T00:00:00Z'),
        deadline: new Date('2026-12-25T00:00:00Z'),
        notes: 'Round 1 notes\nPrepare "Node" & DB',
      });

      await Application.create({
        userId: userA.userId,
        company: '+DangerCorp',
        role: '\u0007   -EvilRole',
        jobType: 'Full-time',
        location: '',
        jobUrl: '',
        status: 'Shortlisted',
        applicationDate: new Date('2026-12-02T00:00:00Z'),
        deadline: null,
        notes: '\u0007@SUM(A1:A5)',
      });

      const bulkApps = [];
      for (let i = 3; i <= 14; i += 1) {
        bulkApps.push({
          userId: userA.userId,
          company: `PageApp ${String(i).padStart(2, '0')}`,
          role: i % 2 === 0 ? 'Backend Intern' : 'Fullstack Dev',
          jobType: i % 2 === 0 ? 'Internship' : 'Full-time',
          status: i % 3 === 0 ? 'Interview' : 'Applied',
          applicationDate: new Date(Date.UTC(2026, 11, i)),
          deadline: null,
        });
      }
      await Application.insertMany(bulkApps);

      // Seed User B application that must NEVER appear in User A's export
      await Application.create({
        userId: userB.userId,
        company: 'UserB Private Company',
        role: 'Secret Role',
        jobType: 'Contract',
        status: 'Selected',
      });

      // 4. Reject query tampering (userId or unknown keys) -> 400
      assert.equal(
        (
          await fetch(`${baseUrl}/api/applications/export?userId=${userB.userId}`, {
            headers: { Cookie: userA.cookie },
          })
        ).status,
        400
      );

      // 5. Full export returns all 14 User A records across multiple pages, excludes User B, escapes CSV & neutralizes formulas
      const fullRes = await fetch(
        `${baseUrl}/api/applications/export?sortBy=applicationDate&sortOrder=asc`,
        { headers: { Cookie: userA.cookie } }
      );
      assert.equal(fullRes.status, 200);
      assert.match(fullRes.headers.get('content-type') || '', /^text\/csv;\s*charset=utf-8/i);
      assert.equal(
        fullRes.headers.get('content-disposition'),
        'attachment; filename="applytrack-applications.csv"'
      );

      const fullCsvText = await fullRes.text();
      assert.equal(fullCsvText.includes('UserB Private Company'), false);

      const fullRows = parseRfc4180Csv(fullCsvText);
      assert.equal(fullRows.length, 15); // 1 header + 14 records
      assert.deepEqual(fullRows[0], APPLICATION_CSV_HEADERS);

      // Verify row 1 (commas, quotes, newlines, formula on Role)
      assert.deepEqual(fullRows[1].slice(0, 9), [
        'Acme, "Cloud" Systems',
        '\'=CMD("evil")',
        'Internship',
        'Bengaluru, IN',
        'https://example.com/jobs/1',
        'Interview',
        '2026-12-01T00:00:00.000Z',
        '2026-12-25T00:00:00.000Z',
        'Round 1 notes\nPrepare "Node" & DB',
      ]);

      // Verify row 2 (control-char + whitespace formula prefixes & empty values)
      assert.equal(fullRows[2][0], "'+DangerCorp");
      assert.equal(fullRows[2][1], "'\u0007   -EvilRole");
      assert.equal(fullRows[2][3], '');
      assert.equal(fullRows[2][4], '');
      assert.equal(fullRows[2][7], '');
      assert.equal(fullRows[2][8], "'\u0007@SUM(A1:A5)");

      // 6. Filtered export (search + status + jobType) exports matching subset only
      const filteredRes = await fetch(
        `${baseUrl}/api/applications/export?status=Interview&jobType=Internship&search=Acme`,
        { headers: { Cookie: userA.cookie } }
      );
      assert.equal(filteredRes.status, 200);
      const filteredRows = parseRfc4180Csv(await filteredRes.text());
      assert.equal(filteredRows.length, 2); // header + Acme row only
      assert.equal(filteredRows[1][0], 'Acme, "Cloud" Systems');
    } finally {
      if (createdUserIds.length > 0) {
        await Application.deleteMany({ userId: { $in: createdUserIds } });
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
      await new Promise((resolve) => server.close(resolve));
      await disconnectDatabase();
    }
  }
);
