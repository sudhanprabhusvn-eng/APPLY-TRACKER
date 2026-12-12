import assert from 'node:assert/strict';
import test from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import app, { errorHandler } from '../src/app.js';
import { createApplicationController } from '../src/controllers/applicationController.js';
import { createAuthenticateMiddleware } from '../src/middleware/authMiddleware.js';
import { createApiRateLimiter } from '../src/middleware/rateLimiters.js';
import Application, { APPLICATION_STATUSES, JOB_TYPES } from '../src/models/Application.js';
import { createApplicationRoutes } from '../src/routes/applicationRoutes.js';
import {
  createApplication,
  deleteApplication,
  getApplicationById,
  listApplications,
  updateApplication,
} from '../src/services/applicationService.js';
import { signAccessToken } from '../src/utils/jwt.js';
import {
  createApplicationSchema,
  listApplicationsQuerySchema,
  updateApplicationSchema,
} from '../src/validators/applicationValidators.js';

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

function compareSortValues(aVal, bVal) {
  if (aVal == null && bVal == null) return 0;
  if (aVal == null) return -1;
  if (bVal == null) return 1;
  if (aVal instanceof Date || bVal instanceof Date) {
    return new Date(aVal).getTime() - new Date(bVal).getTime();
  }
  if (typeof aVal === 'number' && typeof bVal === 'number') {
    return aVal - bVal;
  }
  return String(aVal).localeCompare(String(bVal));
}

function createInMemoryApplicationModel(store) {
  return {
    async create(doc) {
      const id = `65f1000000000000000000${String(store.length + 1).padStart(2, '0')}`;
      const record = {
        _id: id,
        ...doc,
        createdAt: doc.createdAt ?? new Date(Date.UTC(2026, 0, 10, 0, 0, store.length + 1)),
        updatedAt: doc.updatedAt ?? new Date(Date.UTC(2026, 0, 10, 0, 0, store.length + 1)),
      };
      store.push(record);
      return record;
    },
    find(filter) {
      let rows = store.filter((item) => {
        if (String(item.userId) !== String(filter.userId)) return false;
        if (filter.status && item.status !== filter.status) return false;
        if (filter.jobType && item.jobType !== filter.jobType) return false;
        if (filter.$or) {
          const matchesSearch = filter.$or.some((cond) => {
            if (cond.company) return cond.company.test(item.company);
            if (cond.role) return cond.role.test(item.role);
            return false;
          });
          if (!matchesSearch) return false;
        }
        return true;
      });

      const chain = {
        sort(sortSpec) {
          const entries = Object.entries(sortSpec);
          rows = [...rows].sort((a, b) => {
            for (const [field, dir] of entries) {
              const cmp = compareSortValues(a[field], b[field]);
              if (cmp !== 0) {
                return dir === 1 ? cmp : -cmp;
              }
            }
            return 0;
          });
          return chain;
        },
        skip(offset) {
          rows = rows.slice(offset);
          return chain;
        },
        limit(count) {
          return Promise.resolve(rows.slice(0, count));
        },
      };
      return chain;
    },
    async countDocuments(filter) {
      return store.filter((item) => {
        if (String(item.userId) !== String(filter.userId)) return false;
        if (filter.status && item.status !== filter.status) return false;
        if (filter.jobType && item.jobType !== filter.jobType) return false;
        if (filter.$or) {
          return filter.$or.some((cond) => {
            if (cond.company) return cond.company.test(item.company);
            if (cond.role) return cond.role.test(item.role);
            return false;
          });
        }
        return true;
      }).length;
    },
    async findOne({ _id, userId }) {
      return (
        store.find(
          (item) =>
            String(item._id) === String(_id) &&
            String(item.userId) === String(userId)
        ) ?? null
      );
    },
    async findOneAndUpdate({ _id, userId }, { $set }) {
      const idx = store.findIndex(
        (item) =>
          String(item._id) === String(_id) &&
          String(item.userId) === String(userId)
      );
      if (idx === -1) return null;
      store[idx] = { ...store[idx], ...$set, updatedAt: new Date() };
      return store[idx];
    },
    async findOneAndDelete({ _id, userId }) {
      const idx = store.findIndex(
        (item) =>
          String(item._id) === String(_id) &&
          String(item.userId) === String(userId)
      );
      if (idx === -1) return null;
      const [removed] = store.splice(idx, 1);
      return removed;
    },
  };
}

test('Zod application schemas validate strictly, reject epoch-coerced garbage dates, and reject mass assignment', () => {
  const valid = createApplicationSchema.safeParse({
    company: '  Frigga Cloud  ',
    role: '  Software Developer Intern  ',
    jobType: 'Internship',
    jobUrl: 'https://example.com/jobs/123',
    deadline: '2026-12-31',
    notes: 'Prepared portfolio',
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.company, 'Frigga Cloud');
  assert.equal(valid.data.status, 'Applied');
  assert.ok(valid.data.deadline instanceof Date);

  // Date coercion regression checks: null, numbers, booleans, "0", and invalid calendar dates must fail
  for (const badDate of [null, 0, 12345, true, false, '0', '2026-02-30', '2025-02-29', 'not-a-date']) {
    const res = createApplicationSchema.safeParse({
      company: 'Acme',
      role: 'Engineer',
      jobType: 'Full-time',
      applicationDate: badDate,
    });
    assert.equal(res.success, false, `Expected applicationDate=${String(badDate)} to fail`);
  }

  const offsetApp = createApplicationSchema.safeParse({
    company: 'Acme',
    role: 'Engineer',
    jobType: 'Full-time',
    applicationDate: '2026-12-20T10:30:00+05:30',
  });
  assert.equal(offsetApp.success, true);
  assert.equal(offsetApp.data.applicationDate.toISOString(), '2026-12-20T05:00:00.000Z');

  const negOffsetApp = createApplicationSchema.safeParse({
    company: 'Acme',
    role: 'Engineer',
    jobType: 'Full-time',
    applicationDate: '2026-12-20T22:30:00-05:00',
  });
  assert.equal(negOffsetApp.success, true);
  assert.equal(negOffsetApp.data.applicationDate.toISOString(), '2026-12-21T03:30:00.000Z');

  // L2 / R2: Years 0000-0099 and century leap rules must parse accurately
  for (const [dateStr, expectedYear] of [
    ['0000-01-01', 0],
    ['0001-01-01', 1],
    ['0004-02-29', 4],
    ['0050-02-28', 50],
    ['0099-12-31', 99],
    ['0100-01-01', 100],
    ['2000-02-29', 2000],
  ]) {
    const parsed = createApplicationSchema.safeParse({
      company: 'Acme',
      role: 'Engineer',
      jobType: 'Full-time',
      applicationDate: dateStr,
    });
    assert.equal(parsed.success, true, `Expected ${dateStr} to succeed`);
    assert.equal(parsed.data.applicationDate.getUTCFullYear(), expectedYear);
  }
  for (const badCenturyDate of ['0050-02-29', '1900-02-29']) {
    assert.equal(
      createApplicationSchema.safeParse({
        company: 'Acme',
        role: 'Engineer',
        jobType: 'Full-time',
        applicationDate: badCenturyDate,
      }).success,
      false,
      `Expected ${badCenturyDate} to fail`
    );
  }

  // L3: Invalid deadline preserves specific "Invalid date format" message
  for (const badDeadline of [0, 12345, true, false, '0', '2026-02-30', 'not-a-date']) {
    const res = createApplicationSchema.safeParse({
      company: 'Acme',
      role: 'Engineer',
      jobType: 'Full-time',
      deadline: badDeadline,
    });
    assert.equal(res.success, false, `Expected deadline=${String(badDeadline)} to fail`);
    assert.equal(res.error.issues[0].message, 'Invalid date format');
  }

  // Empty string on create applicationDate omits field; empty/null on deadline clears to null
  const emptyCreateDate = createApplicationSchema.safeParse({
    company: 'Acme',
    role: 'Engineer',
    jobType: 'Full-time',
    applicationDate: '',
    deadline: '',
  });
  assert.equal(emptyCreateDate.success, true);
  assert.equal(emptyCreateDate.data.applicationDate, undefined);
  assert.equal(emptyCreateDate.data.deadline, null);

  // Update must reject null/empty/number/boolean applicationDate, while allowing null/"" to clear deadline
  for (const badUpdateDate of [null, '', 0, true, false, 'not-a-date']) {
    assert.equal(
      updateApplicationSchema.safeParse({ applicationDate: badUpdateDate }).success,
      false
    );
  }
  const validUpdateIso = updateApplicationSchema.safeParse({
    applicationDate: '2026-12-25',
  });
  assert.equal(validUpdateIso.success, true);
  assert.ok(validUpdateIso.data.applicationDate instanceof Date);

  const validUpdate00xx = updateApplicationSchema.safeParse({
    applicationDate: '0042-07-04',
    deadline: '0099-12-31',
  });
  assert.equal(validUpdate00xx.success, true);
  assert.equal(validUpdate00xx.data.applicationDate.getUTCFullYear(), 42);
  assert.equal(validUpdate00xx.data.deadline.getUTCFullYear(), 99);

  const clearDeadline = updateApplicationSchema.safeParse({ deadline: null });
  assert.equal(clearDeadline.success, true);
  assert.equal(clearDeadline.data.deadline, null);

  const clearDeadlineEmpty = updateApplicationSchema.safeParse({ deadline: '' });
  assert.equal(clearDeadlineEmpty.success, true);
  assert.equal(clearDeadlineEmpty.data.deadline, null);

  // Mass assignment & URL checks
  assert.equal(
    createApplicationSchema.safeParse({
      company: 'Acme',
      role: 'Engineer',
      jobType: 'Full-time',
      userId: '65f000000000000000000099',
    }).success,
    false
  );
  assert.equal(
    createApplicationSchema.safeParse({
      company: 'Acme',
      role: 'Engineer',
      jobType: 'Full-time',
      jobUrl: 'javascript:alert(1)',
    }).success,
    false
  );
  assert.equal(updateApplicationSchema.safeParse({}).success, false);
  assert.equal(
    updateApplicationSchema.safeParse({
      status: 'Interview',
      userId: '65f000000000000000000099',
    }).success,
    false
  );

  // Query schema checks
  const queryParsed = listApplicationsQuerySchema.safeParse({
    search: 'Frigga',
    status: '',
    page: '2',
    limit: '5',
    sortBy: 'company',
    sortOrder: 'asc',
  });
  assert.equal(queryParsed.success, true);
  assert.equal(queryParsed.data.status, undefined);
  assert.equal(queryParsed.data.page, 2);
  assert.equal(queryParsed.data.limit, 5);
  assert.equal(listApplicationsQuerySchema.safeParse({ sortBy: 'userId' }).success, false);
  assert.equal(listApplicationsQuerySchema.safeParse({ page: '1001' }).success, false);
});

test('Application Mongoose schema enforces defaults, enums, required fields, and length bounds', async () => {
  assert.deepEqual(APPLICATION_STATUSES, [
    'Applied',
    'Shortlisted',
    'Interview',
    'Selected',
    'Rejected',
  ]);
  assert.deepEqual(JOB_TYPES, ['Internship', 'Full-time', 'Part-time', 'Contract']);

  const withDefaults = new Application({
    userId: '65f000000000000000000001',
    company: 'Frigga Cloud',
    role: 'MERN Intern',
    jobType: 'Internship',
  });
  await withDefaults.validate();
  assert.equal(withDefaults.status, 'Applied');
  assert.ok(withDefaults.applicationDate instanceof Date);
  assert.equal(withDefaults.deadline, null);

  await assert.rejects(() =>
    new Application({
      userId: '65f000000000000000000001',
      company: 'Frigga Cloud',
      role: 'MERN Intern',
      jobType: 'Freelance',
    }).validate()
  );

  await assert.rejects(() =>
    new Application({
      userId: '65f000000000000000000001',
      company: 'Frigga Cloud',
      role: 'MERN Intern',
      jobType: 'Internship',
      status: 'PendingOffer',
    }).validate()
  );

  await assert.rejects(() =>
    new Application({
      userId: '65f000000000000000000001',
      company: 'A'.repeat(121),
      role: 'MERN Intern',
      jobType: 'Internship',
    }).validate()
  );

  await assert.rejects(() =>
    new Application({
      userId: '65f000000000000000000001',
      role: 'MERN Intern',
      jobType: 'Internship',
    }).validate()
  );
});

test('applicationService enforces ownership scoping, date/status sorting, regex escaping, empty pages, and service-level bounds', async () => {
  const store = [];
  const mockModel = createInMemoryApplicationModel(store);
  const userA = '65f000000000000000000001';
  const userB = '65f000000000000000000002';

  // Even if called directly with a poisoned payload, userId is forced to userA
  const a1 = await createApplication(
    userA,
    {
      company: 'Alpha C++ Corp',
      role: 'Backend Engineer',
      jobType: 'Full-time',
      status: 'Applied',
      applicationDate: new Date('2026-03-01T00:00:00Z'),
      deadline: new Date('2026-04-15T00:00:00Z'),
      createdAt: new Date('2026-03-01T00:00:00Z'),
      userId: userB,
    },
    { ApplicationModel: mockModel }
  );
  assert.equal(a1.application.userId, userA);

  await createApplication(
    userA,
    {
      company: 'Beta Labs',
      role: 'Frontend (React) Intern',
      jobType: 'Internship',
      status: 'Interview',
      applicationDate: new Date('2026-01-15T00:00:00Z'),
      deadline: null,
      createdAt: new Date('2026-03-03T00:00:00Z'),
    },
    { ApplicationModel: mockModel }
  );
  await createApplication(
    userA,
    {
      company: 'Gamma Inc',
      role: 'Node Backend Dev',
      jobType: 'Contract',
      status: 'Selected',
      applicationDate: new Date('2026-02-10T00:00:00Z'),
      deadline: new Date('2026-03-20T00:00:00Z'),
      createdAt: new Date('2026-03-02T00:00:00Z'),
    },
    { ApplicationModel: mockModel }
  );
  await createApplication(
    userB,
    { company: 'Alpha C++ Corp', role: 'Secret Role', jobType: 'Full-time', status: 'Applied' },
    { ApplicationModel: mockModel }
  );

  // Default sort (createdAt desc; Gamma created 3rd, Beta 2nd, Alpha 1st — createdAt in payload is stripped)
  const defaultSorted = await listApplications(userA, {}, { ApplicationModel: mockModel });
  assert.deepEqual(
    defaultSorted.applications.map((a) => a.company),
    ['Gamma Inc', 'Beta Labs', 'Alpha C++ Corp']
  );

  // Date sort (applicationDate asc & desc)
  const dateAsc = await listApplications(
    userA,
    { sortBy: 'applicationDate', sortOrder: 'asc' },
    { ApplicationModel: mockModel }
  );
  assert.deepEqual(
    dateAsc.applications.map((a) => a.company),
    ['Beta Labs', 'Gamma Inc', 'Alpha C++ Corp']
  );

  const deadlineAsc = await listApplications(
    userA,
    { sortBy: 'deadline', sortOrder: 'asc' },
    { ApplicationModel: mockModel }
  );
  assert.deepEqual(
    deadlineAsc.applications.map((a) => a.company),
    ['Beta Labs', 'Gamma Inc', 'Alpha C++ Corp']
  );

  // Regex metacharacters in search ("C++", "(") match literally without crashing
  const plusSearch = await listApplications(
    userA,
    { search: 'C++' },
    { ApplicationModel: mockModel }
  );
  assert.equal(plusSearch.applications.length, 1);
  assert.equal(plusSearch.applications[0].company, 'Alpha C++ Corp');

  const parenSearch = await listApplications(
    userA,
    { search: '(React)' },
    { ApplicationModel: mockModel }
  );
  assert.equal(parenSearch.applications.length, 1);

  // No-match empty result shape & page beyond range
  const emptyRes = await listApplications(
    userA,
    { search: 'NoSuchCompanyXYZ' },
    { ApplicationModel: mockModel }
  );
  assert.deepEqual(emptyRes, {
    applications: [],
    pagination: {
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 0,
      hasNextPage: false,
      hasPrevPage: false,
    },
  });

  const outOfRange = await listApplications(
    userA,
    { page: 5, limit: 2 },
    { ApplicationModel: mockModel }
  );
  assert.equal(outOfRange.applications.length, 0);
  assert.equal(outOfRange.pagination.total, 3);
  assert.equal(outOfRange.pagination.totalPages, 2);

  // User B cannot get, update, or delete User A's application
  await assert.rejects(
    () => getApplicationById(userB, a1.application.id, { ApplicationModel: mockModel }),
    (err) => err.statusCode === 404
  );
  await assert.rejects(
    () =>
      updateApplication(userB, a1.application.id, { status: 'Rejected' }, { ApplicationModel: mockModel }),
    (err) => err.statusCode === 404
  );
  const mockInterviewModel = {
    async deleteMany() {
      return { deletedCount: 0 };
    },
  };

  await assert.rejects(
    () =>
      deleteApplication(userB, a1.application.id, {
        ApplicationModel: mockModel,
        InterviewModel: mockInterviewModel,
      }),
    (err) => err.statusCode === 404
  );

  // User A updates and deletes own application (preserving untouched fields)
  const updated = await updateApplication(
    userA,
    a1.application.id,
    { status: 'Shortlisted', notes: 'Passed screening' },
    { ApplicationModel: mockModel }
  );
  assert.equal(updated.application.status, 'Shortlisted');
  assert.equal(updated.application.company, 'Alpha C++ Corp');

  const deleted = await deleteApplication(userA, a1.application.id, {
    ApplicationModel: mockModel,
    InterviewModel: mockInterviewModel,
  });
  assert.equal(deleted.deletedId, a1.application.id);
});

test('applicationService breaks equal sort keys deterministically by _id descending', async () => {
  const store = [];
  const mockModel = createInMemoryApplicationModel(store);
  const userId = '65f000000000000000000001';
  const sameDate = new Date('2026-05-01T00:00:00Z');

  await createApplication(
    userId,
    { company: 'First Co', role: 'Dev', jobType: 'Full-time', applicationDate: sameDate },
    { ApplicationModel: mockModel }
  );
  await createApplication(
    userId,
    { company: 'Second Co', role: 'Dev', jobType: 'Full-time', applicationDate: sameDate },
    { ApplicationModel: mockModel }
  );

  const res = await listApplications(
    userId,
    { sortBy: 'applicationDate', sortOrder: 'asc' },
    { ApplicationModel: mockModel }
  );
  assert.deepEqual(
    res.applications.map((a) => a.company),
    ['Second Co', 'First Co']
  );
});

test('HTTP application routes enforce auth, Bearer/cookie, CSRF 403, PUT removal, strict query/body validation, owner CRUD, rate limit, and IDOR', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-for-application-unit-suite-32chars';

  const userA = {
    _id: '65f000000000000000000001',
    name: 'User A',
    email: 'usera@example.com',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const userB = {
    _id: '65f000000000000000000002',
    name: 'User B',
    email: 'userb@example.com',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockUserModel = {
    async findById(id) {
      if (String(id) === userA._id) return userA;
      if (String(id) === userB._id) return userB;
      return null;
    },
  };

  const appStore = [];
  const mockAppModel = createInMemoryApplicationModel(appStore);
  const mockInterviewModel = {
    async deleteMany() {
      return { deletedCount: 0 };
    },
  };
  const controller = createApplicationController({
    createFn: (uid, body) => createApplication(uid, body, { ApplicationModel: mockAppModel }),
    listFn: (uid, query) => listApplications(uid, query, { ApplicationModel: mockAppModel }),
    getByIdFn: (uid, id) => getApplicationById(uid, id, { ApplicationModel: mockAppModel }),
    updateFn: (uid, id, body) => updateApplication(uid, id, body, { ApplicationModel: mockAppModel }),
    deleteFn: (uid, id) =>
      deleteApplication(uid, id, {
        ApplicationModel: mockAppModel,
        InterviewModel: mockInterviewModel,
      }),
  });

  const testApp = express();
  testApp.use(cookieParser());
  testApp.use(express.json({ limit: '16kb' }));
  testApp.use(
    '/api/applications',
    createApplicationRoutes({
      rateLimiter: createApiRateLimiter({ limit: 50, windowMs: 60_000 }),
      dbGuard: (_req, _res, next) => next(),
      authGuard: createAuthenticateMiddleware({ UserModel: mockUserModel }),
      controller,
    })
  );
  testApp.use((_req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
  testApp.use(errorHandler);

  const { server, baseUrl } = await startTestServer(testApp);
  const tokenA = signAccessToken({ sub: userA._id, email: userA.email });
  const tokenB = signAccessToken({ sub: userB._id, email: userB.email });

  try {
    // 1. Unauthenticated -> 401
    const unauthRes = await fetch(`${baseUrl}/api/applications`);
    assert.equal(unauthRes.status, 401);

    // 2. Bearer header works
    const bearerList = await fetch(`${baseUrl}/api/applications`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(bearerList.status, 200);

    // 3. Invalid query params over HTTP -> 400
    for (const badQuery of [
      'page=0',
      'page=abc',
      'page=1.5',
      'limit=0',
      'limit=101',
      'sortOrder=sideways',
      'status=Pending',
      'unknownParam=1',
    ]) {
      const res = await fetch(`${baseUrl}/api/applications?${badQuery}`, {
        headers: { Cookie: `applytrack_token=${tokenA}` },
      });
      assert.equal(res.status, 400, `Expected 400 for query ?${badQuery}`);
    }

    // 4. Invalid bodies over HTTP -> 400 (including specific deadline message)
    const badDeadlineHttpRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        company: 'Acme',
        role: 'Dev',
        jobType: 'Full-time',
        deadline: 'not-a-date',
      }),
    });
    assert.equal(badDeadlineHttpRes.status, 400);
    const badDeadlineJson = await badDeadlineHttpRes.json();
    assert.deepEqual(badDeadlineJson.errors, [
      { field: 'deadline', message: 'Invalid date format' },
    ]);

    for (const badBody of [
      { company: '   ', role: 'Dev', jobType: 'Full-time' },
      { role: 'Dev', jobType: 'Full-time' },
      { company: 'Acme', role: 'Dev', jobType: 'Freelance' },
      { company: 'Acme', role: 'Dev', jobType: 'Full-time', status: 'Pending' },
      { company: 'Acme', role: 'Dev', jobType: 'Full-time', jobUrl: 'ftp://example.com' },
      { company: 'Acme', role: 'Dev', jobType: 'Full-time', applicationDate: null },
      { company: 'Acme', role: 'Dev', jobType: 'Full-time', userId: userB._id },
    ]) {
      const res = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `applytrack_token=${tokenA}`,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify(badBody),
      });
      assert.equal(res.status, 400);
    }

    // 5. CSRF cross-origin & Origin: null blocked -> 403
    const csrfRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'https://evil.example.com',
      },
      body: JSON.stringify({
        company: 'Frigga Cloud',
        role: 'Intern',
        jobType: 'Internship',
      }),
    });
    assert.equal(csrfRes.status, 403);

    // 6. Owner create -> 201
    const createRes = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        company: 'Frigga Cloud',
        role: 'Software Developer Intern',
        jobType: 'Internship',
        location: 'Remote',
      }),
    });
    assert.equal(createRes.status, 201);
    const appId = (await createRes.json()).data.application.id;

    // 7. PUT is not exposed (returns 404)
    const putRes = await fetch(`${baseUrl}/api/applications/${appId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({ status: 'Selected' }),
    });
    assert.equal(putRes.status, 404);

    // 8. Empty PATCH body -> 400
    const emptyPatchRes = await fetch(`${baseUrl}/api/applications/${appId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({}),
    });
    assert.equal(emptyPatchRes.status, 400);

    // 9. Owner get & PATCH (preserving untouched fields) -> 200
    const ownerGet = await fetch(`${baseUrl}/api/applications/${appId}`, {
      headers: { Cookie: `applytrack_token=${tokenA}` },
    });
    assert.equal(ownerGet.status, 200);

    const ownerPatch = await fetch(`${baseUrl}/api/applications/${appId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({ status: 'Interview' }),
    });
    assert.equal(ownerPatch.status, 200);
    const patchedJson = await ownerPatch.json();
    assert.equal(patchedJson.data.application.status, 'Interview');
    assert.equal(patchedJson.data.application.company, 'Frigga Cloud');
    assert.equal(patchedJson.data.application.location, 'Remote');

    // 10. Invalid ObjectId & User B IDOR -> 400 / 404
    assert.equal(
      (
        await fetch(`${baseUrl}/api/applications/not-valid-id`, {
          headers: { Cookie: `applytrack_token=${tokenA}` },
        })
      ).status,
      400
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/applications/${appId}`, {
          headers: { Cookie: `applytrack_token=${tokenB}` },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/applications/${appId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `applytrack_token=${tokenB}`,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ status: 'Rejected' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/applications/${appId}`, {
          method: 'DELETE',
          headers: {
            Cookie: `applytrack_token=${tokenB}`,
            Origin: 'http://localhost:5173',
          },
        })
      ).status,
      404
    );

    // 11. Well-formed nonexistent ObjectId -> 404 on PATCH & DELETE
    const missingId = '65f000000000000000009999';
    assert.equal(
      (
        await fetch(`${baseUrl}/api/applications/${missingId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `applytrack_token=${tokenA}`,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ status: 'Applied' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/applications/${missingId}`, {
          method: 'DELETE',
          headers: {
            Cookie: `applytrack_token=${tokenA}`,
            Origin: 'http://localhost:5173',
          },
        })
      ).status,
      404
    );

    // 12. Owner delete + duplicate delete -> 200 then 404
    const ownerDelete = await fetch(`${baseUrl}/api/applications/${appId}`, {
      method: 'DELETE',
      headers: {
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
    });
    assert.equal(ownerDelete.status, 200);

    const dupDelete = await fetch(`${baseUrl}/api/applications/${appId}`, {
      method: 'DELETE',
      headers: {
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
    });
    assert.equal(dupDelete.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('Real app returns 503 for /api/applications when DB is disconnected and maps Mongoose ValidationError to 400', async () => {
  const { server, baseUrl } = await startTestServer(app);
  try {
    const noDbRes = await fetch(`${baseUrl}/api/applications`);
    assert.equal(noDbRes.status, 503);
    assert.deepEqual(await noDbRes.json(), {
      success: false,
      message: 'Database connection unavailable',
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // Verify central error handler maps Mongoose ValidationError -> 400
  const errApp = express();
  errApp.get('/validation-err', async (_req, _res, next) => {
    const doc = new Application({ userId: '65f000000000000000000001' });
    try {
      await doc.validate();
      next(new Error('Expected validation error'));
    } catch (err) {
      next(err);
    }
  });
  errApp.use(errorHandler);

  const { server: errSrv, baseUrl: errUrl } = await startTestServer(errApp);
  try {
    const res = await fetch(`${errUrl}/validation-err`);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.success, false);
    assert.equal(json.message, 'Validation failed');
    assert.ok(Array.isArray(json.errors) && json.errors.length > 0);
  } finally {
    await new Promise((resolve) => errSrv.close(resolve));
  }
});

test('Application rate limiter enforces 429 when limit is exceeded', async () => {
  const limitedApp = express();
  limitedApp.use(
    '/api/applications',
    createApplicationRoutes({
      rateLimiter: createApiRateLimiter({ limit: 2, windowMs: 60_000 }),
      dbGuard: (_req, _res, next) => next(),
      authGuard: (req, _res, next) => {
        req.user = { id: '65f000000000000000000001' };
        next();
      },
      controller: {
        create: (_req, res) => res.status(201).json({ success: true }),
        list: (_req, res) => res.status(200).json({ success: true }),
        getById: (_req, res) => res.status(200).json({ success: true }),
        update: (_req, res) => res.status(200).json({ success: true }),
        remove: (_req, res) => res.status(200).json({ success: true }),
      },
    })
  );

  const { server, baseUrl } = await startTestServer(limitedApp);
  try {
    assert.equal((await fetch(`${baseUrl}/api/applications`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/applications`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/api/applications`)).status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
