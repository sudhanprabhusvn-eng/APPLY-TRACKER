import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '../src/services/api.js';
import dashboardService from '../src/services/dashboardService.js';
import { ApiError } from '../src/utils/apiError.js';
import { loadClientTestBundle } from './testBundleHelper.mjs';

const { mod: bundle, cleanup } = await loadClientTestBundle(
  'applytrack-dashboard-test-bundle',
  `
    export { StatCard } from './src/components/dashboard/StatCard.jsx';
    export { RecentApplicationsCard } from './src/components/dashboard/RecentApplicationsCard.jsx';
    export { UpcomingInterviewsCard } from './src/components/dashboard/UpcomingInterviewsCard.jsx';
    export { UpcomingDeadlinesCard } from './src/components/dashboard/UpcomingDeadlinesCard.jsx';
    export { StatusOverviewChart } from './src/components/dashboard/StatusOverviewChart.jsx';
    export { DashboardPage, buildDashboardGreeting } from './src/pages/dashboard/DashboardPage.jsx';
    export { AuthContext } from './src/context/AuthContext.jsx';
  `
);
const {
  StatCard,
  RecentApplicationsCard,
  UpcomingInterviewsCard,
  UpcomingDeadlinesCard,
  StatusOverviewChart,
  DashboardPage,
  buildDashboardGreeting,
  AuthContext,
} = bundle;

after(cleanup);

test('dashboardService.getDashboardData maps /api/analytics payloads and propagates normalized errors', async () => {
  const origAdapter = apiClient.defaults.adapter;
  try {
    apiClient.defaults.adapter = async (config) => {
      assert.equal(config.url, '/analytics');
      assert.equal(config.withCredentials, true);
      return {
        status: 200,
        statusText: '200',
        headers: {},
        config,
        request: {},
        data: {
          success: true,
          data: {
            overview: {
              totalApplications: 5,
              activeApplications: 3,
              totalInterviews: 2,
              upcomingInterviewsCount: 1,
              upcomingDeadlinesCount: 1,
              overdueDeadlinesCount: 0,
              responseRate: 60,
              interviewConversionRate: 40,
              selectionRate: 20,
            },
            applications: {
              byStatus: { Applied: 2, Shortlisted: 1, Interview: 1, Selected: 1, Rejected: 0 },
              byJobType: { Internship: 3, 'Full-time': 2, 'Part-time': 0, Contract: 0 },
              monthlyTrend: [{ month: '2026-12', count: 5 }],
            },
            interviews: {
              byStatus: { Scheduled: 1, Completed: 1, Cancelled: 0, Rescheduled: 0 },
              byType: { Phone: 0, Video: 2, Onsite: 0, Technical: 0, HR: 0 },
            },
            upcomingDeadlines: [],
            upcomingInterviews: [],
            recentApplications: [],
          },
        },
      };
    };

    const res = await dashboardService.getDashboardData({ deadlineDays: 14 });
    assert.equal(res.overview.totalApplications, 5);
    assert.equal(res.overview.responseRate, 60);
    assert.equal(res.applications.byJobType.Internship, 3);

    apiClient.defaults.adapter = async (config) => {
      const err = new Error('Server Down');
      err.config = config;
      err.request = {};
      err.response = {
        status: 503,
        statusText: '503',
        headers: {},
        config,
        data: { success: false, message: 'Database unavailable' },
      };
      throw err;
    };

    await assert.rejects(
      () => dashboardService.getDashboardData(),
      (err) => err instanceof ApiError && err.status === 503 && err.message === 'Database unavailable'
    );
  } finally {
    apiClient.defaults.adapter = origAdapter;
  }
});

test('Dashboard components handle greeting fallback, empty states, recent applications, interviews, and deadlines', () => {
  assert.equal(buildDashboardGreeting('Sudhan Prabhu'), 'Welcome back, Sudhan');
  assert.equal(buildDashboardGreeting('  '), 'Welcome back');
  assert.equal(buildDashboardGreeting(null), 'Welcome back');

  const emptyChartHtml = renderToStaticMarkup(
    React.createElement(StatusOverviewChart, { byStatus: {}, totalApplications: 0 })
  );
  assert.match(emptyChartHtml, /No application pipeline data yet/);

  const statHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(StatCard, {
        label: 'Total Applications',
        value: 12,
        subtitle: '5 active',
        to: '/applications',
      })
    )
  );
  assert.match(statHtml, /Total Applications/);
  assert.match(statHtml, /12/);
  assert.match(statHtml, /href="\/applications"/);

  const recentEmptyHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(RecentApplicationsCard, { applications: [] }))
  );
  assert.match(recentEmptyHtml, /No applications yet/);
  assert.match(recentEmptyHtml, /\/applications\/new/);

  const recentFilledHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(RecentApplicationsCard, {
        applications: [
          {
            id: 'app-1',
            company: 'Frigga Cloud',
            role: 'Software Developer Intern',
            status: 'Interview',
            location: 'Remote',
            applicationDate: '2026-12-01T00:00:00.000Z',
          },
        ],
      })
    )
  );
  assert.match(recentFilledHtml, /Frigga Cloud/);
  assert.match(recentFilledHtml, /Software Developer Intern/);
  assert.match(recentFilledHtml, /\/applications\/app-1/);
  assert.match(recentFilledHtml, /\/applications\/app-1\/edit/);

  const interviewsHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(UpcomingInterviewsCard, {
        interviews: [
          {
            id: 'int-1',
            round: 'Technical Round',
            interviewType: 'Video',
            status: 'Scheduled',
            interviewDate: '2026-12-15T10:30:00.000Z',
            application: { id: 'app-1', company: 'Frigga Cloud', role: 'Intern' },
          },
        ],
      })
    )
  );
  assert.match(interviewsHtml, /Technical Round/);
  assert.match(interviewsHtml, /Frigga Cloud/);
  assert.match(interviewsHtml, /Scheduled/);

  const deadlinesHtml = renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(UpcomingDeadlinesCard, {
        deadlines: [],
        overdueDeadlinesCount: 2,
      })
    )
  );
  assert.match(deadlinesHtml, /2 overdue/);
  assert.match(deadlinesHtml, /No upcoming deadlines/);
});

test('DashboardPage renders initial loading skeletons and personalized user greeting safely', () => {
  const html = renderToStaticMarkup(
    React.createElement(
      AuthContext.Provider,
      {
        value: {
          user: { id: 'u1', name: 'Alex Rivera', email: 'alex@example.com' },
          isAuthenticated: true,
          isLoading: false,
          authError: null,
          login: async () => ({}),
          register: async () => ({}),
          logout: async () => ({}),
          refreshSession: async () => null,
          updateUser: () => {},
          clearError: () => {},
        },
      },
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/dashboard'] },
        React.createElement(DashboardPage)
      )
    )
  );

  assert.match(html, /Welcome back, Alex/);
  assert.match(html, /Loading statistics/);
  assert.match(html, /href="\/applications\/new"/);
});
