import { useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Calendar,
  Percent,
  RefreshCw,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { DistributionChartCard } from '../../components/analytics/DistributionChartCard.jsx';
import { MonthlyTrendChart } from '../../components/analytics/MonthlyTrendChart.jsx';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import { Button, ListSkeleton, Select, StatGridSkeleton } from '../../components/common/index.js';
import { StatCard } from '../../components/dashboard/StatCard.jsx';
import { useDashboardData } from '../../hooks/useDashboardData.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import {
  mapInterviewStatusChartData,
  mapInterviewTypeChartData,
  mapJobTypeChartData,
  mapStatusChartData,
  safePercentage,
} from '../../services/analyticsService.js';

const MONTH_OPTIONS = [
  { value: 3, label: 'Last 3 Months' },
  { value: 6, label: 'Last 6 Months' },
  { value: 12, label: 'Last 12 Months' },
  { value: 24, label: 'Last 24 Months' },
];

const HORIZON_OPTIONS = [
  { value: 7, label: 'Next 7 Days' },
  { value: 14, label: 'Next 14 Days' },
  { value: 30, label: 'Next 30 Days' },
  { value: 90, label: 'Next 90 Days' },
];

/**
 * Job-search performance analytics page powered by `GET /api/analytics`.
 */
export function AnalyticsPage() {
  useDocumentTitle('Analytics');

  const [months, setMonths] = useState(6);
  const [horizonDays, setHorizonDays] = useState(14);

  const { data, isLoading, error, refresh } = useDashboardData({
    months,
    deadlineDays: horizonDays,
    interviewDays: horizonDays,
  });

  const overview = data?.overview ?? {};
  const statusData = useMemo(
    () => mapStatusChartData(data?.applications?.byStatus),
    [data?.applications?.byStatus]
  );
  const jobTypeData = useMemo(
    () => mapJobTypeChartData(data?.applications?.byJobType),
    [data?.applications?.byJobType]
  );
  const interviewStatusData = useMemo(
    () => mapInterviewStatusChartData(data?.interviews?.byStatus),
    [data?.interviews?.byStatus]
  );
  const interviewTypeData = useMemo(
    () => mapInterviewTypeChartData(data?.interviews?.byType),
    [data?.interviews?.byType]
  );

  const totalInterviews = overview.totalInterviews ?? 0;
  const completedInterviews = data?.interviews?.byStatus?.Completed ?? 0;
  const completionRate = safePercentage(completedInterviews, totalInterviews);

  return (
    <div className="space-y-6">
      {/* Header & Supported Window Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
            Analytics
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Real-time conversion metrics, pipeline breakdowns, and interview performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select
            id="analytics-months"
            aria-label="Trend time window"
            value={String(months)}
            onChange={(e) => setMonths(Number(e.target.value))}
            disabled={isLoading}
            containerClassName="w-40"
          >
            {MONTH_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          <Select
            id="analytics-horizon"
            aria-label="Upcoming horizon window"
            value={String(horizonDays)}
            onChange={(e) => setHorizonDays(Number(e.target.value))}
            disabled={isLoading}
            containerClassName="w-40"
          >
            {HORIZON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {isLoading && !data && (
        <div className="space-y-6">
          <StatGridSkeleton count={6} />
          <ListSkeleton rows={4} />
        </div>
      )}

      {error && (
        <div className="space-y-3">
          <FormAlert
            tone="error"
            title="Unable to load analytics"
            message={error.message || 'Please check your connection and try again.'}
          />
          <Button type="button" variant="secondary" size="sm" onClick={refresh}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Overview Metrics */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Total Applications"
              value={overview.totalApplications ?? 0}
              subtitle={`${overview.activeApplications ?? 0} active`}
              icon={Briefcase}
              tone="brand"
            />
            <StatCard
              label="Response Rate"
              value={`${overview.responseRate ?? 0}%`}
              subtitle="Non-Applied ratio"
              icon={Percent}
              tone="brand"
            />
            <StatCard
              label="Interview Conversion"
              value={`${overview.interviewConversionRate ?? 0}%`}
              subtitle="Interview or Selected"
              icon={TrendingUp}
              tone="success"
            />
            <StatCard
              label="Offers (Selected)"
              value={data?.applications?.byStatus?.Selected ?? 0}
              subtitle={`${overview.selectionRate ?? 0}% selection rate`}
              icon={Award}
              tone="success"
            />
            <StatCard
              label="Rejected"
              value={data?.applications?.byStatus?.Rejected ?? 0}
              subtitle="Rejected applications"
              icon={XCircle}
              tone="danger"
            />
            <StatCard
              label="Total Interviews"
              value={totalInterviews}
              subtitle={`${completionRate}% completed · ${overview.upcomingInterviewsCount ?? 0} upcoming`}
              icon={Calendar}
              tone="warning"
            />
          </div>

          {/* Monthly Trend */}
          <MonthlyTrendChart
            monthlyTrend={data.applications?.monthlyTrend}
            months={months}
          />

          {/* Application Distributions */}
          <div className="grid gap-6 lg:grid-cols-2">
            <DistributionChartCard
              title="Status Distribution"
              description="Applications grouped by current pipeline status."
              data={statusData}
              variant="donut"
              emptyTitle="No application statuses yet"
              emptyDescription="Add applications to view status proportions."
            />

            <DistributionChartCard
              title="Job Type Distribution"
              description="Applications segmented by employment type."
              data={jobTypeData}
              variant="bar"
              emptyTitle="No job type data yet"
              emptyDescription="Add applications to compare Internship, Full-time, Part-time, and Contract roles."
            />
          </div>

          {/* Interview Analytics */}
          <div className="grid gap-6 lg:grid-cols-2">
            <DistributionChartCard
              title="Interview Outcomes"
              description="Interview counts across Scheduled, Rescheduled, Completed, and Cancelled."
              data={interviewStatusData}
              variant="donut"
              emptyTitle="No interviews recorded yet"
              emptyDescription="Schedule interviews to track completion and outcomes."
            />

            <DistributionChartCard
              title="Interview Formats"
              description="Interviews broken down by round format (Phone, Video, Onsite, Technical, HR)."
              data={interviewTypeData}
              variant="bar"
              emptyTitle="No interview format data yet"
              emptyDescription="Interview round formats will populate once interviews exist."
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default AnalyticsPage;
