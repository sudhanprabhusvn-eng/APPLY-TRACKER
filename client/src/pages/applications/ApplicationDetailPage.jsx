import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  ExternalLink,
  MapPin,
  Pencil,
  Trash2,
} from 'lucide-react';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  DeleteConfirmationDialog,
  EmptyState,
  ListSkeleton,
  StatusBadge,
} from '../../components/common/index.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import applicationService from '../../services/applicationService.js';
import { formatCalendarDate, formatDateTimeParts } from '../../utils/dateUtils.js';
import { ROUTES, getApplicationEditRoute } from '../../utils/routes.js';

/**
 * Displays complete details for an individual application (`/applications/:id`).
 */
export function ApplicationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [application, setApplication] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage] = useState(location.state?.successMessage || '');

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const abortRef = useRef(null);

  useDocumentTitle(
    application ? `${application.company} — ${application.role}` : 'Application Details'
  );

  const loadApplication = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const record = await applicationService.getApplicationById(id, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setApplication(record);
      }
    } catch (err) {
      if (err?.isCanceled || err?.code === 'ERR_CANCELED' || controller.signal.aborted) {
        return;
      }
      setError(err);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    loadApplication();
    return () => abortRef.current?.abort();
  }, [loadApplication]);

  const handleConfirmDelete = async () => {
    if (!application || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');

    try {
      const result = await applicationService.deleteApplication(application.id);
      navigate(ROUTES.APPLICATIONS, {
        replace: true,
        state: {
          successMessage:
            result.deletedInterviewsCount > 0
              ? `Deleted "${application.company} — ${application.role}" and ${result.deletedInterviewsCount} linked ${
                  result.deletedInterviewsCount === 1 ? 'interview' : 'interviews'
                }.`
              : `Deleted "${application.company} — ${application.role}".`,
        },
      });
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete application.');
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <ListSkeleton rows={4} />
      </div>
    );
  }

  if (error || !application) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <EmptyState
          title={
            error?.status === 404 || error?.status === 400
              ? 'Application not found'
              : 'Unable to load application'
          }
          description={
            error?.message ||
            'The requested application could not be found or you do not have access to view it.'
          }
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                to={ROUTES.APPLICATIONS}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 text-sm font-medium text-ink-primary hover:bg-surface-muted"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Applications
              </Link>
              {error && error.status !== 404 && error.status !== 400 && (
                <Button type="button" variant="primary" onClick={loadApplication}>
                  Retry
                </Button>
              )}
            </div>
          }
        />
      </div>
    );
  }

  const createdParts = formatDateTimeParts(application.createdAt);
  const updatedParts = formatDateTimeParts(application.updatedAt);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1.5">
          <Link
            to={ROUTES.APPLICATIONS}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Applications
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
            {application.role}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-secondary">
            <span className="font-semibold text-ink-primary">{application.company}</span>
            <Badge tone="neutral">{application.jobType}</Badge>
            <StatusBadge status={application.status} kind="application" />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={getApplicationEditRoute(application.id)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 text-sm font-medium text-ink-primary shadow-2xs hover:bg-surface-muted"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit
          </Link>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              setDeleteError('');
              setDeleteDialogOpen(true);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      {successMessage && <FormAlert tone="success" message={successMessage} />}

      <Card>
        <CardHeader
          title="Application Overview"
          description="Complete details stored for this application record."
        />
        <CardContent className="space-y-6">
          <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Company
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                {application.company}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Job Title
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink-primary">
                {application.role}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Job Type
              </dt>
              <dd className="mt-1 text-sm text-ink-primary">{application.jobType}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Location
              </dt>
              <dd className="mt-1 inline-flex items-center gap-1.5 text-sm text-ink-primary">
                <MapPin className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                {application.location || 'Not specified'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Applied Date
              </dt>
              <dd className="mt-1 inline-flex items-center gap-1.5 text-sm text-ink-primary">
                <Calendar className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                {formatCalendarDate(application.applicationDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Deadline
              </dt>
              <dd className="mt-1 text-sm text-ink-primary">
                {application.deadline ? formatCalendarDate(application.deadline) : 'No deadline'}
              </dd>
            </div>
          </dl>

          <div className="border-t border-surface-border pt-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Job Posting URL
            </dt>
            <dd className="mt-1 text-sm">
              {application.jobUrl ? (
                <a
                  href={application.jobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 break-all font-medium text-brand-600 hover:text-brand-700 hover:underline"
                >
                  {application.jobUrl}
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <span className="text-ink-secondary">No URL provided</span>
              )}
            </dd>
          </div>

          <div className="border-t border-surface-border pt-4">
            <dt className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Notes
            </dt>
            <dd className="mt-1.5 whitespace-pre-wrap rounded-lg border border-surface-border bg-surface-muted/40 p-3.5 text-sm text-ink-primary">
              {application.notes || 'No notes added yet.'}
            </dd>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 border-t border-surface-border pt-4 text-xs text-ink-muted">
            <span>Created: {createdParts.full}</span>
            <span>Last updated: {updatedParts.full}</span>
          </div>
        </CardContent>
      </Card>

      <DeleteConfirmationDialog
        isOpen={deleteDialogOpen}
        title="Delete application?"
        itemLabel={`${application.company} — ${application.role}`}
        description={`Deleting "${application.company} — ${application.role}" is permanent and will also remove any interviews linked to it.`}
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setDeleteDialogOpen(false);
            setDeleteError('');
          }
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default ApplicationDetailPage;
