import { Link } from 'react-router-dom';
import { AlertCircle, CalendarClock, Clock } from 'lucide-react';
import { formatCalendarDate } from '../../utils/dateUtils.js';
import { getApplicationDetailRoute } from '../../utils/routes.js';
import { Card, CardContent, CardHeader, EmptyState, StatusBadge } from '../common/index.js';

/**
 * Displays active application deadlines returned by `/api/analytics`.
 */
export function UpcomingDeadlinesCard({
  deadlines = [],
  overdueDeadlinesCount = 0,
}) {
  return (
    <Card>
      <CardHeader
        title="Upcoming Deadlines"
        description={
          overdueDeadlinesCount > 0
            ? `${overdueDeadlinesCount} overdue active ${
                overdueDeadlinesCount === 1 ? 'deadline requires' : 'deadlines require'
              } attention.`
            : 'Active application deadlines within the next 14 days.'
        }
        actions={
          overdueDeadlinesCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
              <AlertCircle className="h-3 w-3" aria-hidden="true" />
              {overdueDeadlinesCount} overdue
            </span>
          ) : null
        }
      />
      <CardContent className="p-0">
        {deadlines.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No upcoming deadlines"
            description="Deadlines added to active applications will appear here in chronological order."
            className="border-0 rounded-none py-8"
          />
        ) : (
          <ul className="divide-y divide-surface-border">
            {deadlines.map((app) => (
              <li
                key={app.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-surface-muted/40 transition-colors"
              >
                <div className="min-w-0">
                  <Link
                    to={getApplicationDetailRoute(app.id)}
                    className="block truncate text-sm font-semibold text-ink-primary hover:text-brand-600"
                  >
                    {app.company} &mdash; {app.role}
                  </Link>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-ink-secondary">
                    <Clock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                    Due {formatCalendarDate(app.deadline)}
                  </p>
                </div>
                <StatusBadge status={app.status} kind="application" />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default UpcomingDeadlinesCard;
