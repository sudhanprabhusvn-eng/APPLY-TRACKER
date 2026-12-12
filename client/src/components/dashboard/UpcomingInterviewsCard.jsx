import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Clock } from 'lucide-react';
import { formatDateTimeParts } from '../../utils/dateUtils.js';
import { ROUTES } from '../../utils/routes.js';
import { Card, CardContent, CardHeader, EmptyState, StatusBadge } from '../common/index.js';

/**
 * Displays upcoming scheduled/rescheduled interviews from `/api/analytics`.
 */
export function UpcomingInterviewsCard({ interviews = [] }) {
  return (
    <Card>
      <CardHeader
        title="Upcoming Interviews"
        description="Scheduled and rescheduled interviews within the next 14 days."
        actions={
          <Link
            to={ROUTES.INTERVIEWS}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            All interviews
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />
      <CardContent className="p-0">
        {interviews.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No upcoming interviews"
            description="When you schedule interviews for your active applications, they will appear here."
            action={
              <Link
                to={ROUTES.INTERVIEWS}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 text-sm font-medium text-ink-primary shadow-2xs hover:bg-surface-muted"
              >
                Manage Interviews
              </Link>
            }
            className="border-0 rounded-none py-10"
          />
        ) : (
          <ul className="divide-y divide-surface-border">
            {interviews.map((interview) => {
              const dt = formatDateTimeParts(interview.interviewDate);
              return (
                <li
                  key={interview.id}
                  className="flex flex-col gap-2.5 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-surface-muted/40 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={ROUTES.INTERVIEWS}
                        className="truncate text-sm font-semibold text-ink-primary hover:text-brand-600"
                      >
                        {interview.application?.company || 'Application'} &mdash;{' '}
                        {interview.application?.role || interview.round}
                      </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-secondary">
                      <span className="font-medium text-ink-primary">{interview.round}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>{interview.interviewType}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                        {dt.date} at {dt.time}
                      </span>
                    </div>
                  </div>

                  <StatusBadge status={interview.status} kind="interview" />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default UpcomingInterviewsCard;
