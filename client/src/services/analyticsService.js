import {
  APPLICATION_STATUSES,
  INTERVIEW_COLORS,
  INTERVIEW_STATUSES,
  INTERVIEW_TYPES,
  JOB_TYPES,
  STATUS_COLORS,
} from '../utils/constants.js';
import { formatMonthKeyLabel } from '../utils/dateUtils.js';
import dashboardService from './dashboardService.js';

const JOB_TYPE_COLORS = {
  Internship: '#0f6856',
  'Full-time': '#0369a1',
  'Part-time': '#c27803',
  Contract: '#57534e',
};

const INTERVIEW_TYPE_COLORS = {
  Phone: '#0369a1',
  Video: '#0f6856',
  Onsite: '#15803d',
  Technical: '#c27803',
  HR: '#57534e',
};

/**
 * Computes percentage safely without division-by-zero, NaN, or Infinity.
 */
export function safePercentage(part, total) {
  if (!total || total <= 0 || !Number.isFinite(part)) {
    return 0;
  }
  const value = Math.round((part / total) * 1000) / 10;
  return Number.isFinite(value) ? value : 0;
}

/**
 * Fetches analytics metrics from `GET /api/analytics`.
 */
export async function getAnalyticsData(options = {}) {
  return dashboardService.getDashboardData(options);
}

export function mapDistributionEntries(keys, countsMap = {}, colorMap = {}) {
  return keys.map((key) => ({
    name: key,
    value: Number(countsMap[key] ?? 0),
    fill: colorMap[key] || '#0f6856',
  }));
}

export function mapStatusChartData(byStatus = {}) {
  return mapDistributionEntries(APPLICATION_STATUSES, byStatus, STATUS_COLORS);
}

export function mapJobTypeChartData(byJobType = {}) {
  return mapDistributionEntries(JOB_TYPES, byJobType, JOB_TYPE_COLORS);
}

export function mapInterviewStatusChartData(byStatus = {}) {
  return mapDistributionEntries(INTERVIEW_STATUSES, byStatus, INTERVIEW_COLORS);
}

export function mapInterviewTypeChartData(byType = {}) {
  return mapDistributionEntries(INTERVIEW_TYPES, byType, INTERVIEW_TYPE_COLORS);
}

export function mapMonthlyTrendData(monthlyTrend = []) {
  return (Array.isArray(monthlyTrend) ? monthlyTrend : []).map((point) => ({
    month: point.month,
    label: formatMonthKeyLabel(point.month),
    count: Number(point.count ?? 0),
  }));
}

const analyticsService = {
  getAnalyticsData,
  safePercentage,
  mapStatusChartData,
  mapJobTypeChartData,
  mapInterviewStatusChartData,
  mapInterviewTypeChartData,
  mapMonthlyTrendData,
};

export default analyticsService;
