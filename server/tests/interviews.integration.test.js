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
import { deleteApplication } from '../src/services/applicationService.js';
import { createInterview, updateInterview } from '../src/services/interviewService.js';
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
  'Live MongoDB Atlas integration: Interview CRUD, filtering, timeframe sorting, pagination, user isolation, and 20x concurrency',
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
    const emailA = `applytrack.int.a.${suffix}@example.com`;
    const emailB = `applytrack.int.b.${suffix}@example.com`;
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
      assert.equal((await fetch(`${baseUrl}/api/interviews`)).status, 401);

      const userA = await registerAndLoginUser(baseUrl, {
        name: 'Interview User A',
        email: emailA,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userA.userId);

      const userB = await registerAndLoginUser(baseUrl, {
        name: 'Interview User B',
        email: emailB,
        password: 'StrongPassword123',
      });
      createdUserIds.push(userB.userId);

      // 2. Create two applications for User A and one for User B
      const appA1Res = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          company: 'Frigga Cloud',
          role: 'Software Developer Intern',
          jobType: 'Internship',
          status: 'Interview',
        }),
      });
      assert.equal(appA1Res.status, 201);
      const appA1Id = (await appA1Res.json()).data.application.id;

      const appA2Res = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          company: 'Nimbus Tech',
          role: 'Backend Engineer',
          jobType: 'Full-time',
          status: 'Interview',
        }),
      });
      assert.equal(appA2Res.status, 201);
      const appA2Id = (await appA2Res.json()).data.application.id;

      const appB1Res = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userB.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          company: 'Other Corp',
          role: 'QA Intern',
          jobType: 'Internship',
        }),
      });
      assert.equal(appB1Res.status, 201);
      const appB1Id = (await appB1Res.json()).data.application.id;

      // 3. Cross-user & nonexistent application association rejected -> 404
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: userA.cookie,
              Origin: 'http://localhost:5173',
            },
            body: JSON.stringify({
              applicationId: appB1Id,
              round: 'Cross-user Attempt',
              interviewDate: '2030-01-15T10:00:00Z',
            }),
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: userA.cookie,
              Origin: 'http://localhost:5173',
            },
            body: JSON.stringify({
              applicationId: '65f100000000000000009999',
              round: 'Missing App',
              interviewDate: '2030-01-15T10:00:00Z',
            }),
          })
        ).status,
        404
      );

      // 4. Create 4 interviews for User A (1 past + 3 upcoming) & 1 for User B
      const seedInterviews = [
        {
          applicationId: appA1Id,
          round: 'HR Screening',
          interviewDate: '2020-05-01T09:00:00Z',
          interviewType: 'Phone',
          status: 'Completed',
          notes: 'Initial phone call',
        },
        {
          applicationId: appA1Id,
          round: 'Technical Round 1',
          interviewDate: '2030-01-10T10:00:00Z',
          interviewType: 'Technical',
          meetingLink: 'https://meet.example.com/tech1',
          status: 'Scheduled',
          notes: 'Node.js & MongoDB deep dive',
        },
        {
          applicationId: appA1Id,
          round: 'Architecture Review',
          interviewDate: '2030-02-01T14:00:00Z',
          interviewType: 'Video',
          status: 'Rescheduled',
          notes: 'Moved to February',
        },
        {
          applicationId: appA2Id,
          round: 'Onsite Final',
          interviewDate: '2030-01-20T11:00:00Z',
          interviewType: 'Onsite',
          status: 'Scheduled',
        },
      ];

      const createdInterviewIds = [];
      for (const payload of seedInterviews) {
        const res = await fetch(`${baseUrl}/api/interviews`, {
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
        assert.equal(json.data.interview.userId, userA.userId);
        createdInterviewIds.push(json.data.interview.id);
      }

      const userBIntRes = await fetch(`${baseUrl}/api/interviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userB.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          applicationId: appB1Id,
          round: 'User B Screening',
          interviewDate: '2030-01-12T10:00:00Z',
        }),
      });
      assert.equal(userBIntRes.status, 201);

      // 5. Invalid ObjectId, invalid interviewDates ("0", "2026-02-30", null), and invalid query params
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews/not-an-id`, {
            headers: { Cookie: userA.cookie },
          })
        ).status,
        400
      );
      for (const badDate of [null, '', 0, '0', '2026-02-30']) {
        assert.equal(
          (
            await fetch(`${baseUrl}/api/interviews`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Cookie: userA.cookie,
                Origin: 'http://localhost:5173',
              },
              body: JSON.stringify({
                applicationId: appA1Id,
                round: 'Bad Date',
                interviewDate: badDate,
              }),
            })
          ).status,
          400
        );
      }
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews?timeframe=future&page=0`, {
            headers: { Cookie: userA.cookie },
          })
        ).status,
        400
      );

      // 6. Timeframe filtering (upcoming sorted soonest first; past sorted desc) & pagination
      const upcomingRes = await fetch(
        `${baseUrl}/api/interviews?timeframe=upcoming&page=1&limit=2`,
        { headers: { Cookie: userA.cookie } }
      );
      assert.equal(upcomingRes.status, 200);
      const upcomingJson = await upcomingRes.json();
      assert.deepEqual(
        upcomingJson.data.interviews.map((i) => i.round),
        ['Technical Round 1', 'Onsite Final']
      );
      assert.equal(upcomingJson.data.pagination.total, 3);
      assert.equal(upcomingJson.data.pagination.totalPages, 2);
      assert.equal(upcomingJson.data.pagination.hasNextPage, true);
      assert.equal(upcomingJson.data.interviews[0].application.company, 'Frigga Cloud');

      const pastRes = await fetch(`${baseUrl}/api/interviews?timeframe=past`, {
        headers: { Cookie: userA.cookie },
      });
      const pastJson = await pastRes.json();
      assert.deepEqual(
        pastJson.data.interviews.map((i) => i.round),
        ['HR Screening']
      );

      // 7. Filter by status, applicationId, and search
      const statusRes = await fetch(
        `${baseUrl}/api/interviews?status=Rescheduled&applicationId=${appA1Id}`,
        { headers: { Cookie: userA.cookie } }
      );
      const statusJson = await statusRes.json();
      assert.equal(statusJson.data.interviews.length, 1);
      assert.equal(statusJson.data.interviews[0].round, 'Architecture Review');

      const searchRes = await fetch(`${baseUrl}/api/interviews?search=MongoDB`, {
        headers: { Cookie: userA.cookie },
      });
      const searchJson = await searchRes.json();
      assert.equal(searchJson.data.interviews.length, 1);
      assert.equal(searchJson.data.interviews[0].round, 'Technical Round 1');

      // 8. Individual get & cross-user ownership isolation
      const targetInterviewId = createdInterviewIds[1];
      const getOneRes = await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
        headers: { Cookie: userA.cookie },
      });
      assert.equal(getOneRes.status, 200);
      assert.equal((await getOneRes.json()).data.interview.application.company, 'Frigga Cloud');

      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
            headers: { Cookie: userB.cookie },
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: userB.cookie,
              Origin: 'http://localhost:5173',
            },
            body: JSON.stringify({ status: 'Cancelled' }),
          })
        ).status,
        404
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
            method: 'DELETE',
            headers: { Cookie: userB.cookie, Origin: 'http://localhost:5173' },
          })
        ).status,
        404
      );

      // 9. Update interview (empty PATCH->400, bad dates->400, timezone offset, reassignment) & delete single interview
      const appA2Before = await Application.findById(appA2Id);

      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: userA.cookie,
              Origin: 'http://localhost:5173',
            },
            body: JSON.stringify({}),
          })
        ).status,
        400
      );

      for (const badPatchDate of [null, '', 0, '0', '2026-02-30']) {
        assert.equal(
          (
            await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
              method: 'PATCH',
              headers: {
                'Content-Type': 'application/json',
                Cookie: userA.cookie,
                Origin: 'http://localhost:5173',
              },
              body: JSON.stringify({ interviewDate: badPatchDate }),
            })
          ).status,
          400
        );
      }

      // Cross-user reassignment returns 404
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Cookie: userA.cookie,
              Origin: 'http://localhost:5173',
            },
            body: JSON.stringify({ applicationId: appB1Id }),
          })
        ).status,
        404
      );

      // Reassign targetInterviewId temporarily to appA2 with timezone offset, then reassign back to appA1
      const reassignRes = await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          applicationId: appA2Id,
          interviewDate: '2026-12-20T10:30:00+05:30',
        }),
      });
      assert.equal(reassignRes.status, 200);
      const reassignJson = await reassignRes.json();
      assert.equal(reassignJson.data.interview.applicationId, appA2Id);
      assert.equal(reassignJson.data.interview.application.company, 'Nimbus Tech');
      assert.equal(reassignJson.data.interview.interviewDate, '2026-12-20T05:00:00.000Z');

      const appA2After = await Application.findById(appA2Id);
      assert.equal(appA2After.updatedAt.getTime(), appA2Before.updatedAt.getTime());

      const getReassignedRes = await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
        headers: { Cookie: userA.cookie },
      });
      assert.equal(getReassignedRes.status, 200);
      assert.equal((await getReassignedRes.json()).data.interview.applicationId, appA2Id);

      const patchRes = await fetch(`${baseUrl}/api/interviews/${targetInterviewId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          applicationId: appA1Id,
          interviewDate: '2030-01-10T10:00:00Z',
          status: 'Completed',
          notes: 'Went well',
        }),
      });
      assert.equal(patchRes.status, 200);
      const patchJson = await patchRes.json();
      assert.equal(patchJson.data.interview.status, 'Completed');
      assert.equal(patchJson.data.interview.notes, 'Went well');
      assert.equal(patchJson.data.interview.round, 'Technical Round 1');

      // Delete appA2's interview directly
      const deleteIntRes = await fetch(
        `${baseUrl}/api/interviews/${createdInterviewIds[3]}`,
        {
          method: 'DELETE',
          headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
        }
      );
      assert.equal(deleteIntRes.status, 200);
      assert.equal(
        (
          await fetch(`${baseUrl}/api/interviews/${createdInterviewIds[3]}`, {
            headers: { Cookie: userA.cookie },
          })
        ).status,
        404
      );

      // 10. Live MongoDB Atlas transaction rollback when cascade delete fails
      await assert.rejects(
        () =>
          deleteApplication(userA.userId, appA1Id, {
            ApplicationModel: Application,
            InterviewModel: {
              async deleteMany() {
                throw new Error('Simulated Atlas cascade failure');
              },
            },
          }),
        /Simulated Atlas cascade failure/
      );
      assert.ok(await Application.findById(appA1Id), 'Application must remain after rollback');
      assert.equal(await Interview.countDocuments({ applicationId: appA1Id }), 3);

      // 11. Cascade delete: deleting appA1 removes its 3 interviews without touching User B's interview
      const deleteAppRes = await fetch(`${baseUrl}/api/applications/${appA1Id}`, {
        method: 'DELETE',
        headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
      });
      assert.equal(deleteAppRes.status, 200);
      const deleteAppJson = await deleteAppRes.json();
      assert.equal(deleteAppJson.data.deletedInterviewsCount, 3);
      assert.equal(await Interview.countDocuments({ applicationId: appA1Id }), 0);

      // 12. Live concurrency invariant: concurrent createInterview vs deleteApplication(appA2) leaves zero orphans
      const [concurrentCreate, concurrentDelete] = await Promise.all([
        fetch(`${baseUrl}/api/interviews`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: userA.cookie,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({
            applicationId: appA2Id,
            round: 'Concurrent Round',
            interviewDate: '2030-03-01T10:00:00Z',
          }),
        }),
        fetch(`${baseUrl}/api/applications/${appA2Id}`, {
          method: 'DELETE',
          headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
        }),
      ]);
      assert.ok([200, 409].includes(concurrentDelete.status));
      assert.ok([201, 404, 409].includes(concurrentCreate.status));
      const concurrentCreateJson =
        concurrentCreate.status === 201 ? await concurrentCreate.json() : null;

      if (concurrentDelete.status === 200) {
        assert.equal(await Application.findById(appA2Id), null);
        assert.equal(await Interview.countDocuments({ applicationId: appA2Id }), 0);
        if (concurrentCreateJson) {
          assert.equal(
            await Interview.findById(concurrentCreateJson.data.interview.id),
            null
          );
        }
      } else {
        assert.ok(await Application.findById(appA2Id));
        if (concurrentCreateJson) {
          assert.equal(concurrentCreateJson.data.interview.applicationId, appA2Id);
          const persisted = await Interview.findById(concurrentCreateJson.data.interview.id);
          assert.ok(persisted);
          assert.equal(String(persisted.applicationId), appA2Id);
        } else {
          assert.equal(concurrentCreate.status, 409);
          assert.equal(await Interview.countDocuments({ applicationId: appA2Id }), 0);
        }
        const cleanupDelete = await fetch(`${baseUrl}/api/applications/${appA2Id}`, {
          method: 'DELETE',
          headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
        });
        assert.equal(cleanupDelete.status, 200);
        assert.equal(await Application.findById(appA2Id), null);
        assert.equal(await Interview.countDocuments({ applicationId: appA2Id }), 0);
      }

      // 13. Live concurrency invariant: concurrent PATCH reassignment vs deleteApplication(appA3) leaves zero orphans
      const appA3Res = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          company: 'Concurrent Target',
          role: 'Intern',
          jobType: 'Internship',
        }),
      });
      assert.equal(appA3Res.status, 201);
      const appA3Id = (await appA3Res.json()).data.application.id;

      const appA4Res = await fetch(`${baseUrl}/api/applications`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          company: 'Concurrent Source',
          role: 'Intern',
          jobType: 'Internship',
        }),
      });
      assert.equal(appA4Res.status, 201);
      const appA4Id = (await appA4Res.json()).data.application.id;

      const movableIntRes = await fetch(`${baseUrl}/api/interviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: userA.cookie,
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          applicationId: appA4Id,
          round: 'Movable Round',
          interviewDate: '2030-04-01T10:00:00Z',
        }),
      });
      assert.equal(movableIntRes.status, 201);
      const movableIntId = (await movableIntRes.json()).data.interview.id;

      const [concurrentReassign, concurrentDeleteTarget] = await Promise.all([
        fetch(`${baseUrl}/api/interviews/${movableIntId}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: userA.cookie,
            Origin: 'http://localhost:5173',
          },
          body: JSON.stringify({ applicationId: appA3Id }),
        }),
        fetch(`${baseUrl}/api/applications/${appA3Id}`, {
          method: 'DELETE',
          headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
        }),
      ]);
      assert.ok([200, 409].includes(concurrentDeleteTarget.status));
      assert.ok([200, 404, 409].includes(concurrentReassign.status));
      const concurrentReassignJson =
        concurrentReassign.status === 200 ? await concurrentReassign.json() : null;

      if (concurrentDeleteTarget.status === 200) {
        assert.equal(await Application.findById(appA3Id), null);
        assert.equal(await Interview.countDocuments({ applicationId: appA3Id }), 0);
        const persistedMovable = await Interview.findById(movableIntId);
        if (concurrentReassignJson) {
          assert.equal(concurrentReassignJson.data.interview.applicationId, appA3Id);
          assert.equal(persistedMovable, null);
        } else {
          assert.ok(persistedMovable);
          assert.equal(String(persistedMovable.applicationId), appA4Id);
        }
      } else {
        assert.ok(await Application.findById(appA3Id));
        const persistedMovable = await Interview.findById(movableIntId);
        assert.ok(persistedMovable);
        if (concurrentReassignJson) {
          assert.equal(concurrentReassignJson.data.interview.applicationId, appA3Id);
          assert.equal(String(persistedMovable.applicationId), appA3Id);
        } else {
          assert.equal(concurrentReassign.status, 409);
          assert.equal(String(persistedMovable.applicationId), appA4Id);
        }
        const cleanupTargetDelete = await fetch(`${baseUrl}/api/applications/${appA3Id}`, {
          method: 'DELETE',
          headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
        });
        assert.equal(cleanupTargetDelete.status, 200);
        assert.equal(await Application.findById(appA3Id), null);
        assert.equal(await Interview.countDocuments({ applicationId: appA3Id }), 0);
      }

      // Clean up movable interview / source application
      await fetch(`${baseUrl}/api/applications/${appA4Id}`, {
        method: 'DELETE',
        headers: { Cookie: userA.cookie, Origin: 'http://localhost:5173' },
      });

      // 14. 20x repeated live Atlas concurrency stress: createInterview vs deleteApplication
      for (let i = 0; i < 20; i += 1) {
        const tempApp = await Application.create({
          userId: userA.userId,
          company: `StressCreate-${i}`,
          role: 'Intern',
          jobType: 'Internship',
        });
        const tempAppId = String(tempApp._id);

        const [createOutcome, deleteOutcome] = await Promise.allSettled([
          createInterview(userA.userId, {
            applicationId: tempAppId,
            round: `Stress Round ${i}`,
            interviewDate: new Date('2030-05-01T10:00:00Z'),
            interviewType: 'Video',
            status: 'Scheduled',
          }),
          deleteApplication(userA.userId, tempAppId),
        ]);

        if (deleteOutcome.status === 'fulfilled') {
          assert.equal(await Application.findById(tempAppId), null);
          assert.equal(await Interview.countDocuments({ applicationId: tempAppId }), 0);
          if (createOutcome.status === 'fulfilled') {
            assert.equal(createOutcome.value.interview.applicationId, tempAppId);
            assert.equal(await Interview.findById(createOutcome.value.interview.id), null);
          } else {
            assert.ok([404, 409].includes(createOutcome.reason?.statusCode));
          }
        } else {
          assert.equal(deleteOutcome.reason?.statusCode, 409);
          assert.ok(await Application.findById(tempAppId));
          if (createOutcome.status === 'fulfilled') {
            assert.equal(createOutcome.value.interview.applicationId, tempAppId);
            const persisted = await Interview.findById(createOutcome.value.interview.id);
            assert.ok(persisted);
            assert.equal(String(persisted.applicationId), tempAppId);
          } else {
            assert.equal(createOutcome.reason?.statusCode, 409);
            assert.equal(await Interview.countDocuments({ applicationId: tempAppId }), 0);
          }
          await deleteApplication(userA.userId, tempAppId);
          assert.equal(await Application.findById(tempAppId), null);
          assert.equal(await Interview.countDocuments({ applicationId: tempAppId }), 0);
        }
      }

      // 15. 20x repeated live Atlas concurrency stress: updateInterview reassignment vs deleteApplication
      for (let i = 0; i < 20; i += 1) {
        const [sourceApp, targetApp] = await Promise.all([
          Application.create({
            userId: userA.userId,
            company: `StressSource-${i}`,
            role: 'Intern',
            jobType: 'Internship',
          }),
          Application.create({
            userId: userA.userId,
            company: `StressTarget-${i}`,
            role: 'Intern',
            jobType: 'Internship',
          }),
        ]);
        const sourceId = String(sourceApp._id);
        const targetId = String(targetApp._id);

        const created = await createInterview(userA.userId, {
          applicationId: sourceId,
          round: `Movable Stress ${i}`,
          interviewDate: new Date('2030-06-01T10:00:00Z'),
          interviewType: 'Technical',
          status: 'Scheduled',
        });

        const [reassignOutcome, deleteTargetOutcome] = await Promise.allSettled([
          updateInterview(userA.userId, created.interview.id, { applicationId: targetId }),
          deleteApplication(userA.userId, targetId),
        ]);

        if (deleteTargetOutcome.status === 'fulfilled') {
          assert.equal(await Application.findById(targetId), null);
          assert.equal(await Interview.countDocuments({ applicationId: targetId }), 0);
          const persistedInterview = await Interview.findById(created.interview.id);
          if (reassignOutcome.status === 'fulfilled') {
            assert.equal(reassignOutcome.value.interview.applicationId, targetId);
            assert.equal(persistedInterview, null);
          } else {
            assert.ok([404, 409].includes(reassignOutcome.reason?.statusCode));
            assert.ok(persistedInterview);
            assert.equal(String(persistedInterview.applicationId), sourceId);
          }
        } else {
          assert.equal(deleteTargetOutcome.reason?.statusCode, 409);
          assert.ok(await Application.findById(targetId));
          const persistedInterview = await Interview.findById(created.interview.id);
          assert.ok(persistedInterview);
          if (reassignOutcome.status === 'fulfilled') {
            assert.equal(reassignOutcome.value.interview.applicationId, targetId);
            assert.equal(String(persistedInterview.applicationId), targetId);
          } else {
            assert.equal(reassignOutcome.reason?.statusCode, 409);
            assert.equal(String(persistedInterview.applicationId), sourceId);
          }
          await deleteApplication(userA.userId, targetId);
          assert.equal(await Application.findById(targetId), null);
          assert.equal(await Interview.countDocuments({ applicationId: targetId }), 0);
        }

        await deleteApplication(userA.userId, sourceId);
        assert.equal(await Interview.countDocuments({ applicationId: sourceId }), 0);
        assert.equal(await Interview.findById(created.interview.id), null);
      }

      const remainingARes = await fetch(`${baseUrl}/api/interviews`, {
        headers: { Cookie: userA.cookie },
      });
      assert.equal((await remainingARes.json()).data.interviews.length, 0);

      const remainingBRes = await fetch(`${baseUrl}/api/interviews`, {
        headers: { Cookie: userB.cookie },
      });
      assert.equal((await remainingBRes.json()).data.interviews.length, 1);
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
