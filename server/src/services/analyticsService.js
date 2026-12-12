import mongoose from 'mongoose';
import Application, { APPLICATION_STATUSES, JOB_TYPES } from '../models/Application.js';
import Interview, { INTERVIEW_STATUSES, INTERVIEW_TYPES } from '../models/Interview.js';
import { AppError } from '../utils/AppError.js';
import { clampInt } from '../utils/queryHelpers.js';
import { formatApplication } from './applicationService.js';
import { formatInterview } from './interviewService.js';

const ACTIVE_APPLICATION_STATUSES = ['Applied', 'Shortlisted', 'Interview'];
const UPCOMING_INTERVIEW_STATUSES = ['Scheduled', 'Rescheduled'];
const APPLICATION_POPULATE_FIELDS = 'company role jobType status';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function zeroFillCounts(keys, entries = []) {
  const counts = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const entry of entries) {
    if (entry && Object.hasOwn(counts, entry._id)) {
      counts[entry._id] = entry.count;
    }
  }
  return counts;
}

function roundPercentage(numerator, denominator) {
  if (!denominator || denominator <= 0) {
    return 0;
  }
  const value = Math.round((numerator / denominator) * 1000) / 10;
  return Number.isFinite(value) ? value : 0;
}

function buildUtcMonthKeys(now, months) {
  const keys = [];
  const baseYear = now.getUTCFullYear();
  const baseMonth = now.getUTCMonth();

  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(baseYear, baseMonth - offset, 1));
    const year = dt.getUTCFullYear();
    const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
    keys.push(`${year}-${month}`);
  }

  return keys;
}

function formatMonthlyTrend(now, months, entries = []) {
  const monthKeys = buildUtcMonthKeys(now, months);
  const byMonth = new Map();
  for (const entry of entries) {
    if (entry?._id) {
      byMonth.set(entry._id, entry.count);
    }
  }

  return monthKeys.map((month) => ({
    month,
    count: byMonth.get(month) ?? 0,
  }));
}

/**
 * Aggregates real per-user dashboard statistics from Applications and Interviews.
 * @param {string | import('mongoose').Types.ObjectId} userId
 * @param {{
 *   deadlineDays?: number,
 *   interviewDays?: number,
 *   recentLimit?: number,
 *   months?: number
 * }} [query]
 * @param {{
 *   ApplicationModel?: typeof Application,
 *   InterviewModel?: typeof Interview,
 *   now?: Date
 * }} [deps]
 */
export async function getDashboardAnalytics(userId, query = {}, deps = {}) {
  if (!userId || !mongoose.Types.ObjectId.isValid(String(userId))) {
    throw new AppError('Invalid authenticated user identifier', 400);
  }

  const ApplicationModel = deps.ApplicationModel ?? Application;
  const InterviewModel = deps.InterviewModel ?? Interview;
  const now = deps.now instanceof Date ? deps.now : new Date();

  const deadlineDays = clampInt(query.deadlineDays, 14, 1, 90);
  const interviewDays = clampInt(query.interviewDays, 14, 1, 90);
  const recentLimit = clampInt(query.recentLimit, 5, 1, 20);
  const months = clampInt(query.months, 6, 1, 24);

  const ownerObjectId = new mongoose.Types.ObjectId(String(userId));
  const deadlineCutoff = new Date(now.getTime() + deadlineDays * MS_PER_DAY);
  const interviewCutoff = new Date(now.getTime() + interviewDays * MS_PER_DAY);
  const trendStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1, 0, 0, 0, 0)
  );
  const trendEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999)
  );

  const applicationPipeline = [
    { $match: { userId: ownerObjectId } },
    {
      $facet: {
        totals: [{ $count: 'count' }],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byJobType: [{ $group: { _id: '$jobType', count: { $sum: 1 } } }],
        upcomingDeadlinesCount: [
          {
            $match: {
              status: { $in: ACTIVE_APPLICATION_STATUSES },
              deadline: { $ne: null, $gte: now, $lte: deadlineCutoff },
            },
          },
          { $count: 'count' },
        ],
        overdueDeadlinesCount: [
          {
            $match: {
              status: { $in: ACTIVE_APPLICATION_STATUSES },
              deadline: { $ne: null, $lt: now },
            },
          },
          { $count: 'count' },
        ],
        monthlyTrend: [
          {
            $match: {
              applicationDate: { $gte: trendStart, $lte: trendEnd },
            },
          },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: '$applicationDate',
                  timezone: 'UTC',
                },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ],
      },
    },
  ];

  const interviewPipeline = [
    { $match: { userId: ownerObjectId } },
    {
      $facet: {
        totals: [{ $count: 'count' }],
        byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        byType: [{ $group: { _id: '$interviewType', count: { $sum: 1 } } }],
        upcomingCount: [
          {
            $match: {
              status: { $in: UPCOMING_INTERVIEW_STATUSES },
              interviewDate: { $gte: now, $lte: interviewCutoff },
            },
          },
          { $count: 'count' },
        ],
      },
    },
  ];

  let upcomingInterviewsQuery = InterviewModel.find({
    userId: ownerObjectId,
    status: { $in: UPCOMING_INTERVIEW_STATUSES },
    interviewDate: { $gte: now, $lte: interviewCutoff },
  })
    .sort({ interviewDate: 1, _id: -1 })
    .limit(recentLimit);

  if (typeof upcomingInterviewsQuery?.populate === 'function') {
    upcomingInterviewsQuery = upcomingInterviewsQuery.populate({
      path: 'applicationId',
      select: APPLICATION_POPULATE_FIELDS,
    });
  }

  const [
    appAggResult,
    interviewAggResult,
    upcomingDeadlineDocs,
    upcomingInterviewDocs,
    recentApplicationDocs,
  ] = await Promise.all([
    ApplicationModel.aggregate(applicationPipeline),
    InterviewModel.aggregate(interviewPipeline),
    ApplicationModel.find({
      userId: ownerObjectId,
      status: { $in: ACTIVE_APPLICATION_STATUSES },
      deadline: { $ne: null, $gte: now, $lte: deadlineCutoff },
    })
      .sort({ deadline: 1, _id: -1 })
      .limit(recentLimit),
    upcomingInterviewsQuery,
    ApplicationModel.find({ userId: ownerObjectId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(recentLimit),
  ]);

  const appFacet = appAggResult?.[0] ?? {};
  const interviewFacet = interviewAggResult?.[0] ?? {};

  const totalApplications = appFacet.totals?.[0]?.count ?? 0;
  const byStatus = zeroFillCounts(APPLICATION_STATUSES, appFacet.byStatus);
  const byJobType = zeroFillCounts(JOB_TYPES, appFacet.byJobType);
  const activeApplications = byStatus.Applied + byStatus.Shortlisted + byStatus.Interview;
  const upcomingDeadlinesCount = appFacet.upcomingDeadlinesCount?.[0]?.count ?? 0;
  const overdueDeadlinesCount = appFacet.overdueDeadlinesCount?.[0]?.count ?? 0;
  const monthlyTrend = formatMonthlyTrend(now, months, appFacet.monthlyTrend);

  const totalInterviews = interviewFacet.totals?.[0]?.count ?? 0;
  const interviewByStatus = zeroFillCounts(INTERVIEW_STATUSES, interviewFacet.byStatus);
  const interviewByType = zeroFillCounts(INTERVIEW_TYPES, interviewFacet.byType);
  const upcomingInterviewsCount = interviewFacet.upcomingCount?.[0]?.count ?? 0;

  const respondedCount = totalApplications - byStatus.Applied;
  const interviewConversionCount = byStatus.Interview + byStatus.Selected;

  return {
    overview: {
      totalApplications,
      activeApplications,
      totalInterviews,
      upcomingInterviewsCount,
      upcomingDeadlinesCount,
      overdueDeadlinesCount,
      responseRate: roundPercentage(respondedCount, totalApplications),
      interviewConversionRate: roundPercentage(interviewConversionCount, totalApplications),
      selectionRate: roundPercentage(byStatus.Selected, totalApplications),
    },
    applications: {
      byStatus,
      byJobType,
      monthlyTrend,
    },
    interviews: {
      byStatus: interviewByStatus,
      byType: interviewByType,
    },
    upcomingDeadlines: (upcomingDeadlineDocs ?? []).map(formatApplication),
    upcomingInterviews: (upcomingInterviewDocs ?? []).map(formatInterview),
    recentApplications: (recentApplicationDocs ?? []).map(formatApplication),
  };
}
