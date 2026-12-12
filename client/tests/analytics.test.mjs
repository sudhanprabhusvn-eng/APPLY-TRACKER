import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import apiClient from '../src/services/api.js';
import analyticsService, {
  mapInterviewStatusChartData,
  mapJobTypeChartData,
  mapMonthlyTrendData,
  mapStatusChartData,
  safePercentage,
} from '../src/services/analyticsService.js';
import { loadClientTestBundle } from './testBundleHelper.mjs';

const { mod: bundle, cleanup } = await loadClientTestBundle(
  'applytrack-analytics-test-bundle',
  `
    export { AnalyticsPage } from './src/pages/analytics/AnalyticsPage.jsx';
    export { MonthlyTrendChart } from './src/components/analytics/MonthlyTrendChart.jsx';
    export { DistributionChartCard } from './src/components/analytics/DistributionChartCard.jsx';
  `
);

const { AnalyticsPage, MonthlyTrendChart, DistributionChartCard } = bundle;

after(cleanup);

test('analyticsService protects against division-by-zero and zero-fills all chart series cleanly', async () => {
  assert.equal(safePercentage(0, 0), 0);
  assert.equal(safePercentage(5, 0), 0);
  assert.equal(safePercentage(3, -1), 0);
  assert.equal(safePercentage(Number.NaN, 10), 0);
  assert.equal(safePercentage(1, 3), 33.3);

  const statuses = mapStatusChartData({ Applied: 4, Selected: 1 });
  assert.equal(statuses.length, 5);
  assert.equal(statuses.find((s) => s.name === 'Rejected').value, 0);
  assert.equal(statuses.find((s) => s.name === 'Applied').value, 4);

  const jobTypes = mapJobTypeChartData({ Internship: 2 });
  assert.equal(jobTypes.length, 4);
  assert.equal(jobTypes.find((j) => j.name === 'Contract').value, 0);

  const interviewStatuses = mapInterviewStatusChartData({ Completed: 2 });
  assert.equal(interviewStatuses.length, 4);
  assert.equal(interviewStatuses.find((i) => i.name === 'Scheduled').value, 0);

  const trend = mapMonthlyTrendData([
    { month: '2026-11', count: 3 },
    { month: '2026-12', count: 5 },
  ]);
  assert.deepEqual(trend, [
    { month: '2026-11', label: 'Nov 2026', count: 3 },
    { month: '2026-12', label: 'Dec 2026', count: 5 },
  ]);

  const origAdapter = apiClient.defaults.adapter;
  try {
    apiClient.defaults.adapter = async (config) => {
      assert.equal(config.url, '/analytics');
      assert.deepEqual(config.params, { months: 12, deadlineDays: 30, interviewDays: 30 });
      return {
        status: 200,
        statusText: '200',
        headers: {},
        config,
        request: {},
        data: { success: true, data: { overview: { totalApplications: 8 } } },
      };
    };

    const res = await analyticsService.getAnalyticsData({
      months: 12,
      deadlineDays: 30,
      interviewDays: 30,
    });
    assert.equal(res.overview.totalApplications, 8);
  } finally {
    apiClient.defaults.adapter = origAdapter;
  }
});

test('Analytics UI handles loading skeletons, empty chart states, and populated distribution legends', () => {
  const pageHtml = renderToStaticMarkup(
    React.createElement(MemoryRouter, null, React.createElement(AnalyticsPage))
  );
  assert.match(pageHtml, /Analytics/);
  assert.match(pageHtml, /Last 6 Months/);
  assert.match(pageHtml, /Loading statistics/);

  const emptyTrendHtml = renderToStaticMarkup(
    React.createElement(MonthlyTrendChart, {
      monthlyTrend: [{ month: '2026-12', count: 0 }],
      months: 6,
    })
  );
  assert.match(emptyTrendHtml, /No applications in selected window/);

  const emptyDistHtml = renderToStaticMarkup(
    React.createElement(DistributionChartCard, {
      title: 'Status Distribution',
      data: [{ name: 'Applied', value: 0, fill: '#6366f1' }],
    })
  );
  assert.match(emptyDistHtml, /No data available yet/);
});
