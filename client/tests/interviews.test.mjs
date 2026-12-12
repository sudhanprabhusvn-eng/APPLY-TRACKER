import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '../src/services/api.js';
import interviewService from '../src/services/interviewService.js';
import { validateInterviewForm } from '../src/utils/interviewValidation.js';
import { ApiError } from '../src/utils/apiError.js';
import { loadClientTestBundle } from './testBundleHelper.mjs';

const { mod: bundle, cleanup } = await loadClientTestBundle(
  'applytrack-interviews-test-bundle',
  `
    export { InterviewsPage } from './src/pages/interviews/InterviewsPage.jsx';
    export { InterviewFormModal } from './src/components/interviews/InterviewFormModal.jsx';
    export { InterviewDetailModal } from './src/components/interviews/InterviewDetailModal.jsx';
  `
);

const { InterviewsPage, InterviewFormModal, InterviewDetailModal } = bundle;

after(cleanup);

test('interviewService list, create, update, delete, and 404/ownership errors follow backend contract', async () => {
  const origAdapter = apiClient.defaults.adapter;
  try {
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/interviews' && config.method === 'get') {
        assert.deepEqual(config.params, {
          timeframe: 'upcoming',
          status: 'Scheduled',
          page: 1,
          limit: 10,
        });
        return {
          status: 200,
          statusText: '200',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            data: {
              interviews: [{ id: 'int-1', round: 'Tech Screen', status: 'Scheduled' }],
              pagination: { total: 1, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false },
            },
          },
        };
      }
      if (config.url === '/interviews' && config.method === 'post') {
        return {
          status: 201,
          statusText: '201',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Interview created successfully',
            data: { interview: { id: 'int-2', round: 'System Design' } },
          },
        };
      }
      if (config.url === '/interviews/int-2' && config.method === 'patch') {
        return {
          status: 200,
          statusText: '200',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Interview updated successfully',
            data: { interview: { id: 'int-2', status: 'Completed' } },
          },
        };
      }
      if (config.url === '/interviews/int-2' && config.method === 'delete') {
        return {
          status: 200,
          statusText: '200',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Interview deleted successfully',
            data: { deletedId: 'int-2' },
          },
        };
      }
      const err = new Error('Not found');
      err.config = config;
      err.request = {};
      err.response = {
        status: 404,
        statusText: '404',
        headers: {},
        config,
        data: { success: false, message: 'Interview not found' },
      };
      throw err;
    };

    const list = await interviewService.listInterviews({
      timeframe: 'upcoming',
      status: 'Scheduled',
      page: 1,
      limit: 10,
    });
    assert.equal(list.interviews.length, 1);

    const created = await interviewService.createInterview({
      applicationId: '507f1f77bcf86cd799439011',
      round: 'System Design',
      interviewDate: '2026-12-20T10:00:00.000Z',
    });
    assert.equal(created.interview.id, 'int-2');

    const updated = await interviewService.updateInterview('int-2', { status: 'Completed' });
    assert.equal(updated.interview.status, 'Completed');

    const deleted = await interviewService.deleteInterview('int-2');
    assert.equal(deleted.deletedId, 'int-2');

    await assert.rejects(
      () => interviewService.getInterviewById('507f1f77bcf86cd799439099'),
      (err) => err instanceof ApiError && err.status === 404
    );
  } finally {
    apiClient.defaults.adapter = origAdapter;
  }
});

test('validateInterviewForm validates applicationId, round, date, time, URL, and builds ISO timestamp', () => {
  const invalid = validateInterviewForm({
    applicationId: 'bad-id',
    round: '',
    date: '2026-02-30',
    time: '99:99',
    meetingLink: 'ftp://invalid.link',
  });
  assert.equal(invalid.isValid, false);
  assert.equal(invalid.errors.applicationId, 'Invalid application ID format');
  assert.equal(invalid.errors.round, 'Interview round is required');
  assert.equal(invalid.errors.date, 'Invalid date format');
  assert.equal(invalid.errors.time, 'Please select a valid time (HH:MM)');
  assert.equal(invalid.errors.meetingLink, 'Meeting link must be a valid http or https URL');

  const valid = validateInterviewForm({
    applicationId: '507f1f77bcf86cd799439011',
    round: '  Final Panel  ',
    date: '2026-12-22',
    time: '14:30',
    interviewType: 'Video',
    status: 'Scheduled',
    meetingLink: 'https://meet.google.com/xyz-abcd-efg',
    notes: 'Prepare architecture questions',
  });
  assert.equal(valid.isValid, true);
  assert.equal(valid.payload.round, 'Final Panel');
  assert.match(valid.payload.interviewDate, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
});

test('Interview UI renders listing skeletons, modals, and details cleanly', () => {
  const pageHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(InterviewsPage))
  );
  assert.match(pageHtml, /Schedule Interview/);
  assert.match(pageHtml, /Loading records/);

  const modalHtml = renderToStaticMarkup(
    React.createElement(InterviewFormModal, {
      isOpen: true,
      applications: [
        { id: '507f1f77bcf86cd799439011', company: 'Frigga Cloud', role: 'Intern', status: 'Interview' },
      ],
    })
  );
  assert.match(modalHtml, /Frigga Cloud/);
  assert.match(modalHtml, /Related Application/);

  const detailHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(InterviewDetailModal, {
        interview: {
          id: 'int-1',
          applicationId: '507f1f77bcf86cd799439011',
          round: 'Technical Screen',
          interviewType: 'Video',
          status: 'Scheduled',
          interviewDate: '2026-12-20T10:00:00.000Z',
          meetingLink: 'https://meet.google.com/abc',
          notes: 'Review REST APIs',
          application: { id: '507f1f77bcf86cd799439011', company: 'Frigga Cloud', role: 'Intern' },
        },
      })
    )
  );
  assert.match(detailHtml, /Technical Screen/);
  assert.match(detailHtml, /https:\/\/meet\.google\.com\/abc/);
  assert.match(detailHtml, /Review REST APIs/);
});
