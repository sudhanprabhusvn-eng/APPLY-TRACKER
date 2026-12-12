import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, ExternalLink, Pencil, Trash2, X } from 'lucide-react';
import { formatDateTimeParts } from '../../utils/dateUtils.js';
import { getApplicationDetailRoute } from '../../utils/routes.js';
import { Badge, Button, StatusBadge } from '../common/index.js';

/**
 * Accessible detail modal displaying all stored fields for an interview.
 */
export function InterviewDetailModal({
  interview,
  onClose,
  onEdit,
  onDelete,
}) {
  useEffect(() => {
    if (!interview) return undefined;
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [interview, onClose]);

  if (!interview) return null;

  const dt = formatDateTimeParts(interview.interviewDate);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="interview-detail-title"
    >
      <div
        className="fixed inset-0 bg-stone-950/45 backdrop-blur-2xs"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-lg rounded-xl border border-surface-border bg-surface-card p-5 shadow-xl sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-surface-border pb-3">
          <div className="space-y-1">
            <h2
              id="interview-detail-title"
              className="text-lg font-semibold text-ink-primary"
            >
              {interview.round}
            </h2>
            {interview.application && (
              <Link
                to={getApplicationDetailRoute(interview.applicationId)}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                {interview.application.company} &mdash; {interview.application.role}
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close interview details"
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={interview.status} kind="interview" />
          <Badge tone="neutral">{interview.interviewType}</Badge>
        </div>

        <dl className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Date
            </dt>
            <dd className="mt-1 inline-flex items-center gap-1.5 text-ink-primary">
              <Calendar className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              {dt.date}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Time
            </dt>
            <dd className="mt-1 inline-flex items-center gap-1.5 text-ink-primary">
              <Clock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              {dt.time}
            </dd>
          </div>
        </dl>

        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Meeting Link
          </p>
          <div className="mt-1 text-sm">
            {interview.meetingLink ? (
              <a
                href={interview.meetingLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 break-all font-medium text-brand-600 hover:underline"
              >
                {interview.meetingLink}
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              <span className="text-ink-secondary">No meeting link provided</span>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
            Notes
          </p>
          <div className="mt-1.5 whitespace-pre-wrap rounded-lg border border-surface-border bg-surface-muted/40 p-3 text-sm text-ink-primary">
            {interview.notes || 'No preparation notes recorded.'}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-surface-border pt-4">
          <Button
            type="button"
            variant="danger"
            size="sm"
            onClick={() => onDelete?.(interview)}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onEdit?.(interview)}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
        </div>
      </div>
    </div>
  );
}

export default InterviewDetailModal;
