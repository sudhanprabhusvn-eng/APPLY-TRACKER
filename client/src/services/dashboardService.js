import apiClient from './api.js';

/**
 * Fetches dashboard statistics and overview lists from `GET /api/analytics`.
 * @param {{
 *   deadlineDays?: number,
 *   interviewDays?: number,
 *   recentLimit?: number,
 *   months?: number,
 *   signal?: AbortSignal
 * }} [options]
 */
export async function getDashboardData({
  deadlineDays,
  interviewDays,
  recentLimit,
  months,
  signal,
} = {}) {
  const params = {};
  if (deadlineDays !== undefined) params.deadlineDays = deadlineDays;
  if (interviewDays !== undefined) params.interviewDays = interviewDays;
  if (recentLimit !== undefined) params.recentLimit = recentLimit;
  if (months !== undefined) params.months = months;

  const response = await apiClient.get('/analytics', {
    params,
    signal,
  });

  const data = response.data?.data ?? {};
  return {
    overview: data.overview ?? {
      totalApplications: 0,
      activeApplications: 0,
      totalInterviews: 0,
      upcomingInterviewsCount: 0,
      upcomingDeadlinesCount: 0,
      overdueDeadlinesCount: 0,
      responseRate: 0,
      interviewConversionRate: 0,
      selectionRate: 0,
    },
    applications: data.applications ?? {
      byStatus: { Applied: 0, Shortlisted: 0, Interview: 0, Selected: 0, Rejected: 0 },
      byJobType: { Internship: 0, 'Full-time': 0, 'Part-time': 0, Contract: 0 },
      monthlyTrend: [],
    },
    interviews: data.interviews ?? {
      byStatus: { Scheduled: 0, Completed: 0, Cancelled: 0, Rescheduled: 0 },
      byType: { Phone: 0, Video: 0, Onsite: 0, Technical: 0, HR: 0 },
    },
    upcomingDeadlines: Array.isArray(data.upcomingDeadlines) ? data.upcomingDeadlines : [],
    upcomingInterviews: Array.isArray(data.upcomingInterviews) ? data.upcomingInterviews : [],
    recentApplications: Array.isArray(data.recentApplications) ? data.recentApplications : [],
  };
}

const dashboardService = {
  getDashboardData,
};

export default dashboardService;
