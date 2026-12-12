import assert from 'node:assert/strict';
import test from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import app, { errorHandler } from '../src/app.js';
import { createApplicationController } from '../src/controllers/applicationController.js';
import { createAuthenticateMiddleware } from '../src/middleware/authMiddleware.js';
import { createApiRateLimiter } from '../src/middleware/rateLimiters.js';
import { createApplicationRoutes } from '../src/routes/applicationRoutes.js';
import {
  APPLICATION_CSV_HEADERS,
  exportApplicationsCsv,
} from '../src/services/applicationService.js';
import { buildCsvDocument, formatCsvCell, neutralizeCsvFormula } from '../src/utils/csv.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { exportApplicationsQuerySchema } from '../src/validators/applicationValidators.js';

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

test('CSV utility escapes commas, quotes, newlines, empty values, and neutralizes formula injection with leading whitespace/control chars', () => {
  assert.equal(formatCsvCell(null), '');
  assert.equal(formatCsvCell(undefined), '');
  assert.equal(formatCsvCell(''), '');

  assert.equal(formatCsvCell('Acme, Inc.'), '"Acme, Inc."');
  assert.equal(formatCsvCell('Say "Hello"'), '"Say ""Hello"""');
  assert.equal(formatCsvCell('Line 1\nLine 2'), '"Line 1\nLine 2"');

  for (const dangerous of [
    '=1+1',
    '+SUM(A1:A2)',
    '-10+5',
    '@CMD("calc")',
    '  =HYPERLINK("https://evil.test")',
    '\t+cmd',
    '\r=1+1',
    '\n-evil',
    '\u0007@SUM(1,2)',
  ]) {
    const neutralized = neutralizeCsvFormula(dangerous);
    assert.equal(neutralized.startsWith("'"), true, `Expected ${JSON.stringify(dangerous)} neutralized`);
  }

  // Safe ISO dates and plain text are untouched
  assert.equal(neutralizeCsvFormula('2026-12-20T00:00:00.000Z'), '2026-12-20T00:00:00.000Z');
  assert.equal(formatCsvCell(new Date('2026-12-20T00:00:00.000Z')), '2026-12-20T00:00:00.000Z');

  const emptyCsv = buildCsvDocument(APPLICATION_CSV_HEADERS, []);
  const parsedEmpty = parseRfc4180Csv(emptyCsv);
  assert.equal(parsedEmpty.length, 1);
  assert.deepEqual(parsedEmpty[0], APPLICATION_CSV_HEADERS);
});

test('exportApplicationsQuerySchema reuses search/filter/sort validation and rejects userId or pagination keys', () => {
  const ok = exportApplicationsQuerySchema.safeParse({
    search: 'Frigga',
    status: 'Interview',
    jobType: 'Internship',
    sortBy: 'company',
    sortOrder: 'asc',
  });
  assert.equal(ok.success, true);

  assert.equal(
    exportApplicationsQuerySchema.safeParse({ userId: '65f000000000000000000099' }).success,
    false
  );
  assert.equal(exportApplicationsQuerySchema.safeParse({ page: '1' }).success, false);
  assert.equal(exportApplicationsQuerySchema.safeParse({ extra: 'bad' }).success, false);
});

test('exportApplicationsCsv enforces ownership scoping, exports all records without pagination truncation, and applies deterministic sorting', async () => {
  const userA = '65f000000000000000000001';
  const userB = '65f000000000000000000002';
  const store = [];
  for (let i = 1; i <= 15; i += 1) {
    store.push({
      _id: `65f1000000000000000000${String(i).padStart(2, '0')}`,
      userId: userA,
      company: i === 1 ? '=Evil, "Corp"' : `Company ${String(i).padStart(2, '0')}`,
      role: 'Intern',
      jobType: 'Internship',
      location: i === 2 ? 'Line1\nLine2' : '',
      jobUrl: '',
      status: 'Applied',
      applicationDate: new Date('2026-12-01T00:00:00Z'),
      deadline: null,
      notes: i === 3 ? '  +1+1' : '',
      createdAt: new Date(Date.UTC(2026, 11, i)),
      updatedAt: new Date(Date.UTC(2026, 11, i)),
    });
  }
  store.push({
    _id: '65f100000000000000000099',
    userId: userB,
    company: 'Secret User B Co',
    role: 'CEO',
    jobType: 'Full-time',
    status: 'Selected',
    applicationDate: new Date('2026-12-10T00:00:00Z'),
    deadline: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const ApplicationModel = {
    find(filter) {
      let rows = store.filter((item) => String(item.userId) === String(filter.userId));
      return {
        sort() {
          rows = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
          return {
            lean: async () => rows,
          };
        },
      };
    },
  };

  const csvText = await exportApplicationsCsv(userA, { sortBy: 'createdAt', sortOrder: 'asc' }, { ApplicationModel });
  const parsed = parseRfc4180Csv(csvText);
  assert.equal(parsed.length, 16); // 1 header + 15 User A records
  assert.deepEqual(parsed[0], APPLICATION_CSV_HEADERS);
  assert.equal(parsed[1][0], '\'=Evil, "Corp"');
  assert.equal(parsed[2][3], 'Line1\nLine2');
  assert.equal(parsed[3][8], "'  +1+1");
  assert.equal(csvText.includes('Secret User B Co'), false);
});

test('HTTP GET /api/applications/export enforces auth, query validation, headers, rate limiting, and non-collision with /:id', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'unit-test-export-secret-key-32-chars!!';

  const userA = {
    _id: '65f000000000000000000001',
    name: 'User A',
    email: 'a@example.com',
  };
  const ApplicationModel = {
    find() {
      return {
        sort() {
          return {
            lean: async () => [
              {
                _id: '65f100000000000000000001',
                userId: userA._id,
                company: 'Frigga Cloud',
                role: 'Intern',
                jobType: 'Internship',
                location: 'Remote',
                jobUrl: 'https://example.com',
                status: 'Interview',
                applicationDate: new Date('2026-12-01T00:00:00Z'),
                deadline: null,
                notes: 'Great',
                createdAt: new Date('2026-12-01T00:00:00Z'),
                updatedAt: new Date('2026-12-01T00:00:00Z'),
              },
            ],
          };
        },
      };
    },
  };

  const controller = createApplicationController({
    exportFn: (uid, q) => exportApplicationsCsv(uid, q, { ApplicationModel }),
  });

  const testApp = express();
  testApp.use(cookieParser());
  testApp.use(express.json());
  testApp.use(
    '/api/applications',
    createApplicationRoutes({
      rateLimiter: createApiRateLimiter({ limit: 3, windowMs: 60_000 }),
      dbGuard: (_req, _res, next) => next(),
      authGuard: createAuthenticateMiddleware({
        UserModel: { async findById(id) { return id === userA._id ? userA : null; } },
      }),
      controller,
    })
  );
  testApp.use(errorHandler);

  const { server, baseUrl } = await startTestServer(testApp);
  const tokenA = signAccessToken({ sub: userA._id, email: userA.email });

  try {
    assert.equal((await fetch(`${baseUrl}/api/applications/export`)).status, 401);

    const badQueryRes = await fetch(`${baseUrl}/api/applications/export?userId=${userA._id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badQueryRes.status, 400);

    const exportRes = await fetch(`${baseUrl}/api/applications/export`, {
      headers: { Cookie: `applytrack_token=${tokenA}` },
    });
    assert.equal(exportRes.status, 200);
    assert.match(exportRes.headers.get('content-type') || '', /^text\/csv;\s*charset=utf-8/i);
    assert.equal(
      exportRes.headers.get('content-disposition'),
      'attachment; filename="applytrack-applications.csv"'
    );
    const parsed = parseRfc4180Csv(await exportRes.text());
    assert.equal(parsed.length, 2);
    assert.equal(parsed[1][0], 'Frigga Cloud');

    assert.equal(
      (
        await fetch(`${baseUrl}/api/applications/export`, {
          headers: { Authorization: `Bearer ${tokenA}` },
        })
      ).status,
      429
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('Real app returns 503 for GET /api/applications/export when DB is disconnected', async () => {
  const { server, baseUrl } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/applications/export`);
    assert.equal(res.status, 503);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
