import { Link } from 'react-router-dom';
import { Eye, MapPin, Pencil, Trash2 } from 'lucide-react';
import { formatCalendarDate } from '../../utils/dateUtils.js';
import {
  getApplicationDetailRoute,
  getApplicationEditRoute,
} from '../../utils/routes.js';
import { Badge, StatusBadge } from '../common/index.js';

/**
 * Responsive application list rendering a structured table on md+ screens
 * and readable cards on mobile viewports.
 */
export function ApplicationsListView({ applications = [], onRequestDelete }) {
  return (
    <>
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-surface-border bg-surface-card shadow-2xs">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-surface-border text-left text-sm">
            <thead className="bg-surface-muted/70 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-3">Company</th>
                <th scope="col" className="px-4 py-3">Job Title</th>
                <th scope="col" className="px-4 py-3">Location</th>
                <th scope="col" className="px-4 py-3">Job Type</th>
                <th scope="col" className="px-4 py-3">Applied Date</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border">
              {applications.map((app) => (
                <tr
                  key={app.id}
                  className="hover:bg-surface-muted/40 transition-colors"
                >
                  <td className="px-4 py-3.5 font-semibold text-ink-primary whitespace-nowrap">
                    <Link
                      to={getApplicationDetailRoute(app.id)}
                      className="hover:text-brand-600"
                    >
                      {app.company}
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-ink-primary max-w-xs truncate">
                    {app.role}
                  </td>
                  <td className="px-4 py-3.5 text-ink-secondary whitespace-nowrap">
                    {app.location || '—'}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <Badge tone="neutral">{app.jobType}</Badge>
                  </td>
                  <td className="px-4 py-3.5 text-ink-secondary whitespace-nowrap">
                    {formatCalendarDate(app.applicationDate)}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <StatusBadge status={app.status} kind="application" />
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        to={getApplicationDetailRoute(app.id)}
                        aria-label={`View ${app.company} ${app.role}`}
                        title="View details"
                        className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <Link
                        to={getApplicationEditRoute(app.id)}
                        aria-label={`Edit ${app.company} ${app.role}`}
                        title="Edit application"
                        className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => onRequestDelete?.(app)}
                        aria-label={`Delete ${app.company} ${app.role}`}
                        title="Delete application"
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="grid gap-3 md:hidden">
        {applications.map((app) => (
          <article
            key={app.id}
            className="rounded-xl border border-surface-border bg-surface-card p-4 shadow-2xs space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  to={getApplicationDetailRoute(app.id)}
                  className="block truncate text-base font-semibold text-ink-primary hover:text-brand-600"
                >
                  {app.role}
                </Link>
                <p className="truncate text-sm font-medium text-ink-secondary">
                  {app.company}
                </p>
              </div>
              <StatusBadge status={app.status} kind="application" />
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-secondary">
              <Badge tone="neutral">{app.jobType}</Badge>
              {app.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                  {app.location}
                </span>
              )}
              <span>Applied {formatCalendarDate(app.applicationDate)}</span>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-surface-border pt-3">
              <Link
                to={getApplicationDetailRoute(app.id)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-surface-border bg-surface-card px-2.5 text-xs font-medium text-ink-primary hover:bg-surface-muted"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                View
              </Link>
              <Link
                to={getApplicationEditRoute(app.id)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-surface-border bg-surface-card px-2.5 text-xs font-medium text-ink-primary hover:bg-surface-muted"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                Edit
              </Link>
              <button
                type="button"
                onClick={() => onRequestDelete?.(app)}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export default ApplicationsListView;
