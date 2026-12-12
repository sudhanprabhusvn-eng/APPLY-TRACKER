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
import Interview from '../src/models/Interview.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const hasLiveMongoConfig = Boolean(process.env.MONGODB_URI?.trim() && process.env.JWT_SECRET?.trim());
const requireLiveDb = process.env.REQUIRE_LIVE_DB_TESTS === 'true';

function utcMonthKey(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function daysFrom(base, days) {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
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
  'Live MongoDB Atlas integration: Dashboard analytics aggregation, rates, trends, deadlines, interviews, isolation, and zero-data user',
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
    await Promise.all([User.init(), Application.init(), Interview.init()]);

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Unauthenticated access rejected
      assert.equal((await fetch(`${baseUrl}/api/analytics`)).status, 401);

      const userA = await registerAndLoginUser(baseUrl, {
        name: 'Analytics User A',
        email: `applytrack.analytics.a.${suffix}@example.com`,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userA.userId);

      const userB = await registerAndLoginUser(baseUrl, {
        name: 'Analytics User B',
        email: `applytrack.analytics.b.${suffix}@example.com`,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userB.userId);

      const userC = await registerAndLoginUser(baseUrl, {
        name: 'Analytics Zero User C',
        email: `applytrack.analytics.c.${suffix}@example.com`,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userC.userId);

      // Anchor dates safely relative to current UTC clock
      const now = new Date();
      const twoMonthsAgoDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 15, 12, 0, 0)
      );
      const currentMonthDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Math.min(now.getUTCDate(), 28), 10, 0, 0)
      );
      const olderThanSixMonthsDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 7, 10, 12, 0, 0)
      );

      const tiedDeadline = daysFrom(now, 3);
      const laterDeadline = daysFrom(now, 6);
      const beyondWindowDeadline = daysFrom(now, 30);

      // 2. Seed User A across all 5 application statuses and all 4 job types
      const appA1 = await Application.create({
        userId: userA.userId,
        company: 'Alpha Systems',
        role: 'Backend Intern',
        jobType: 'Internship',
        status: 'Applied',
        applicationDate: twoMonthsAgoDate,
        deadline: laterDeadline, // upcoming (+6d)
      });
      const appA2 = await Application.create({
        userId: userA.userId,
        company: 'Beta Cloud',
        role: 'Fullstack Intern',
        jobType: 'Internship',
        status: 'Applied',
        applicationDate: twoMonthsAgoDate,
        deadline: daysFrom(now, -2), // overdue (-2d)
      });
      const appA3 = await Application.create({
        userId: userA.userId,
        company: 'Gamma Labs',
        role: 'SWE',
        jobType: 'Full-time',
        status: 'Shortlisted',
        applicationDate: currentMonthDate,
        deadline: tiedDeadline, // upcoming (+3d, tie #1)
      });
      const appA4 = await Application.create({
        userId: userA.userId,
        company: 'Delta Tech',
        role: 'UI Developer',
        jobType: 'Part-time',
        status: 'Interview',
        applicationDate: currentMonthDate,
        deadline: tiedDeadline, // upcoming (+3d, tie #2 -> sorts before appA3 by _id desc)
      });
      const appA5 = await Application.create({
        userId: userA.userId,
        company: 'Epsilon AI',
        role: 'Platform Contractor',
        jobType: 'Contract',
        status: 'Selected',
        applicationDate: currentMonthDate,
        deadline: daysFrom(now, 1), // Selected: excluded from upcoming & overdue
      });
      const appA6 = await Application.create({
        userId: userA.userId,
        company: 'Zeta Works',
        role: 'QA Engineer',
        jobType: 'Full-time',
        status: 'Rejected',
        applicationDate: olderThanSixMonthsDate, // outside 6-month trend window
        deadline: daysFrom(now, -5), // Rejected: excluded from overdue
      });
      const appA7 = await Application.create({
        userId: userA.userId,
        company: 'Eta Cloud',
        role: 'SRE Intern',
        jobType: 'Internship',
        status: 'Interview',
        applicationDate: currentMonthDate,
        deadline: beyondWindowDeadline, // beyond 14d window
      });

      // Seed User A across all 4 interview statuses and all 5 interview types
      const tiedInterviewDate = daysFrom(now, 2);
      const intA1 = await Interview.create({
        userId: userA.userId,
        applicationId: appA4._id,
        round: 'Tied Technical',
        interviewDate: tiedInterviewDate,
        interviewType: 'Video',
        status: 'Scheduled',
      });
      const intA2 = await Interview.create({
        userId: userA.userId,
        applicationId: appA7._id,
        round: 'Tied Rescheduled',
        interviewDate: tiedInterviewDate, // same date, higher _id -> sorts before intA1
        interviewType: 'Technical',
        status: 'Rescheduled',
      });
      await Interview.create({
        userId: userA.userId,
        applicationId: appA5._id,
        round: 'Completed HR',
        interviewDate: daysFrom(now, 1), // Completed -> not upcoming
        interviewType: 'HR',
        status: 'Completed',
      });
      await Interview.create({
        userId: userA.userId,
        applicationId: appA3._id,
        round: 'Cancelled Phone',
        interviewDate: daysFrom(now, 4), // Cancelled -> not upcoming
        interviewType: 'Phone',
        status: 'Cancelled',
      });
      await Interview.create({
        userId: userA.userId,
        applicationId: appA7._id,
        round: 'Far Onsite',
        interviewDate: daysFrom(now, 25), // beyond 14d window
        interviewType: 'Onsite',
        status: 'Scheduled',
      });

      // 3. Seed User B decoy records to verify strict isolation
      const appB1 = await Application.create({
        userId: userB.userId,
        company: 'User B Corp',
        role: 'Staff Engineer',
        jobType: 'Full-time',
        status: 'Selected',
        applicationDate: currentMonthDate,
        deadline: daysFrom(now, 2),
      });
      await Interview.create({
        userId: userB.userId,
        applicationId: appB1._id,
        round: 'User B Round',
        interviewDate: daysFrom(now, 2),
        interviewType: 'Onsite',
        status: 'Scheduled',
      });

      // 4. Invalid query parameters rejected -> 400
      assert.equal(
        (
          await fetch(`${baseUrl}/api/analytics?deadlineDays=0&unknown=1`, {
            headers: { Cookie: userA.cookie },
          })
        ).status,
        400
      );

      // 5. Verify User A full live aggregation payload
      const resA = await fetch(`${baseUrl}/api/analytics?deadlineDays=14&interviewDays=14&recentLimit=4&months=6`, {
        headers: { Cookie: userA.cookie },
      });
      assert.equal(resA.status, 200);
      const jsonA = await resA.json();
      assert.equal(jsonA.success, true);

      assert.deepEqual(jsonA.data.overview, {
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

      assert.deepEqual(jsonA.data.applications.byStatus, {
        Applied: 2,
        Shortlisted: 1,
        Interview: 2,
        Selected: 1,
        Rejected: 1,
      });
      assert.deepEqual(jsonA.data.applications.byJobType, {
        Internship: 3,
        'Full-time': 2,
        'Part-time': 1,
        Contract: 1,
      });

      // Verify monthlyTrend has 6 chronological UTC months and exact counts
      assert.equal(jsonA.data.applications.monthlyTrend.length, 6);
      const trendByMonth = Object.fromEntries(
        jsonA.data.applications.monthlyTrend.map((m) => [m.month, m.count])
      );
      assert.equal(trendByMonth[utcMonthKey(twoMonthsAgoDate)], 2);
      assert.equal(trendByMonth[utcMonthKey(currentMonthDate)], 4);
      const trendTotal = jsonA.data.applications.monthlyTrend.reduce(
        (sum, item) => sum + item.count,
        0
      );
      assert.equal(trendTotal, 6); // excludes olderThanSixMonthsDate

      assert.deepEqual(jsonA.data.interviews.byStatus, {
        Scheduled: 2,
        Completed: 1,
        Cancelled: 1,
        Rescheduled: 1,
      });
      assert.deepEqual(jsonA.data.interviews.byType, {
        Phone: 1,
        Video: 1,
        Onsite: 1,
        Technical: 1,
        HR: 1,
      });

      // Deterministic deadlines order: deadline asc, _id desc
      assert.deepEqual(
        jsonA.data.upcomingDeadlines.map((d) => d.id),
        [String(appA4._id), String(appA3._id), String(appA1._id)]
      );

      // Deterministic upcoming interviews order: interviewDate asc, _id desc + populated parent application summary
      assert.deepEqual(
        jsonA.data.upcomingInterviews.map((i) => i.id),
        [String(intA2._id), String(intA1._id)]
      );
      assert.equal(jsonA.data.upcomingInterviews[0].application.company, 'Eta Cloud');
      assert.equal(jsonA.data.upcomingInterviews[1].application.company, 'Delta Tech');

      // Recent applications limited to 4, createdAt desc (_id desc tie-break)
      assert.equal(jsonA.data.recentApplications.length, 4);
      assert.deepEqual(
        jsonA.data.recentApplications.map((a) => a.id),
        [String(appA7._id), String(appA6._id), String(appA5._id), String(appA4._id)]
      );
      for (const item of jsonA.data.recentApplications) {
        assert.notEqual(item.company, 'User B Corp');
      }

      // 6. Verify User B receives only User B statistics
      const resB = await fetch(`${baseUrl}/api/analytics`, {
        headers: { Cookie: userB.cookie },
      });
      assert.equal(resB.status, 200);
      const jsonB = await resB.json();
      assert.equal(jsonB.data.overview.totalApplications, 1);
      assert.equal(jsonB.data.overview.totalInterviews, 1);
      assert.equal(jsonB.data.overview.selectionRate, 100);
      assert.equal(jsonB.data.recentApplications[0].company, 'User B Corp');

      // 7. Verify zero-data User C returns full zero-filled shape without NaN
      const resC = await fetch(`${baseUrl}/api/analytics?months=3`, {
        headers: { Cookie: userC.cookie },
      });
      assert.equal(resC.status, 200);
      const jsonC = await resC.json();
      assert.deepEqual(jsonC.data.overview, {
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
      assert.equal(jsonC.data.applications.monthlyTrend.length, 3);
      assert.deepEqual(jsonC.data.upcomingDeadlines, []);
      assert.deepEqual(jsonC.data.upcomingInterviews, []);
      assert.deepEqual(jsonC.data.recentApplications, []);
    } finally {
      if (createdUserIds.length > 0) {
        await Interview.deleteMany({ userId: { $in: createdUserIds } });
        await Application.deleteMany({ userId: { $in: createdUserIds } });
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
      await new Promise((resolve) => server.close(resolve));
      await disconnectDatabase();
    }
  }
);
