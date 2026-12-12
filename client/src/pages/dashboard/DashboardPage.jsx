import { Link } from 'react-router-dom';
import {
  Award,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Percent,
  Plus,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import { Button, ListSkeleton, StatGridSkeleton } from '../../components/common/index.js';
import { RecentApplicationsCard } from '../../components/dashboard/RecentApplicationsCard.jsx';
import { StatCard } from '../../components/dashboard/StatCard.jsx';
import { StatusOverviewChart } from '../../components/dashboard/StatusOverviewChart.jsx';
import { UpcomingDeadlinesCard } from '../../components/dashboard/UpcomingDeadlinesCard.jsx';
import { UpcomingInterviewsCard } from '../../components/dashboard/UpcomingInterviewsCard.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useDashboardData } from '../../hooks/useDashboardData.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { ROUTES } from '../../utils/routes.js';

export function buildDashboardGreeting(name) {
  const firstName = typeof name === 'string' ? name.trim().split(/\s+/)[0] : '';
  return firstName ? `Welcome back, ${firstName}` : 'Welcome back';
}

function getFormattedToday() {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());
}

/**
 * Authenticated job-search overview powered by `GET /api/analytics`.
 */
export function DashboardPage() {
  useDocumentTitle('Dashboard');

  const { user } = useAuth();
  const { data, isLoading, error, refresh } = useDashboardData();

  const overview = data?.overview ?? {};
  const byStatus = data?.applications?.byStatus ?? {};
  const totalApplications = overview.totalApplications ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            {getFormattedToday()}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink-primary">
            {buildDashboardGreeting(user?.name)}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            A clear snapshot of your active applications, interviews, and deadlines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={ROUTES.APPLICATIONS}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 text-sm font-medium text-ink-primary shadow-2xs hover:bg-surface-muted"
          >
            <Briefcase className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            View Applications
          </Link>
          <Link
            to={ROUTES.APPLICATIONS_NEW}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Application
          </Link>
        </div>
      </div>

      {/* Loading */}
      {isLoading && !data && (
        <div className="space-y-6">
          <StatGridSkeleton count={6} />
          <div className="grid gap-6 lg:grid-cols-2">
            <ListSkeleton rows={4} />
            <ListSkeleton rows={4} />
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="space-y-3">
          <FormAlert
            tone="error"
            title="Unable to load dashboard statistics"
            message={error.message || 'Please check your connection and try again.'}
          />
          <Button type="button" variant="secondary" size="sm" onClick={refresh}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {/* Content */}
      {data && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard
              label="Total Applications"
              value={totalApplications}
              subtitle={`${overview.activeApplications ?? 0} currently active`}
              icon={Briefcase}
              tone="brand"
              to={ROUTES.APPLICATIONS}
            />
            <StatCard
              label="Applied"
              value={byStatus.Applied ?? 0}
              subtitle={`${byStatus.Shortlisted ?? 0} shortlisted`}
              icon={Send}
              tone="neutral"
              to={`${ROUTES.APPLICATIONS}?status=Applied`}
            />
            <StatCard
              label="Interviewing"
              value={byStatus.Interview ?? 0}
              subtitle={`${overview.upcomingInterviewsCount ?? 0} upcoming in next 14d`}
              icon={CalendarClock}
              tone="brand"
              to={`${ROUTES.APPLICATIONS}?status=Interview`}
            />
            <StatCard
              label="Offers (Selected)"
              value={byStatus.Selected ?? 0}
              subtitle={`${overview.selectionRate ?? 0}% selection rate`}
              icon={Award}
              tone="success"
              to={`${ROUTES.APPLICATIONS}?status=Selected`}
            />
            <StatCard
              label="Rejected"
              value={byStatus.Rejected ?? 0}
              subtitle="Closed applications"
              icon={XCircle}
              tone="danger"
              to={`${ROUTES.APPLICATIONS}?status=Rejected`}
            />
            <StatCard
              label="Response Rate"
              value={`${overview.responseRate ?? 0}%`}
              subtitle={`${overview.interviewConversionRate ?? 0}% interview conversion`}
              icon={Percent}
              tone="success"
              to={ROUTES.ANALYTICS}
            />
          </div>

          {totalApplications === 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-brand-200 bg-brand-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold text-ink-primary">
                    Start logging your job search
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Add your first application to keep track of deadlines, interview rounds, and notes in one place.
                  </p>
                </div>
              </div>
              <Link
                to={ROUTES.APPLICATIONS_NEW}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add First Application
              </Link>
            </div>
          )}

          {/* Status Overview */}
          <StatusOverviewChart
            byStatus={byStatus}
            totalApplications={totalApplications}
          />

          {/* Recent Applications & Upcoming Interviews */}
          <div className="grid gap-6 lg:grid-cols-2">
            <RecentApplicationsCard applications={data.recentApplications} />
            <UpcomingInterviewsCard interviews={data.upcomingInterviews} />
          </div>

          {/* Upcoming Deadlines */}
          <UpcomingDeadlinesCard
            deadlines={data.upcomingDeadlines}
            overdueDeadlinesCount={overview.overdueDeadlinesCount ?? 0}
          />
        </div>
      )}
    </div>
  );
}

export default DashboardPage;
