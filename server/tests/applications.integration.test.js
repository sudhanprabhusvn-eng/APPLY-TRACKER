import 'dotenv/config';
import assert from 'node:assert/strict';
import test from 'node:test';
import app from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import Application from '../src/models/Application.js';
import User from '../src/models/User.js';
import { AUTH_COOKIE_NAME } from '../src/utils/cookies.js';

const hasLiveMongoConfig = Boolean(process.env.MONGODB_URI?.trim() && process.env.JWT_SECRET?.trim());
const requireLiveDb = process.env.REQUIRE_LIVE_DB_TESTS === 'true';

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
  'Live MongoDB Atlas integration: Application CRUD, search, filtering, pagination, sorting, date validation, and user isolation',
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
    const emailA = `applytrack.app.a.${suffix}@example.com`;
    const emailB = `applytrack.app.b.${suffix}@example.com`;
    const createdUserIds = [];

    await connectDatabase(process.env.MONGODB_URI);
    await Promise.all([User.init(), Application.init()]);

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const { port } = server.address();
      const baseUrl = `http://127.0.0.1:${port}`;

      // 1. Unauthenticated requests rejected
      const unauthGet = await fetch(`${baseUrl}/api/applications`);
      assert.equal(unauthGet.status, 401);

      const userA = await registerAndLoginUser(baseUrl, {
        name: 'Applicant One',
        email: emailA,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userA.userId);

      const userB = await registerAndLoginUser(baseUrl, {
        name: 'Applicant Two',
        email: emailB,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userB.userId);

      // 2. Reject mass assignment & null/garbage date coercion
      const massAssignRes = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          company: 'Blocked Corp',
          role: 'Engineer',
          jobType: 'Full-time',
          userId: userB.userId,
        }),
      });
      assert.equal(massAssignRes.status, 400);

      const nullDateRes = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          company: 'Blocked Corp',
          role: 'Engineer',
          jobType: 'Full-time',
          applicationDate: null,
        }),
      });
      assert.equal(nullDateRes.status, 400);

      // 3. Create 4 applications as User A
      const seedPayloads = [
        {
          company: 'Frigga Cloud',
          role: 'Software Developer Intern',
          jobType: 'Internship',
          location: 'Remote',
          jobUrl: 'https://friggacloud.example.com/intern',
          status: 'Interview',
          applicationDate: '2026-12-01',
          deadline: '2026-12-20',
          notes: 'Assessment phase',
        },
        {
          company: 'Apex C++ Systems',
          role: 'Backend Node Engineer',
          jobType: 'Full-time',
          location: 'Bengaluru',
          status: 'Applied',
          applicationDate: '2026-12-02',
        },
        {
          company: 'CloudScale',
          role: 'Backend Platform Intern',
          jobType: 'Internship',
          status: 'Shortlisted',
          applicationDate: '2026-12-03',
        },
        {
          company: 'Delta Works',
          role: 'Frontend Contractor',
          jobType: 'Contract',
          status: 'Selected',
          applicationDate: '2026-12-04',
        },
      ];

      const createdIds = [];
      for (const payload of seedPayloads) {
        const res = await fetch(`${baseUrl}/api/applications`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: userA.cookie,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 201);
        const json = await res.json();
        assert.equal(json.data.application.userId, userA.userId);
        createdIds.push(json.data.application.id);
      }

      // 4. Invalid ObjectId & invalid query parameters return 400
      assert.equal(
        (
          await fetch(`${baseUrl}/api/applications/invalid-object-id`, {
            headers: { Cookie: userA.cookie },
          })
        ).status,
        400
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/applications?page=0&limit=101`, {
            headers: { Cookie: userA.cookie },
          })
        ).status,
        400
      );

      // 5. Search by company, role, and literal regex characters ("C++")
      const searchCompanyRes = await fetch(`${baseUrl}/api/applications?search=frigga`, {
        headers: { Cookie: userA.cookie },
      });
      assert.equal(searchCompanyRes.status, 200);
      const searchCompanyJson = await searchCompanyRes.json();
      assert.equal(searchCompanyJson.data.applications.length, 1);
      assert.equal(searchCompanyJson.data.applications[0].company, 'Frigga Cloud');

      const regexLiteralRes = await fetch(
        `${baseUrl}/api/applications?search=${encodeURIComponent('C++')}`,
        { headers: { Cookie: userA.cookie } }
      );
      assert.equal(regexLiteralRes.status, 200);
      const regexLiteralJson = await regexLiteralRes.json();
      assert.equal(regexLiteralJson.data.applications.length, 1);
      assert.equal(regexLiteralJson.data.applications[0].company, 'Apex C++ Systems');

      const searchRoleRes = await fetch(`${baseUrl}/api/applications?search=backend`, {
        headers: { Cookie: userA.cookie },
      });
      const searchRoleJson = await searchRoleRes.json();
      assert.equal(searchRoleJson.data.applications.length, 2);

      // 6. Filter by status and jobType
      const filterRes = await fetch(
        `${baseUrl}/api/applications?status=Shortlisted&jobType=Internship`,
        { headers: { Cookie: userA.cookie } }
      );
      const filterJson = await filterRes.json();
      assert.equal(filterJson.data.applications.length, 1);
      assert.equal(filterJson.data.applications[0].company, 'CloudScale');

      // 7. Pagination & Sorting (company asc + applicationDate desc)
      const page1Res = await fetch(
        `${baseUrl}/api/applications?sortBy=company&sortOrder=asc&page=1&limit=2`,
        { headers: { Cookie: userA.cookie } }
      );
      const page1Json = await page1Res.json();
      assert.equal(page1Json.data.applications.length, 2);
      assert.equal(page1Json.data.applications[0].company, 'Apex C++ Systems');
      assert.equal(page1Json.data.applications[1].company, 'CloudScale');
      assert.equal(page1Json.data.pagination.total, 4);
      assert.equal(page1Json.data.pagination.totalPages, 2);
      assert.equal(page1Json.data.pagination.hasNextPage, true);
      assert.equal(page1Json.data.pagination.hasPrevPage, false);

      const dateDescRes = await fetch(
        `${baseUrl}/api/applications?sortBy=applicationDate&sortOrder=desc`,
        { headers: { Cookie: userA.cookie } }
      );
      const dateDescJson = await dateDescRes.json();
      assert.deepEqual(
        dateDescJson.data.applications.map((a) => a.company),
        ['Delta Works', 'CloudScale', 'Apex C++ Systems', 'Frigga Cloud']
      );

      // 8. Individual get & PUT removal check
      const targetId = createdIds[0];
      const getOneRes = await fetch(`${baseUrl}/api/applications/${targetId}`, {
        headers: { Cookie: userA.cookie },
      });
      assert.equal(getOneRes.status, 200);

      const putRes = await fetch(`${baseUrl}/api/applications/${targetId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({ status: 'Selected' }),
      });
      assert.equal(putRes.status, 404);

      // 9. Strict user ownership isolation (User B sees 0 records and gets 404 on User A IDs)
      const listBRes = await fetch(`${baseUrl}/api/applications`, {
        headers: { Cookie: userB.cookie },
      });
      const listBJson = await listBRes.json();
      assert.equal(listBJson.data.applications.length, 0);

      assert.equal(
        (
          await fetch(`${baseUrl}/api/applications/${targetId}`, {
            headers: { Cookie: userB.cookie },
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/applications/${targetId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: userB.cookie,
              Origin: 'http://localhost:5173',
            },
            body: JSON.stringify({ status: 'Rejected' }),
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/applications/${targetId}`, {
            method: 'DELETE',
            headers: { Cookie: userB.cookie, Origin: 'http://localhost:5173' },
          })
        ).status,
        404
      );

      // 10. Empty PATCH rejected (400); valid PATCH updates & clears deadline via null
      const emptyPatchRes = await fetch(`${baseUrl}/api/applications/${targetId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({}),
      });
      assert.equal(emptyPatchRes.status, 400);

      const updateRes = await fetch(`${baseUrl}/api/applications/${targetId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({ status: 'Selected', deadline: null, notes: 'Offer received' }),
      });
      assert.equal(updateRes.status, 200);
      const updateJson = await updateRes.json();
      assert.equal(updateJson.data.application.status, 'Selected');
      assert.equal(updateJson.data.application.deadline, null);
      assert.equal(updateJson.data.application.notes, 'Offer received');
      assert.equal(updateJson.data.application.company, 'Frigga Cloud');
      assert.equal(updateJson.data.application.role, 'Software Developer Intern');
      assert.equal(updateJson.data.application.jobType, 'Internship');
      assert.equal(updateJson.data.application.location, 'Remote');
      assert.equal(
        updateJson.data.application.jobUrl,
        'https://friggacloud.example.com/intern'
      );

      // 11. Delete as User A & verify gone
      const deleteRes = await fetch(`${baseUrl}/api/applications/${targetId}`, {
        method: 'DELETE',
        headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
      });
      assert.equal(deleteRes.status, 200);

      const afterDeleteRes = await fetch(`${baseUrl}/api/applications/${targetId}`, {
        headers: { Cookie: userA.cookie },
      });
      assert.equal(afterDeleteRes.status, 404);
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
