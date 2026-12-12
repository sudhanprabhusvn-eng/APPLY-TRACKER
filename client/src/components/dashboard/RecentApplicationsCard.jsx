import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Eye, MapPin, Pencil, Plus } from 'lucide-react';
import { formatCalendarDate } from '../../utils/dateUtils.js';
import {
  ROUTES,
  getApplicationDetailRoute,
  getApplicationEditRoute,
} from '../../utils/routes.js';
import { Card, CardContent, CardHeader, EmptyState, StatusBadge } from '../common/index.js';

function getCompanyInitials(company = '') {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'AT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/**
 * Displays latest user applications with navigation to details, edit, and full list.
 */
export function RecentApplicationsCard({ applications = [] }) {
  return (
    <Card>
      <CardHeader
        title="Recent Applications"
        description="Your most recently submitted applications."
        actions={
          <Link
            to={ROUTES.APPLICATIONS}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />
      <CardContent className="p-0">
        {applications.length === 0 ? (
          <EmptyState
            icon={Briefcase}
            title="No applications yet"
            description="Start tracking internships and job roles to populate your recent activity."
            action={
              <Link
                to={ROUTES.APPLICATIONS_NEW}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Application
              </Link>
            }
            className="border-0 rounded-none py-10"
          />
        ) : (
          <ul className="divide-y divide-surface-border">
            {applications.map((app) => (
              <li
                key={app.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-surface-muted/40 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-200 bg-brand-50 text-xs font-semibold text-brand-700">
                    {getCompanyInitials(app.company)}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <Link
                      to={getApplicationDetailRoute(app.id)}
                      className="block truncate text-sm font-semibold text-ink-primary hover:text-brand-600"
                    >
                      {app.role}
                    </Link>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-secondary">
                      <span className="font-medium text-ink-primary">{app.company}</span>
                      {app.location && (
                        <>
                          <span aria-hidden="true">&middot;</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                            {app.location}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">&middot;</span>
                      <span>Applied {formatCalendarDate(app.applicationDate)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 sm:justify-end shrink-0">
                  <StatusBadge status={app.status} kind="application" />
                  <div className="flex items-center gap-1">
                    <Link
                      to={getApplicationDetailRoute(app.id)}
                      aria-label={`View ${app.company} ${app.role}`}
                      className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <Link
                      to={getApplicationEditRoute(app.id)}
                      aria-label={`Edit ${app.company} ${app.role}`}
                      className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export default RecentApplicationsCard;
