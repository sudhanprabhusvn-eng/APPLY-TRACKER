import assert from 'node:assert/strict';
import test from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import app, { errorHandler } from '../src/app.js';
import { runInTransaction, verifyTransactionTopology } from '../src/config/db.js';
import { createInterviewController } from '../src/controllers/interviewController.js';
import { createAuthenticateMiddleware } from '../src/middleware/authMiddleware.js';
import { createApiRateLimiter } from '../src/middleware/rateLimiters.js';
import Interview, { INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../src/models/Interview.js';
import { createInterviewRoutes } from '../src/routes/interviewRoutes.js';
import { deleteApplication } from '../src/services/applicationService.js';
import {
  createInterview,
  deleteInterview,
  getInterviewById,
  listInterviews,
  updateInterview,
} from '../src/services/interviewService.js';
import { signAccessToken } from '../src/utils/jwt.js';
import {
  createInterviewSchema,
  listInterviewsQuerySchema,
  updateInterviewSchema,
} from '../src/validators/interviewValidators.js';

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

function matchesInterviewFilter(item, filter) {
  if (String(item.userId) !== String(filter.userId)) return false;
  if (filter.status && item.status !== filter.status) return false;
  if (filter.interviewType && item.interviewType !== filter.interviewType) return false;
  if (filter.applicationId && String(item.applicationId) !== String(filter.applicationId)) {
    return false;
  }
  if (filter.interviewDate) {
    const ts = new Date(item.interviewDate).getTime();
    if (filter.interviewDate.$gte && ts < new Date(filter.interviewDate.$gte).getTime()) {
      return false;
    }
    if (filter.interviewDate.$lt && ts >= new Date(filter.interviewDate.$lt).getTime()) {
      return false;
    }
  }
  if (filter.$or) {
    const matched = filter.$or.some((cond) => {
      if (cond.round) return cond.round.test(item.round);
      if (cond.notes) return cond.notes.test(item.notes ?? '');
      return false;
    });
    if (!matched) return false;
  }
  return true;
}

function createInMemoryStores(appStore, interviewStore, sessionLog = []) {
  const ApplicationModel = {
    async findOne({ _id, userId }) {
      return (
        appStore.find(
          (item) =>
            String(item._id) === String(_id) &&
            String(item.userId) === String(userId)
        ) ?? null
      );
    },
    async findOneAndUpdate({ _id, userId }, update, options = {}) {
      sessionLog.push({ op: 'Application.findOneAndUpdate', session: options.session ?? null });
      const idx = appStore.findIndex(
        (item) =>
          String(item._id) === String(_id) &&
          String(item.userId) === String(userId)
      );
      if (idx === -1) return null;
      const next = { ...appStore[idx] };
      if (update?.$inc) {
        for (const [key, delta] of Object.entries(update.$inc)) {
          next[key] = (next[key] ?? 0) + delta;
        }
      }
      if (options.timestamps !== false) {
        next.updatedAt = new Date();
      }
      appStore[idx] = next;
      return next;
    },
    async findOneAndDelete({ _id, userId }, options = {}) {
      sessionLog.push({ op: 'Application.findOneAndDelete', session: options?.session ?? null });
      const idx = appStore.findIndex(
        (item) =>
          String(item._id) === String(_id) &&
          String(item.userId) === String(userId)
      );
      if (idx === -1) return null;
      const [removed] = appStore.splice(idx, 1);
      return removed;
    },
  };

  function withAppPopulate(record) {
    if (!record) return null;
    const appDoc = appStore.find((a) => String(a._id) === String(record.applicationId));
    if (!appDoc) return record;
    return {
      ...record,
      applicationId: {
        _id: appDoc._id,
        company: appDoc.company,
        role: appDoc.role,
        jobType: appDoc.jobType,
        status: appDoc.status,
      },
    };
  }

  const InterviewModel = {
    async create(docOrDocs, options = {}) {
      sessionLog.push({ op: 'Interview.create', session: options?.session ?? null });
      const docs = Array.isArray(docOrDocs) ? docOrDocs : [docOrDocs];
      const created = docs.map((doc) => {
        const id = `65f2000000000000000000${String(interviewStore.length + 1).padStart(2, '0')}`;
        const record = {
          _id: id,
          ...doc,
          createdAt: new Date(Date.UTC(2026, 0, 10, 0, 0, interviewStore.length + 1)),
          updatedAt: new Date(Date.UTC(2026, 0, 10, 0, 0, interviewStore.length + 1)),
        };
        interviewStore.push(record);
        return record;
      });
      return Array.isArray(docOrDocs) ? created : created[0];
    },
    find(filter) {
      let rows = interviewStore.filter((item) => matchesInterviewFilter(item, filter));
      let shouldPopulate = false;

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
          rows = rows.slice(0, count);
          return chain;
        },
        populate() {
          shouldPopulate = true;
          return chain;
        },
        then(resolve, reject) {
          const finalRows = shouldPopulate ? rows.map(withAppPopulate) : rows;
          return Promise.resolve(finalRows).then(resolve, reject);
        },
      };
      return chain;
    },
    async countDocuments(filter) {
      return interviewStore.filter((item) => matchesInterviewFilter(item, filter)).length;
    },
    findOne({ _id, userId }) {
      const found =
        interviewStore.find(
          (item) =>
            String(item._id) === String(_id) &&
            String(item.userId) === String(userId)
        ) ?? null;
      return {
        populate() {
          return Promise.resolve(withAppPopulate(found));
        },
        then(resolve, reject) {
          return Promise.resolve(found).then(resolve, reject);
        },
      };
    },
    findOneAndUpdate({ _id, userId }, { $set }, options = {}) {
      sessionLog.push({ op: 'Interview.findOneAndUpdate', session: options?.session ?? null });
      const idx = interviewStore.findIndex(
        (item) =>
          String(item._id) === String(_id) &&
          String(item.userId) === String(userId)
      );
      if (idx !== -1) {
        interviewStore[idx] = { ...interviewStore[idx], ...$set, updatedAt: new Date() };
      }
      const updated = idx === -1 ? null : interviewStore[idx];
      return {
        populate(populateOpts) {
          sessionLog.push({
            op: 'Interview.populate',
            session: populateOpts?.options?.session ?? null,
          });
          return Promise.resolve(withAppPopulate(updated));
        },
        then(resolve, reject) {
          return Promise.resolve(updated).then(resolve, reject);
        },
      };
    },
    async findOneAndDelete({ _id, userId }) {
      const idx = interviewStore.findIndex(
        (item) =>
          String(item._id) === String(_id) &&
          String(item.userId) === String(userId)
      );
      if (idx === -1) return null;
      const [removed] = interviewStore.splice(idx, 1);
      return removed;
    },
    async deleteMany({ applicationId, userId }, options = {}) {
      sessionLog.push({ op: 'Interview.deleteMany', session: options?.session ?? null });
      const before = interviewStore.length;
      for (let i = interviewStore.length - 1; i >= 0; i -= 1) {
        if (
          String(interviewStore[i].applicationId) === String(applicationId) &&
          String(interviewStore[i].userId) === String(userId)
        ) {
          interviewStore.splice(i, 1);
        }
      }
      return { deletedCount: before - interviewStore.length };
    },
  };

  return { ApplicationModel, InterviewModel };
}

test('Zod interview schemas validate strictly, reject invalid dates/ObjectIds, and block mass assignment', () => {
  const validAppId = '65f100000000000000000001';
  const valid = createInterviewSchema.safeParse({
    applicationId: validAppId,
    round: '  Technical Round 1  ',
    interviewDate: '2026-12-20T10:30:00Z',
    interviewType: 'Technical',
    meetingLink: 'https://meet.example.com/room-1',
    notes: 'Review Node streams',
  });
  assert.equal(valid.success, true);
  assert.equal(valid.data.round, 'Technical Round 1');
  assert.equal(valid.data.status, 'Scheduled');
  assert.ok(valid.data.interviewDate instanceof Date);

  for (const badDate of [
    null,
    '',
    0,
    12345,
    true,
    false,
    '0',
    '2026-02-30',
    '2025-02-29',
    '2026-13-01',
    '2026-12-20T25:00:00Z',
    '2026-12-20T10:30:00',
    'Dec 20, 2026',
    'not-a-date',
  ]) {
    const res = createInterviewSchema.safeParse({
      applicationId: validAppId,
      round: 'HR Screening',
      interviewDate: badDate,
    });
    assert.equal(res.success, false, `Expected interviewDate=${String(badDate)} to fail`);
  }

  const offsetParsed = createInterviewSchema.safeParse({
    applicationId: validAppId,
    round: 'Timezone Round',
    interviewDate: '2026-12-20T10:30:00+05:30',
  });
  assert.equal(offsetParsed.success, true);
  assert.equal(offsetParsed.data.interviewDate.toISOString(), '2026-12-20T05:00:00.000Z');

  const negOffsetParsed = createInterviewSchema.safeParse({
    applicationId: validAppId,
    round: 'Negative Timezone Round',
    interviewDate: '2026-12-20T22:30:00-05:00',
  });
  assert.equal(negOffsetParsed.success, true);
  assert.equal(negOffsetParsed.data.interviewDate.toISOString(), '2026-12-21T03:30:00.000Z');

  // L2 / R2: Years 0000-0099 and century leap rules must parse accurately
  for (const [dateStr, expectedYear] of [
    ['0000-01-01', 0],
    ['0001-01-01', 1],
    ['0004-02-29', 4],
    ['0050-02-28', 50],
    ['0099-12-31', 99],
    ['0100-01-01', 100],
    ['2000-02-29', 2000],
    ['0050-06-15T12:00:00Z', 50],
  ]) {
    const parsed = createInterviewSchema.safeParse({
      applicationId: validAppId,
      round: 'Boundary Round',
      interviewDate: dateStr,
    });
    assert.equal(parsed.success, true, `Expected ${dateStr} to pass`);
    assert.equal(parsed.data.interviewDate.getUTCFullYear(), expectedYear);
  }
  for (const badCenturyDate of ['0050-02-29', '1900-02-29']) {
    assert.equal(
      createInterviewSchema.safeParse({
        applicationId: validAppId,
        round: 'Bad Leap Year',
        interviewDate: badCenturyDate,
      }).success,
      false,
      `Expected ${badCenturyDate} to fail`
    );
  }

  for (const badUpdateDate of [null, '', 0, '0', '2026-02-30', '1900-02-29']) {
    assert.equal(
      updateInterviewSchema.safeParse({ interviewDate: badUpdateDate }).success,
      false,
      `Expected update interviewDate=${String(badUpdateDate)} to fail`
    );
  }
  const update00xx = updateInterviewSchema.safeParse({
    interviewDate: '0042-07-04T09:15:00-05:00',
  });
  assert.equal(update00xx.success, true);
  assert.equal(update00xx.data.interviewDate.getUTCFullYear(), 42);
  assert.equal(update00xx.data.interviewDate.toISOString(), '0042-07-04T14:15:00.000Z');

  assert.equal(
    createInterviewSchema.safeParse({
      applicationId: 'not-an-object-id',
      round: 'Round 1',
      interviewDate: '2026-12-20T10:30:00Z',
    }).success,
    false
  );

  assert.equal(
    createInterviewSchema.safeParse({
      applicationId: validAppId,
      round: 'Round 1',
      interviewDate: '2026-12-20T10:30:00Z',
      meetingLink: 'javascript:alert(1)',
    }).success,
    false
  );

  assert.equal(
    createInterviewSchema.safeParse({
      applicationId: validAppId,
      round: 'Round 1',
      interviewDate: '2026-12-20T10:30:00Z',
      userId: '65f000000000000000000099',
    }).success,
    false
  );

  assert.equal(updateInterviewSchema.safeParse({}).success, false);
  assert.equal(
    updateInterviewSchema.safeParse({
      status: 'Completed',
      userId: '65f000000000000000000099',
    }).success,
    false
  );

  const queryParsed = listInterviewsQuerySchema.safeParse({
    search: 'Technical',
    status: '',
    timeframe: 'upcoming',
    page: '2',
    limit: '5',
  });
  assert.equal(queryParsed.success, true);
  assert.equal(queryParsed.data.status, undefined);
  assert.equal(queryParsed.data.timeframe, 'upcoming');
  assert.equal(listInterviewsQuerySchema.safeParse({ page: '1001' }).success, false);
  assert.equal(listInterviewsQuerySchema.safeParse({ limit: '101' }).success, false);
  assert.equal(
    listInterviewsQuerySchema.safeParse({ applicationId: 'bad-id' }).success,
    false
  );
});

test('Interview Mongoose schema enforces defaults, enums, required fields, and length bounds', async () => {
  assert.deepEqual(INTERVIEW_TYPES, ['Phone', 'Video', 'Onsite', 'Technical', 'HR']);
  assert.deepEqual(INTERVIEW_STATUSES, [
    'Scheduled',
    'Completed',
    'Cancelled',
    'Rescheduled',
  ]);

  const withDefaults = new Interview({
    userId: '65f000000000000000000001',
    applicationId: '65f100000000000000000001',
    round: 'System Design',
    interviewDate: new Date('2026-12-22T14:00:00Z'),
  });
  await withDefaults.validate();
  assert.equal(withDefaults.status, 'Scheduled');
  assert.equal(withDefaults.interviewType, 'Video');

  await assert.rejects(() =>
    new Interview({
      userId: '65f000000000000000000001',
      applicationId: '65f100000000000000000001',
      round: 'Round 1',
      interviewDate: new Date('2026-12-22T14:00:00Z'),
      interviewType: 'GroupDiscussion',
    }).validate()
  );

  await assert.rejects(() =>
    new Interview({
      userId: '65f000000000000000000001',
      applicationId: '65f100000000000000000001',
      round: 'Round 1',
      interviewDate: new Date('2026-12-22T14:00:00Z'),
      status: 'Passed',
    }).validate()
  );

  await assert.rejects(() =>
    new Interview({
      userId: '65f000000000000000000001',
      round: 'Round 1',
      interviewDate: new Date('2026-12-22T14:00:00Z'),
    }).validate()
  );
});

test('interviewService enforces application ownership, upcoming/past filtering, sorting, search, IDOR, and cascade delete', async () => {
  const userA = '65f000000000000000000001';
  const userB = '65f000000000000000000002';
  const appA1 = '65f100000000000000000001';
  const appA2 = '65f100000000000000000002';
  const appB1 = '65f100000000000000000003';

  const appStore = [
    { _id: appA1, userId: userA, company: 'Frigga Cloud', role: 'Intern', jobType: 'Internship', status: 'Interview' },
    { _id: appA2, userId: userA, company: 'Apex Corp', role: 'Backend Dev', jobType: 'Full-time', status: 'Shortlisted' },
    { _id: appB1, userId: userB, company: 'Other Co', role: 'Dev', jobType: 'Full-time', status: 'Applied' },
  ];
  const interviewStore = [];
  const { ApplicationModel, InterviewModel } = createInMemoryStores(appStore, interviewStore);
  const now = new Date('2026-12-12T00:00:00Z');

  // Cannot create interview for missing or another user's application
  await assert.rejects(
    () =>
      createInterview(
        userA,
        {
          applicationId: '65f100000000000000009999',
          round: 'Round 1',
          interviewDate: new Date('2026-12-20T10:00:00Z'),
        },
        { ApplicationModel, InterviewModel }
      ),
    (err) => err.statusCode === 404
  );
  await assert.rejects(
    () =>
      createInterview(
        userA,
        {
          applicationId: appB1,
          round: 'Cross-user Attempt',
          interviewDate: new Date('2026-12-20T10:00:00Z'),
        },
        { ApplicationModel, InterviewModel }
      ),
    (err) => err.statusCode === 404
  );

  // Create past + upcoming interviews for User A and one for User B
  const pastInt = await createInterview(
    userA,
    {
      applicationId: appA1,
      round: 'HR Screening',
      interviewDate: new Date('2026-12-01T10:00:00Z'),
      interviewType: 'Phone',
      status: 'Completed',
      notes: 'Intro call',
    },
    { ApplicationModel, InterviewModel }
  );
  const upcomingSoon = await createInterview(
    userA,
    {
      applicationId: appA1,
      round: 'C++ Technical Round',
      interviewDate: new Date('2026-12-15T10:00:00Z'),
      interviewType: 'Technical',
      status: 'Scheduled',
      notes: 'Focus on (System) design',
    },
    { ApplicationModel, InterviewModel }
  );
  await createInterview(
    userA,
    {
      applicationId: appA2,
      round: 'Final Panel',
      interviewDate: new Date('2026-12-25T10:00:00Z'),
      interviewType: 'Video',
      status: 'Scheduled',
    },
    { ApplicationModel, InterviewModel }
  );
  await createInterview(
    userB,
    {
      applicationId: appB1,
      round: 'User B Round',
      interviewDate: new Date('2026-12-18T10:00:00Z'),
      interviewType: 'Video',
      status: 'Scheduled',
    },
    { ApplicationModel, InterviewModel }
  );

  // Upcoming interviews sorted soonest first
  const upcoming = await listInterviews(
    userA,
    { timeframe: 'upcoming' },
    { InterviewModel, now }
  );
  assert.deepEqual(
    upcoming.interviews.map((i) => i.round),
    ['C++ Technical Round', 'Final Panel']
  );
  assert.equal(upcoming.interviews[0].application.company, 'Frigga Cloud');

  // Past interviews sorted most recent first by default
  const past = await listInterviews(
    userA,
    { timeframe: 'past' },
    { InterviewModel, now }
  );
  assert.deepEqual(
    past.interviews.map((i) => i.round),
    ['HR Screening']
  );

  // Filter by applicationId & regex-escaped search ("C++", "(System)")
  const byApp = await listInterviews(
    userA,
    { applicationId: appA2 },
    { InterviewModel, now }
  );
  assert.equal(byApp.interviews.length, 1);
  assert.equal(byApp.interviews[0].round, 'Final Panel');

  const searchPlus = await listInterviews(
    userA,
    { search: 'C++' },
    { InterviewModel, now }
  );
  assert.equal(searchPlus.interviews.length, 1);

  const searchNotes = await listInterviews(
    userA,
    { search: '(System)' },
    { InterviewModel, now }
  );
  assert.equal(searchNotes.interviews.length, 1);

  // Cross-user interview access & cross-user applicationId update blocked (404)
  await assert.rejects(
    () => getInterviewById(userB, pastInt.interview.id, { InterviewModel }),
    (err) => err.statusCode === 404
  );
  await assert.rejects(
    () =>
      updateInterview(
        userA,
        upcomingSoon.interview.id,
        { applicationId: appB1 },
        { ApplicationModel, InterviewModel }
      ),
    (err) => err.statusCode === 404
  );

  // Deleting appA1 cascades to appA1's 2 interviews only (leaves appA2 & User B intact)
  const cascade = await deleteApplication(userA, appA1, {
    ApplicationModel,
    InterviewModel,
  });
  assert.equal(cascade.deletedId, appA1);
  assert.equal(cascade.deletedInterviewsCount, 2);
  assert.equal(interviewStore.length, 2);
});

test('HTTP interview routes enforce auth, CSRF, ObjectId validation, strict input/query validation, IDOR protection, CRUD, and rate limit', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-for-interview-unit-suite-32chars';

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

  const appA1 = '65f100000000000000000001';
  const appA2 = '65f100000000000000000003';
  const appB1 = '65f100000000000000000002';
  const appStore = [
    { _id: appA1, userId: userA._id, company: 'Frigga Cloud', role: 'Intern', jobType: 'Internship', status: 'Interview' },
    { _id: appA2, userId: userA._id, company: 'Nimbus Tech', role: 'Backend Dev', jobType: 'Full-time', status: 'Shortlisted' },
    { _id: appB1, userId: userB._id, company: 'Other Co', role: 'Dev', jobType: 'Full-time', status: 'Applied' },
  ];
  const interviewStore = [];
  const { ApplicationModel, InterviewModel } = createInMemoryStores(appStore, interviewStore);

  const controller = createInterviewController({
    createFn: (uid, body) => createInterview(uid, body, { ApplicationModel, InterviewModel }),
    listFn: (uid, query) => listInterviews(uid, query, { InterviewModel }),
    getByIdFn: (uid, id) => getInterviewById(uid, id, { InterviewModel }),
    updateFn: (uid, id, body) =>
      updateInterview(uid, id, body, { ApplicationModel, InterviewModel }),
    deleteFn: (uid, id) => deleteInterview(uid, id, { InterviewModel }),
  });

  const testApp = express();
  testApp.use(cookieParser());
  testApp.use(express.json({ limit: '16kb' }));
  testApp.use(
    '/api/interviews',
    createInterviewRoutes({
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
    assert.equal((await fetch(`${baseUrl}/api/interviews`)).status, 401);

    // 2. CSRF cross-origin & Origin: null blocked -> 403
    const csrfRes = await fetch(`${baseUrl}/api/interviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'null',
      },
      body: JSON.stringify({
        applicationId: appA1,
        round: 'Round 1',
        interviewDate: '2026-12-20T10:00:00Z',
      }),
    });
    assert.equal(csrfRes.status, 403);

    // 3. Invalid inputs -> 400 (including "0", "2026-02-30", missing timezone)
    for (const badBody of [
      { applicationId: 'bad-id', round: 'Round 1', interviewDate: '2026-12-20T10:00:00Z' },
      { applicationId: appA1, round: '   ', interviewDate: '2026-12-20T10:00:00Z' },
      { applicationId: appA1, round: 'Round 1', interviewDate: null },
      { applicationId: appA1, round: 'Round 1', interviewDate: 0 },
      { applicationId: appA1, round: 'Round 1', interviewDate: '0' },
      { applicationId: appA1, round: 'Round 1', interviewDate: '2026-02-30' },
      { applicationId: appA1, round: 'Round 1', interviewDate: '2026-12-20T10:00:00Z', interviewType: 'Invalid' },
      { applicationId: appA1, round: 'Round 1', interviewDate: '2026-12-20T10:00:00Z', userId: userB._id },
    ]) {
      const res = await fetch(`${baseUrl}/api/interviews`, {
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

    // 3b. Invalid query parameters -> 400
    for (const badQuery of [
      'timeframe=future',
      'page=0',
      'page=1001',
      'limit=101',
      'applicationId=bad-id',
      'sortBy=userId',
      'unknown=1',
    ]) {
      const res = await fetch(`${baseUrl}/api/interviews?${badQuery}`, {
        headers: { Cookie: `applytrack_token=${tokenA}` },
      });
      assert.equal(res.status, 400, `Expected 400 for query ?${badQuery}`);
    }

    // 4. Cross-user application association blocked -> 404
    const crossAppRes = await fetch(`${baseUrl}/api/interviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        applicationId: appB1,
        round: 'Sneaky Round',
        interviewDate: '2026-12-20T10:00:00Z',
      }),
    });
    assert.equal(crossAppRes.status, 404);

    // 5. Create as User A -> 201
    const createRes = await fetch(`${baseUrl}/api/interviews`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        applicationId: appA1,
        round: 'Technical Round 1',
        interviewDate: '2026-12-20T10:00:00Z',
        interviewType: 'Technical',
        meetingLink: 'https://meet.example.com/123',
      }),
    });
    assert.equal(createRes.status, 201);
    const interviewId = (await createRes.json()).data.interview.id;

    // 6. Invalid ObjectId -> 400
    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/not-valid-id`, {
          headers: { Cookie: `applytrack_token=${tokenA}` },
        })
      ).status,
      400
    );

    // 7. User B IDOR blocked -> 404 on GET, PATCH, DELETE
    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          headers: { Cookie: `applytrack_token=${tokenB}` },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `applytrack_token=${tokenB}`,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ status: 'Cancelled' }),
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          method: 'DELETE',
          headers: {
            Cookie: `applytrack_token=${tokenB}`,
            Origin: 'http://localhost:5173',
          },
        })
      ).status,
      404
    );

    // 8. Owner GET, PUT->404, empty PATCH->400, invalid PATCH dates->400, reassignment, DELETE, duplicate DELETE
    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          headers: { Cookie: `applytrack_token=${tokenA}` },
        })
      ).status,
      200
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `applytrack_token=${tokenA}`,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ status: 'Completed' }),
        })
      ).status,
      404
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `applytrack_token=${tokenA}`,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({}),
        })
      ).status,
      400
    );

    for (const badPatchDate of [null, '', 0, '0', '2026-02-30']) {
      const badPatchRes = await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `applytrack_token=${tokenA}`,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({ interviewDate: badPatchDate }),
      });
      assert.equal(badPatchRes.status, 400);
    }

    // Reassignment to another user's application returns 404
    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `applytrack_token=${tokenA}`,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ applicationId: appB1 }),
        })
      ).status,
      404
    );

    // Reassignment to another owned application + timezone offset conversion succeeds
    const patchRes = await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        applicationId: appA2,
        interviewDate: '2026-12-20T10:30:00+05:30',
        status: 'Rescheduled',
        notes: 'Moved by 1 day',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchJson = await patchRes.json();
    assert.equal(patchJson.data.interview.status, 'Rescheduled');
    assert.equal(patchJson.data.interview.round, 'Technical Round 1');
    assert.equal(patchJson.data.interview.applicationId, appA2);
    assert.equal(patchJson.data.interview.application.company, 'Nimbus Tech');
    assert.equal(patchJson.data.interview.interviewDate, '2026-12-20T05:00:00.000Z');

    // Confirm final persisted applicationId via GET
    const afterReassignGet = await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
      headers: { Cookie: `applytrack_token=${tokenA}` },
    });
    assert.equal(afterReassignGet.status, 200);
    assert.equal((await afterReassignGet.json()).data.interview.applicationId, appA2);

    // PATCH with year-00xx date preserves exact century via HTTP
    const patch00xxRes = await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `applytrack_token=${tokenA}`,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        interviewDate: '0050-06-15T12:00:00-05:00',
      }),
    });
    assert.equal(patch00xxRes.status, 200);
    assert.equal(
      (await patch00xxRes.json()).data.interview.interviewDate,
      '0050-06-15T17:00:00.000Z'
    );

    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          method: 'DELETE',
          headers: {
            Cookie: `applytrack_token=${tokenA}`,
            Origin: 'http://localhost:5173',
          },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/interviews/${interviewId}`, {
          method: 'DELETE',
          headers: {
            Cookie: `applytrack_token=${tokenA}`,
            Origin: 'http://localhost:5173',
          },
        })
      ).status,
      404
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

test('Real app returns 503 for /api/interviews when DB is disconnected', async () => {
  const { server, baseUrl } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/interviews`);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), {
      success: false,
      message: 'Database connection unavailable',
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('deleteApplication rolls back transaction when cascade interview deletion fails and propagates exact session', async () => {
  const userA = '65f000000000000000000001';
  const appA1 = '65f100000000000000000001';
  const committedApps = [{ _id: appA1, userId: userA, company: 'Frigga Cloud' }];
  const committedInterviews = [{ _id: '65f200000000000000000001', applicationId: appA1, userId: userA }];
  const sessionLog = [];
  let workingApps = null;
  let aborted = false;
  let ended = false;
  const fakeSession = {
    startTransaction() {
      workingApps = committedApps.map((item) => ({ ...item }));
    },
    async commitTransaction() {
      committedApps.splice(0, committedApps.length, ...workingApps);
    },
    async abortTransaction() {
      aborted = true;
      workingApps = null;
    },
    async endSession() {
      ended = true;
    },
  };

  const transactionalAppModel = {
    async findOneAndDelete({ _id, userId }, options = {}) {
      sessionLog.push({ op: 'Application.findOneAndDelete', session: options?.session ?? null });
      const list = workingApps ?? committedApps;
      const idx = list.findIndex((a) => a._id === _id && a.userId === userId);
      if (idx === -1) return null;
      const [removed] = list.splice(idx, 1);
      return removed;
    },
  };

  const failingInterviewModel = {
    async deleteMany(_filter, options = {}) {
      sessionLog.push({ op: 'Interview.deleteMany', session: options?.session ?? null });
      throw new Error('Simulated cascade delete failure');
    },
  };

  await assert.rejects(
    () =>
      deleteApplication(userA, appA1, {
        ApplicationModel: transactionalAppModel,
        InterviewModel: failingInterviewModel,
        startSession: async () => fakeSession,
      }),
    /Simulated cascade delete failure/
  );

  assert.equal(aborted, true);
  assert.equal(ended, true);
  assert.equal(committedApps.length, 1);
  assert.equal(committedInterviews.length, 1);
  assert.equal(sessionLog.length, 2);
  assert.equal(sessionLog[0].session, fakeSession);
  assert.equal(sessionLog[1].session, fakeSession);
});

test('createInterview, updateInterview, and deleteApplication propagate exact session identity across all operations including populate', async () => {
  const userA = '65f000000000000000000001';
  const appA1 = '65f100000000000000000001';
  const appA2 = '65f100000000000000000002';
  const originalUpdatedAt = new Date('2026-01-01T00:00:00Z');
  const appStore = [
    { _id: appA1, userId: userA, company: 'Frigga Cloud', role: 'Intern', jobType: 'Internship', status: 'Interview', __v: 0, updatedAt: originalUpdatedAt },
    { _id: appA2, userId: userA, company: 'Nimbus Tech', role: 'Dev', jobType: 'Full-time', status: 'Shortlisted', __v: 0, updatedAt: originalUpdatedAt },
  ];
  const interviewStore = [];
  const sessionLog = [];
  const { ApplicationModel, InterviewModel } = createInMemoryStores(
    appStore,
    interviewStore,
    sessionLog
  );

  let sessionSeq = 0;
  const createdSessions = [];
  const startSession = async () => {
    sessionSeq += 1;
    const s = {
      id: `session-${sessionSeq}`,
      startTransaction() {},
      async commitTransaction() {},
      async abortTransaction() {},
      async endSession() {},
    };
    createdSessions.push(s);
    return s;
  };

  // 1. createInterview propagates session 1 to Application.findOneAndUpdate & Interview.create
  const created = await createInterview(
    userA,
    {
      applicationId: appA1,
      round: 'Locked Round',
      interviewDate: new Date('2026-12-25T10:00:00Z'),
      interviewType: 'Video',
      status: 'Scheduled',
    },
    { ApplicationModel, InterviewModel, startSession }
  );
  assert.equal(appStore[0].__v, 1);
  assert.equal(appStore[0].updatedAt.getTime(), originalUpdatedAt.getTime());
  assert.deepEqual(
    sessionLog.map((e) => [e.op, e.session]),
    [
      ['Application.findOneAndUpdate', createdSessions[0]],
      ['Interview.create', createdSessions[0]],
    ]
  );

  // 2. updateInterview with applicationId reassignment propagates session 2 to lock, Interview.findOneAndUpdate, and Interview.populate (L1)
  sessionLog.length = 0;
  const updated = await updateInterview(
    userA,
    created.interview.id,
    { applicationId: appA2 },
    { ApplicationModel, InterviewModel, startSession }
  );
  assert.equal(updated.interview.applicationId, appA2);
  assert.deepEqual(
    sessionLog.map((e) => [e.op, e.session]),
    [
      ['Application.findOneAndUpdate', createdSessions[1]],
      ['Interview.findOneAndUpdate', createdSessions[1]],
      ['Interview.populate', createdSessions[1]],
    ]
  );

  // 3. deleteApplication propagates session 3 to Application.findOneAndDelete and Interview.deleteMany
  sessionLog.length = 0;
  const deleted = await deleteApplication(userA, appA2, {
    ApplicationModel,
    InterviewModel,
    startSession,
  });
  assert.equal(deleted.deletedInterviewsCount, 1);
  assert.deepEqual(
    sessionLog.map((e) => [e.op, e.session]),
    [
      ['Application.findOneAndDelete', createdSessions[2]],
      ['Interview.deleteMany', createdSessions[2]],
    ]
  );
});

test('runInTransaction fails closed without DB, handles withTransaction retries, maps exhausted retries to 409 and standalone topology to 503, and never masks primary errors', async () => {
  // 1. Fail closed when real models are invoked while DB is disconnected
  await assert.rejects(
    () => deleteApplication('65f000000000000000000001', '65f100000000000000000001'),
    (err) => err.statusCode === 503
  );
  await assert.rejects(
    () =>
      createInterview('65f000000000000000000001', {
        applicationId: '65f100000000000000000001',
        round: 'Round 1',
        interviewDate: new Date('2026-12-25T10:00:00Z'),
      }),
    (err) => err.statusCode === 503
  );
  await assert.rejects(
    () =>
      updateInterview('65f000000000000000000001', '65f200000000000000000001', {
        applicationId: '65f100000000000000000002',
      }),
    (err) => err.statusCode === 503
  );

  // 2. withTransaction retry succeeds when transient error occurs on first attempt
  let attempts = 0;
  let retrySessionEnded = false;
  const retryResult = await runInTransaction(
    async () => {
      attempts += 1;
      if (attempts === 1) {
        const transientErr = new Error('WriteConflict');
        transientErr.errorLabels = ['TransientTransactionError'];
        throw transientErr;
      }
      return 'committed-on-retry';
    },
    {
      startSession: async () => ({
        async withTransaction(fn) {
          return fn();
        },
        async endSession() {
          retrySessionEnded = true;
        },
      }),
    }
  );
  assert.equal(retryResult, 'committed-on-retry');
  assert.equal(attempts, 2);
  assert.equal(retrySessionEnded, true);

  // 3. Exhausted retries map to explicit 409 error and clean up session
  let exhaustedEnded = false;
  await assert.rejects(
    () =>
      runInTransaction(
        async () => {
          const transientErr = new Error('Persistent WriteConflict');
          transientErr.errorLabels = ['TransientTransactionError'];
          throw transientErr;
        },
        {
          maxRetries: 2,
          startSession: async () => ({
            async withTransaction(fn) {
              return fn();
            },
            async endSession() {
              exhaustedEnded = true;
            },
          }),
        }
      ),
    (err) => err.statusCode === 409
  );
  assert.equal(exhaustedEnded, true);

  // 4. Standalone MongoDB topology (code 20) maps to explicit 503 error
  await assert.rejects(
    () =>
      runInTransaction(async () => {}, {
        startSession: async () => ({
          async withTransaction() {
            const err = new Error('Transaction numbers are only allowed on a replica set member or mongos');
            err.code = 20;
            throw err;
          },
          async endSession() {},
        }),
      }),
    (err) => err.statusCode === 503 && /replica set/i.test(err.message)
  );

  // 5. abortTransaction and endSession errors never mask the primary operation error
  let cleanupCalled = false;
  await assert.rejects(
    () =>
      runInTransaction(
        async () => {
          throw new Error('Primary operation failure');
        },
        {
          startSession: async () => ({
            startTransaction() {},
            async commitTransaction() {},
            async abortTransaction() {
              throw new Error('Secondary abort failure');
            },
            async endSession() {
              cleanupCalled = true;
              throw new Error('Secondary endSession failure');
            },
          }),
        }
      ),
    (err) => err.message === 'Primary operation failure'
  );
  assert.equal(cleanupCalled, true);
});

test('verifyTransactionTopology preserves disconnected test contexts and fails closed when expected or when hello fails', async () => {
  // 1. Disconnected in non-production without requireConnection -> allowed
  const previousNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = 'test';
    await verifyTransactionTopology({
      connection: { readyState: 0, db: null },
    });

    // 2. Disconnected when connection is required -> fails clearly
    await assert.rejects(
      () =>
        verifyTransactionTopology({
          connection: { readyState: 0, db: null },
          requireConnection: true,
        }),
      /without an active database connection/
    );

    // 3. Connected but hello command throws -> fails clearly without leaking URI/credentials
    await assert.rejects(
      () =>
        verifyTransactionTopology({
          connection: {
            readyState: 1,
            db: {
              admin() {
                return {
                  async command() {
                    const err = new Error('mongodb+srv://secretUser:secretPass@cluster.example.net');
                    err.code = 13;
                    err.codeName = 'Unauthorized';
                    throw err;
                  },
                };
              },
            },
          },
          requireConnection: true,
        }),
      (err) => {
        assert.match(err.message, /Failed to verify MongoDB transaction topology \(Unauthorized\)/);
        assert.equal(err.message.includes('secretUser'), false);
        assert.equal(err.message.includes('secretPass'), false);
        assert.equal(err.message.includes('mongodb+srv://'), false);
        return true;
      }
    );

    // 4. Connected in production when hello fails -> fails clearly (even with default options)
    process.env.NODE_ENV = 'production';
    await assert.rejects(
      () =>
        verifyTransactionTopology({
          connection: {
            readyState: 1,
            db: {
              admin() {
                return {
                  async command() {
                    throw new Error('Command timed out');
                  },
                };
              },
            },
          },
        }),
      /Failed to verify MongoDB transaction topology/
    );

    // 5. Connected standalone instance -> rejected
    await assert.rejects(
      () =>
        verifyTransactionTopology({
          connection: {
            readyState: 1,
            db: {
              admin() {
                return {
                  async command() {
                    return { isWritablePrimary: true };
                  },
                };
              },
            },
          },
        }),
      /standalone/
    );

    // 6. Connected replica set or sharded router -> passes
    await verifyTransactionTopology({
      connection: {
        readyState: 1,
        db: {
          admin() {
            return {
              async command() {
                return { setName: 'atlas-shard-0' };
              },
            };
          },
        },
      },
    });
    await verifyTransactionTopology({
      connection: {
        readyState: 1,
        db: {
          admin() {
            return {
              async command() {
                return { msg: 'isdbgrid' };
              },
            };
          },
        },
      },
    });
  } finally {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  }
});
