import assert from 'node:assert/strict';
import test from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import mongoose from 'mongoose';
import app, { errorHandler } from '../src/app.js';
import { createAnalyticsController } from '../src/controllers/analyticsController.js';
import { createAuthenticateMiddleware } from '../src/middleware/authMiddleware.js';
import { createApiRateLimiter } from '../src/middleware/rateLimiters.js';
import { APPLICATION_STATUSES, JOB_TYPES } from '../src/models/Application.js';
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../src/models/Interview.js';
import { createAnalyticsRoutes } from '../src/routes/analyticsRoutes.js';
import { getDashboardAnalytics } from '../src/services/analyticsService.js';
import { signAccessToken } from '../src/utils/jwt.js';
import { dashboardQuerySchema } from '../src/validators/analyticsValidators.js';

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

function matchesFilter(doc, filter) {
  for (const [key, condition] of Object.entries(filter)) {
    if (key === 'userId') {
      if (String(doc.userId) !== String(condition)) return false;
      continue;
    }
    const val = doc[key];
    if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
      if ('$in' in condition && !condition.$in.includes(val)) return false;
      if ('$ne' in condition && (val === condition.$ne || (condition.$ne === null && val == null))) {
        return false;
      }
      if ('$gte' in condition) {
        if (val == null || new Date(val).getTime() < new Date(condition.$gte).getTime()) {
          return false;
        }
      }
      if ('$lte' in condition) {
        if (val == null || new Date(val).getTime() > new Date(condition.$lte).getTime()) {
          return false;
        }
      }
      if ('$lt' in condition) {
        if (val == null || new Date(val).getTime() >= new Date(condition.$lt).getTime()) {
          return false;
        }
      }
    } else if (val !== condition) {
      return false;
    }
  }
  return true;
}

function runInMemoryFacet(docs, pipeline, isApplication) {
  const matchStage = pipeline[0]?.$match ?? {};
  const scoped = docs.filter((item) => matchesFilter(item, matchStage));
  const facetSpec = pipeline[1]?.$facet ?? {};
  const output = {};

  for (const [facetName, stages] of Object.entries(facetSpec)) {
    let subset = scoped;
    for (const stage of stages) {
      if (stage.$match) {
        subset = subset.filter((item) => matchesFilter(item, stage.$match));
      } else if (stage.$count) {
        subset = subset.length > 0 ? [{ [stage.$count]: subset.length }] : [];
      } else if (stage.$group) {
        const grouped = new Map();
        const idExpr = stage.$group._id;
        for (const item of subset) {
          let groupKey;
          if (typeof idExpr === 'string' && idExpr.startsWith('$')) {
            groupKey = item[idExpr.slice(1)];
          } else if (idExpr?.$dateToString) {
            const dt = new Date(item[idExpr.$dateToString.date.slice(1)]);
            const y = dt.getUTCFullYear();
            const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
            groupKey = `${y}-${m}`;
          } else {
            groupKey = idExpr;
          }
          grouped.set(groupKey, (grouped.get(groupKey) ?? 0) + 1);
        }
        subset = [...grouped.entries()].map(([k, count]) => ({ _id: k, count }));
      } else if (stage.$sort && stage.$sort._id === 1) {
        subset = [...subset].sort((a, b) => String(a._id).localeCompare(String(b._id)));
      }
    }
    output[facetName] = subset;
  }

  // Suppress unused param lint warning when called symmetrically
  void isApplication;
  return [output];
}

function createInMemoryAnalyticsModels(appStore, interviewStore, auditLog = []) {
  const ApplicationModel = {
    async aggregate(pipeline) {
      auditLog.push({ model: 'Application', op: 'aggregate', match: pipeline[0]?.$match });
      return runInMemoryFacet(appStore, pipeline, true);
    },
    find(filter) {
      auditLog.push({ model: 'Application', op: 'find', filter });
      let rows = appStore.filter((doc) => matchesFilter(doc, filter));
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
        limit(count) {
          return Promise.resolve(rows.slice(0, count));
        },
      };
      return chain;
    },
  };

  const InterviewModel = {
    async aggregate(pipeline) {
      auditLog.push({ model: 'Interview', op: 'aggregate', match: pipeline[0]?.$match });
      return runInMemoryFacet(interviewStore, pipeline, false);
    },
    find(filter) {
      auditLog.push({ model: 'Interview', op: 'find', filter });
      let rows = interviewStore.filter((doc) => matchesFilter(doc, filter));
      let populated = false;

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
        limit(count) {
          rows = rows.slice(0, count);
          return chain;
        },
        populate() {
          populated = true;
          return chain;
        },
        then(resolve, reject) {
          const finalRows = populated
            ? rows.map((row) => {
                const parent = appStore.find(
                  (a) => String(a._id) === String(row.applicationId)
                );
                return parent
                  ? {
                      ...row,
                      applicationId: {
                        _id: parent._id,
                        company: parent.company,
                        role: parent.role,
                        jobType: parent.jobType,
                        status: parent.status,
                      },
                    }
                  : row;
              })
            : rows;
          return Promise.resolve(finalRows).then(resolve, reject);
        },
      };

      return chain;
    },
  };

  return { ApplicationModel, InterviewModel };
}

test('dashboardQuerySchema enforces defaults, valid bounds, invalid bounds, non-integers, and strict keys', () => {
  const defaults = dashboardQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  assert.deepEqual(defaults.data, {
    deadlineDays: 14,
    interviewDays: 14,
    recentLimit: 5,
    months: 6,
  });

  const emptyStrings = dashboardQuerySchema.safeParse({
    deadlineDays: '',
    interviewDays: '',
    recentLimit: '',
    months: '',
  });
  assert.equal(emptyStrings.success, true);
  assert.deepEqual(emptyStrings.data, defaults.data);

  const minBounds = dashboardQuerySchema.safeParse({
    deadlineDays: '1',
    interviewDays: '1',
    recentLimit: '1',
    months: '1',
  });
  assert.equal(minBounds.success, true);
  assert.deepEqual(minBounds.data, {
    deadlineDays: 1,
    interviewDays: 1,
    recentLimit: 1,
    months: 1,
  });

  const maxBounds = dashboardQuerySchema.safeParse({
    deadlineDays: '90',
    interviewDays: '90',
    recentLimit: '20',
    months: '24',
  });
  assert.equal(maxBounds.success, true);
  assert.deepEqual(maxBounds.data, {
    deadlineDays: 90,
    interviewDays: 90,
    recentLimit: 20,
    months: 24,
  });

  for (const badQuery of [
    { deadlineDays: '0' },
    { deadlineDays: '-1' },
    { deadlineDays: '91' },
    { interviewDays: '0' },
    { interviewDays: '91' },
    { recentLimit: '0' },
    { recentLimit: '21' },
    { months: '0' },
    { months: '25' },
    { deadlineDays: '1.5' },
    { recentLimit: 2.5 },
    { months: 'abc' },
    { deadlineDays: true },
    { interviewDays: null },
    { userId: '65f000000000000000000001' },
    { unknown: '1' },
  ]) {
    const parsed = dashboardQuerySchema.safeParse(badQuery);
    assert.equal(parsed.success, false, `Expected query ${JSON.stringify(badQuery)} to fail`);
  }
});

test('getDashboardAnalytics returns zero-filled structure and zero rates without NaN when user has no records', async () => {
  const userId = '65f000000000000000000001';
  const auditLog = [];
  const { ApplicationModel, InterviewModel } = createInMemoryAnalyticsModels([], [], auditLog);
  const now = new Date('2026-12-12T10:00:00Z');

  const result = await getDashboardAnalytics(
    userId,
    { months: 4 },
    { ApplicationModel, InterviewModel, now }
  );

  // Verify explicit ObjectId conversion in aggregation $match
  const appAgg = auditLog.find((e) => e.model === 'Application' && e.op === 'aggregate');
  const intAgg = auditLog.find((e) => e.model === 'Interview' && e.op === 'aggregate');
  assert.ok(appAgg.match.userId instanceof mongoose.Types.ObjectId);
  assert.ok(intAgg.match.userId instanceof mongoose.Types.ObjectId);
  assert.equal(String(appAgg.match.userId), userId);
  assert.equal(String(intAgg.match.userId), userId);

  assert.deepEqual(result.overview, {
    totalApplications: 0,
    activeApplications: 0,
    totalInterviews: 0,
    upcomingInterviewsCount: 0,
    upcomingDeadlinesCount: 0,
    overdueDeadlinesCount: 0,
    responseRate: 0,
    interviewConversionRate: 0,
    selectionRate: 0,
  });

  assert.deepEqual(
    result.applications.byStatus,
    Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0]))
  );
  assert.deepEqual(
    result.applications.byJobType,
    Object.fromEntries(JOB_TYPES.map((t) => [t, 0]))
  );
  assert.deepEqual(
    result.interviews.byStatus,
    Object.fromEntries(INTERVIEW_STATUSES.map((s) => [s, 0]))
  );
  assert.deepEqual(
    result.interviews.byType,
    Object.fromEntries(INTERVIEW_TYPES.map((t) => [t, 0]))
  );
  assert.deepEqual(result.applications.monthlyTrend, [
    { month: '2026-09', count: 0 },
    { month: '2026-10', count: 0 },
    { month: '2026-11', count: 0 },
    { month: '2026-12', count: 0 },
  ]);
  assert.deepEqual(result.upcomingDeadlines, []);
  assert.deepEqual(result.upcomingInterviews, []);
  assert.deepEqual(result.recentApplications, []);
});

test('getDashboardAnalytics computes user-scoped counts, rates, active deadlines, upcoming interviews, monthly trend, and deterministic order', async () => {
  const userA = '65f000000000000000000001';
  const userB = '65f000000000000000000002';
  const now = new Date('2026-12-12T10:00:00Z');

  // 7 applications for User A; 1 decoy application for User B
  const appStore = [
    {
      _id: '65f100000000000000000001',
      userId: userA,
      company: 'Alpha Corp',
      role: 'Backend Intern',
      jobType: 'Internship',
      status: 'Applied',
      applicationDate: new Date('2026-10-05T00:00:00Z'),
      deadline: new Date('2026-12-18T10:00:00Z'), // upcoming (+6d)
      createdAt: new Date('2026-12-01T10:00:00Z'),
      updatedAt: new Date('2026-12-01T10:00:00Z'),
    },
    {
      _id: '65f100000000000000000002',
      userId: userA,
      company: 'Beta Cloud',
      role: 'Fullstack Intern',
      jobType: 'Internship',
      status: 'Applied',
      applicationDate: new Date('2026-10-15T00:00:00Z'),
      deadline: new Date('2026-12-10T10:00:00Z'), // overdue (-2d)
      createdAt: new Date('2026-12-02T10:00:00Z'),
      updatedAt: new Date('2026-12-02T10:00:00Z'),
    },
    {
      _id: '65f100000000000000000003',
      userId: userA,
      company: 'Gamma Labs',
      role: 'Software Engineer',
      jobType: 'Full-time',
      status: 'Shortlisted',
      applicationDate: new Date('2026-12-03T00:00:00Z'),
      deadline: new Date('2026-12-15T10:00:00Z'), // upcoming (+3d, tie deadline with #4)
      createdAt: new Date('2026-12-03T10:00:00Z'),
      updatedAt: new Date('2026-12-03T10:00:00Z'),
    },
    {
      _id: '65f100000000000000000004',
      userId: userA,
      company: 'Delta Systems',
      role: 'Frontend Dev',
      jobType: 'Part-time',
      status: 'Interview',
      applicationDate: new Date('2026-12-04T00:00:00Z'),
      deadline: new Date('2026-12-15T10:00:00Z'), // upcoming (+3d, higher _id sorts before #3)
      createdAt: new Date('2026-12-04T10:00:00Z'),
      updatedAt: new Date('2026-12-04T10:00:00Z'),
    },
    {
      _id: '65f100000000000000000005',
      userId: userA,
      company: 'Epsilon AI',
      role: 'Platform Eng',
      jobType: 'Contract',
      status: 'Selected',
      applicationDate: new Date('2026-12-05T00:00:00Z'),
      deadline: new Date('2026-12-14T10:00:00Z'), // Selected: must NOT count as upcoming/overdue
      createdAt: new Date('2026-12-05T10:00:00Z'),
      updatedAt: new Date('2026-12-05T10:00:00Z'),
    },
    {
      _id: '65f100000000000000000006',
      userId: userA,
      company: 'Zeta Works',
      role: 'QA Eng',
      jobType: 'Full-time',
      status: 'Rejected',
      applicationDate: new Date('2026-06-01T00:00:00Z'), // Outside 6-month trend window (Jul-Dec)
      deadline: new Date('2026-12-01T10:00:00Z'), // Rejected: must NOT count as overdue
      createdAt: new Date('2026-12-06T10:00:00Z'),
      updatedAt: new Date('2026-12-06T10:00:00Z'),
    },
    {
      _id: '65f100000000000000000007',
      userId: userA,
      company: 'Eta Robotics',
      role: 'Cloud Intern',
      jobType: 'Internship',
      status: 'Interview',
      applicationDate: new Date('2026-12-07T00:00:00Z'),
      deadline: new Date('2027-01-10T10:00:00Z'), // Beyond 14d deadline window
      createdAt: new Date('2026-12-07T10:00:00Z'),
      updatedAt: new Date('2026-12-07T10:00:00Z'),
    },
    {
      _id: '65f100000000000000000099',
      userId: userB,
      company: 'Other User Co',
      role: 'Secret Role',
      jobType: 'Full-time',
      status: 'Selected',
      applicationDate: new Date('2026-12-08T00:00:00Z'),
      deadline: new Date('2026-12-13T10:00:00Z'),
      createdAt: new Date('2026-12-08T10:00:00Z'),
      updatedAt: new Date('2026-12-08T10:00:00Z'),
    },
  ];

  const interviewStore = [
    {
      _id: '65f200000000000000000001',
      userId: userA,
      applicationId: '65f100000000000000000004',
      round: 'Tech Screen',
      interviewDate: new Date('2026-12-16T10:00:00Z'), // upcoming (+4d)
      interviewType: 'Video',
      status: 'Scheduled',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: '65f200000000000000000002',
      userId: userA,
      applicationId: '65f100000000000000000007',
      round: 'System Design',
      interviewDate: new Date('2026-12-14T10:00:00Z'), // upcoming (+2d, earliest)
      interviewType: 'Technical',
      status: 'Rescheduled',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: '65f200000000000000000003',
      userId: userA,
      applicationId: '65f100000000000000000005',
      round: 'Final HR',
      interviewDate: new Date('2026-12-13T10:00:00Z'), // Completed: excluded from upcoming
      interviewType: 'HR',
      status: 'Completed',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: '65f200000000000000000004',
      userId: userA,
      applicationId: '65f100000000000000000003',
      round: 'Cancelled Call',
      interviewDate: new Date('2026-12-15T10:00:00Z'), // Cancelled: excluded from upcoming
      interviewType: 'Phone',
      status: 'Cancelled',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: '65f200000000000000000005',
      userId: userA,
      applicationId: '65f100000000000000000007',
      round: 'Far Onsite',
      interviewDate: new Date('2027-01-15T10:00:00Z'), // Outside 14d interview window
      interviewType: 'Onsite',
      status: 'Scheduled',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: '65f200000000000000000099',
      userId: userB,
      applicationId: '65f100000000000000000099',
      round: 'Foreign Interview',
      interviewDate: new Date('2026-12-13T10:00:00Z'),
      interviewType: 'Video',
      status: 'Scheduled',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const { ApplicationModel, InterviewModel } = createInMemoryAnalyticsModels(
    appStore,
    interviewStore
  );

  const result = await getDashboardAnalytics(
    userA,
    { deadlineDays: 14, interviewDays: 14, recentLimit: 3, months: 6 },
    { ApplicationModel, InterviewModel, now }
  );

  // User A has 7 apps: Applied=2, Shortlisted=1, Interview=2, Selected=1, Rejected=1
  // activeApplications = 2+1+2 = 5
  // responseRate = 5/7 * 100 = 71.4%
  // interviewConversionRate = (2+1)/7 * 100 = 42.9%
  // selectionRate = 1/7 * 100 = 14.3%
  assert.deepEqual(result.overview, {
    totalApplications: 7,
    activeApplications: 5,
    totalInterviews: 5,
    upcomingInterviewsCount: 2,
    upcomingDeadlinesCount: 3,
    overdueDeadlinesCount: 1,
    responseRate: 71.4,
    interviewConversionRate: 42.9,
    selectionRate: 14.3,
  });

  assert.deepEqual(result.applications.byStatus, {
    Applied: 2,
    Shortlisted: 1,
    Interview: 2,
    Selected: 1,
    Rejected: 1,
  });
  assert.deepEqual(result.applications.byJobType, {
    Internship: 3,
    'Full-time': 2,
    'Part-time': 1,
    Contract: 1,
  });
  assert.deepEqual(result.applications.monthlyTrend, [
    { month: '2026-07', count: 0 },
    { month: '2026-08', count: 0 },
    { month: '2026-09', count: 0 },
    { month: '2026-10', count: 2 },
    { month: '2026-11', count: 0 },
    { month: '2026-12', count: 4 },
  ]);

  assert.deepEqual(result.interviews.byStatus, {
    Scheduled: 2,
    Completed: 1,
    Cancelled: 1,
    Rescheduled: 1,
  });
  assert.deepEqual(result.interviews.byType, {
    Phone: 1,
    Video: 1,
    Onsite: 1,
    Technical: 1,
    HR: 1,
  });

  // Deterministic upcoming deadline sort: deadline asc, _id desc (#4 before #3 on 12-15, then #1 on 12-18)
  assert.deepEqual(
    result.upcomingDeadlines.map((a) => a.id),
    [
      '65f100000000000000000004',
      '65f100000000000000000003',
      '65f100000000000000000001',
    ]
  );

  // Upcoming interviews sorted ascending & populated
  assert.deepEqual(
    result.upcomingInterviews.map((i) => i.id),
    ['65f200000000000000000002', '65f200000000000000000001']
  );
  assert.equal(result.upcomingInterviews[0].application.company, 'Eta Robotics');

  // Recent applications limited to 3 sorted createdAt desc
  assert.deepEqual(
    result.recentApplications.map((a) => a.id),
    [
      '65f100000000000000000007',
      '65f100000000000000000006',
      '65f100000000000000000005',
    ]
  );
});

test('HTTP analytics route enforces authentication, query validation, owner scoping, and rate limiting', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'unit-test-analytics-secret-key-32-chars';

  const userA = {
    _id: '65f000000000000000000001',
    name: 'User A',
    email: 'a@example.com',
  };
  const appStore = [
    {
      _id: '65f100000000000000000001',
      userId: userA._id,
      company: 'Frigga Cloud',
      role: 'Intern',
      jobType: 'Internship',
      status: 'Shortlisted',
      applicationDate: new Date('2026-12-05T00:00:00Z'),
      deadline: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];
  const { ApplicationModel, InterviewModel } = createInMemoryAnalyticsModels(appStore, []);
  const mockUserModel = {
    async findById(id) {
      return id === userA._id ? userA : null;
    },
  };

  const controller = createAnalyticsController({
    getDashboardFn: (uid, query) =>
      getDashboardAnalytics(uid, query, { ApplicationModel, InterviewModel }),
  });

  const testApp = express();
  testApp.use(cookieParser());
  testApp.use(express.json({ limit: '16kb' }));
  testApp.use(
    '/api/analytics',
    createAnalyticsRoutes({
      rateLimiter: createApiRateLimiter({ limit: 3, windowMs: 60_000 }),
      dbGuard: (_req, _res, next) => next(),
      authGuard: createAuthenticateMiddleware({ UserModel: mockUserModel }),
      controller,
    })
  );
  testApp.use(errorHandler);

  const { server, baseUrl } = await startTestServer(testApp);
  const tokenA = signAccessToken({ sub: userA._id, email: userA.email });

  try {
    // 1. Unauthenticated -> 401
    assert.equal((await fetch(`${baseUrl}/api/analytics`)).status, 401);

    // 2. Invalid query params -> 400 (note limit counts every request reaching router)
    const badRes = await fetch(`${baseUrl}/api/analytics?deadlineDays=91&extra=1`, {
      headers: { Cookie: `applytrack_token=${tokenA}` },
    });
    assert.equal(badRes.status, 400);

    // 3. Valid authenticated request -> 200 with real calculated overview (Bearer header path)
    const okRes = await fetch(`${baseUrl}/api/analytics?recentLimit=2`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(okRes.status, 200);
    const okJson = await okRes.json();
    assert.equal(okJson.success, true);
    assert.equal(okJson.data.overview.totalApplications, 1);
    assert.equal(okJson.data.overview.responseRate, 100);
    assert.equal(okJson.data.upcomingDeadlines.length, 1);

    // 4. Rate limiter exceeded on 4th request -> 429
    const limitedRes = await fetch(`${baseUrl}/api/analytics`, {
      headers: { Cookie: `applytrack_token=${tokenA}` },
    });
    assert.equal(limitedRes.status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = previousSecret;
    }
  }
});

test('Real app returns 503 for /api/analytics when DB is disconnected', async () => {
  const { server, baseUrl } = await startTestServer(app);
  try {
    const res = await fetch(`${baseUrl}/api/analytics`);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), {
      success: false,
      message: 'Database connection unavailable',
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
