import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '../src/services/api.js';
import applicationService from '../src/services/applicationService.js';
import {
  isValidCalendarDateString,
  validateApplicationForm,
} from '../src/utils/applicationValidation.js';
import { ApiError } from '../src/utils/apiError.js';
import { loadClientTestBundle } from './testBundleHelper.mjs';

const { mod: bundle, cleanup } = await loadClientTestBundle(
  'applytrack-applications-test-bundle',
  `
    export { ApplicationsPage } from './src/pages/applications/ApplicationsPage.jsx';
    export { NewApplicationPage } from './src/pages/applications/NewApplicationPage.jsx';
    export { ApplicationDetailPage } from './src/pages/applications/ApplicationDetailPage.jsx';
    export { EditApplicationPage } from './src/pages/applications/EditApplicationPage.jsx';
    export { ApplicationsListView } from './src/components/applications/ApplicationsListView.jsx';
    export { ApplicationsFilterBar } from './src/components/applications/ApplicationsFilterBar.jsx';
    export { ApplicationForm } from './src/components/applications/ApplicationForm.jsx';
    export { DeleteConfirmationDialog } from './src/components/common/DeleteConfirmationDialog.jsx';
  `
);

const {
  ApplicationsPage,
  NewApplicationPage,
  ApplicationsListView,
  ApplicationsFilterBar,
  ApplicationForm,
  DeleteConfirmationDialog,
} = bundle;

after(cleanup);

test('applicationService CRUD, filter params, pagination, and CSV export strictly match backend contracts', async () => {
  const origAdapter = apiClient.defaults.adapter;
  try {
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/applications' && config.method === 'get') {
        assert.deepEqual(config.params, {
          search: 'Frigga',
          status: 'Interview',
          jobType: 'Internship',
          sortBy: 'applicationDate',
          sortOrder: 'asc',
          page: 2,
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
              applications: [{ id: 'app-1', company: 'Frigga Cloud', role: 'Intern' }],
              pagination: { total: 11, page: 2, limit: 10, totalPages: 2, hasNextPage: false, hasPrevPage: true },
            },
          },
        };
      }

      if (config.url === '/applications/export' && config.method === 'get') {
        assert.equal(config.params.page, undefined);
        assert.equal(config.params.limit, undefined);
        assert.equal(config.params.status, 'Interview');
        return {
          status: 200,
          statusText: '200',
          headers: {
            'content-disposition': 'attachment; filename="applytrack-applications.csv"',
          },
          config,
          request: {},
          data: 'Company,Job Role\r\nFrigga Cloud,Intern',
        };
      }

      if (config.url === '/applications' && config.method === 'post') {
        return {
          status: 201,
          statusText: '201',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Application created successfully',
            data: { application: { id: 'app-99', company: 'Acme', role: 'Engineer' } },
          },
        };
      }

      if (config.url === '/applications/app-99' && config.method === 'patch') {
        return {
          status: 200,
          statusText: '200',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Application updated successfully',
            data: { application: { id: 'app-99', status: 'Selected' } },
          },
        };
      }

      if (config.url === '/applications/app-99' && config.method === 'delete') {
        return {
          status: 200,
          statusText: '200',
          headers: {},
          config,
          request: {},
          data: {
            success: true,
            message: 'Application deleted successfully',
            data: { deletedId: 'app-99', deletedInterviewsCount: 2 },
          },
        };
      }

      throw new Error(`Unexpected request ${config.method} ${config.url}`);
    };

    const listRes = await applicationService.listApplications({
      search: '  Frigga ',
      status: 'Interview',
      jobType: 'Internship',
      sortBy: 'applicationDate',
      sortOrder: 'asc',
      page: 2,
      limit: 10,
    });
    assert.equal(listRes.applications.length, 1);
    assert.equal(listRes.pagination.hasPrevPage, true);

    const exportRes = await applicationService.exportApplicationsCsv({ status: 'Interview' });
    assert.equal(exportRes.filename, 'applytrack-applications.csv');
    assert.match(exportRes.csvText, /^Company,Job Role/);

    const created = await applicationService.createApplication({
      company: 'Acme',
      role: 'Engineer',
      jobType: 'Full-time',
    });
    assert.equal(created.application.id, 'app-99');

    const updated = await applicationService.updateApplication('app-99', { status: 'Selected' });
    assert.equal(updated.application.status, 'Selected');

    const deleted = await applicationService.deleteApplication('app-99');
    assert.equal(deleted.deletedInterviewsCount, 2);
  } finally {
    apiClient.defaults.adapter = origAdapter;
  }
});

test('applicationService normalizes JSON errors even during CSV text/error export failures', async () => {
  const origAdapter = apiClient.defaults.adapter;
  try {
    apiClient.defaults.adapter = async (config) => {
      const err = new Error('Forbidden');
      err.config = config;
      err.request = {};
      err.response = {
        status: 500,
        statusText: '500',
        headers: {},
        config,
        data: JSON.stringify({ success: false, message: 'Export failed on server' }),
      };
      throw err;
    };

    await assert.rejects(
      () => applicationService.exportApplicationsCsv(),
      (err) => err instanceof ApiError && err.status === 500 && err.message === 'Export failed on server'
    );
  } finally {
    apiClient.defaults.adapter = origAdapter;
  }
});

test('validateApplicationForm validates required fields, URLs, calendar dates, and edit applied-date rules', () => {
  assert.equal(isValidCalendarDateString('2026-02-30'), false);
  assert.equal(isValidCalendarDateString('2026-12-01'), true);

  const invalid = validateApplicationForm({
    company: ' ',
    role: '',
    jobType: 'InvalidType',
    jobUrl: 'ftp://not-http.example.com',
    applicationDate: '2026-02-30',
    deadline: '2026-99-99',
  });
  assert.equal(invalid.isValid, false);
  assert.equal(invalid.errors.company, 'Company is required');
  assert.equal(invalid.errors.role, 'Role is required');
  assert.match(invalid.errors.jobType, /Job type must be one of/);
  assert.equal(invalid.errors.jobUrl, 'Job URL must be a valid http or https URL');
  assert.equal(invalid.errors.applicationDate, 'Invalid date format');
  assert.equal(invalid.errors.deadline, 'Invalid date format');

  const editEmptyDate = validateApplicationForm(
    {
      company: 'Acme',
      role: 'Backend Engineer',
      jobType: 'Full-time',
      status: 'Applied',
      applicationDate: '',
    },
    { isEdit: true }
  );
  assert.equal(editEmptyDate.isValid, false);
  assert.equal(editEmptyDate.errors.applicationDate, 'Applied date is required');

  const validCreate = validateApplicationForm({
    company: '  Frigga Cloud ',
    role: ' Software Intern ',
    jobType: 'Internship',
    location: ' Remote ',
    jobUrl: 'https://friggacloud.example/jobs/1',
    status: 'Shortlisted',
    applicationDate: '2026-12-10',
    deadline: '',
    notes: 'Referred by alumni',
  });
  assert.equal(validCreate.isValid, true);
  assert.deepEqual(validCreate.payload, {
    company: 'Frigga Cloud',
    role: 'Software Intern',
    jobType: 'Internship',
    location: 'Remote',
    jobUrl: 'https://friggacloud.example/jobs/1',
    status: 'Shortlisted',
    applicationDate: '2026-12-10',
    deadline: null,
    notes: 'Referred by alumni',
  });
});

test('Application UI components render table, mobile cards, filter controls, form, and delete confirmation', () => {
  const listHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(ApplicationsListView, {
        applications: [
          {
            id: 'app-1',
            company: 'Frigga Cloud',
            role: 'Full Stack Intern',
            location: 'Bengaluru',
            jobType: 'Internship',
            status: 'Interview',
            applicationDate: '2026-12-01T00:00:00.000Z',
          },
        ],
      })
    )
  );
  assert.match(listHtml, /Frigga Cloud/);
  assert.match(listHtml, /Full Stack Intern/);
  assert.match(listHtml, /\/applications\/app-1\/edit/);

  const filterHtml = renderToStaticMarkup(
    React.createElement(ApplicationsFilterBar, {
      searchInput: 'Frigga',
      status: 'Interview',
      jobType: '',
      sortBy: 'createdAt',
      sortOrder: 'desc',
      hasActiveFilters: true,
    })
  );
  assert.match(filterHtml, /Clear filters/);
  assert.match(filterHtml, /Search applications by company or job role/);

  const formHtml = renderToStaticMarkup(
    React.createElement(ApplicationForm, {
      isEdit: true,
      initialApplication: {
        company: 'Frigga Cloud',
        role: 'Intern',
        jobType: 'Internship',
        status: 'Applied',
        applicationDate: '2026-12-01T00:00:00.000Z',
      },
    })
  );
  assert.match(formHtml, /Save Changes/);
  assert.match(formHtml, /Frigga Cloud/);

  const newPageHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(NewApplicationPage))
  );
  assert.match(newPageHtml, /Add Application/);

  const listPageHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(ApplicationsPage))
  );
  assert.match(listPageHtml, /Export CSV/);
  assert.match(listPageHtml, /Loading records/);

  const dialogHtml = renderToStaticMarkup(
    React.createElement(DeleteConfirmationDialog, {
      isOpen: true,
      title: 'Delete application?',
      itemLabel: 'Frigga Cloud — Intern',
    })
  );
  assert.match(dialogHtml, /This action is permanent and cannot be undone/);
  assert.match(dialogHtml, /Frigga Cloud — Intern/);
});
