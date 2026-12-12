import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { ApplicationForm } from '../../components/applications/ApplicationForm.jsx';
import { Button, EmptyState, ListSkeleton } from '../../components/common/index.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import applicationService from '../../services/applicationService.js';
import { ROUTES, getApplicationDetailRoute } from '../../utils/routes.js';

/**
 * Edit page for updating an existing application (`/applications/:id/edit`).
 */
export function EditApplicationPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [application, setApplication] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);

  useDocumentTitle(
    application ? `Edit ${application.company}` : 'Edit Application'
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

  const handleUpdate = async (payload) => {
    const result = await applicationService.updateApplication(id, payload);
    navigate(getApplicationDetailRoute(id), {
      replace: true,
      state: { successMessage: result.message },
    });
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <ListSkeleton rows={5} />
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
            'The requested application could not be loaded for editing.'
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

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <Link
          to={getApplicationDetailRoute(id)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Details
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Edit Application
        </h1>
        <p className="text-sm text-ink-secondary">
          {application.company} &mdash; {application.role}
        </p>
      </div>

      <ApplicationForm
        initialApplication={application}
        isEdit
        submitLabel="Save Changes"
        onSubmit={handleUpdate}
        onCancel={() => navigate(getApplicationDetailRoute(id))}
      />
    </div>
  );
}

export default EditApplicationPage;
