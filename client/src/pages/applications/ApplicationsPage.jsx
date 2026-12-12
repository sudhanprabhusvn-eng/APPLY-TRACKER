import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Briefcase, Download, Loader2, Plus, RefreshCw, SearchX } from 'lucide-react';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import { ApplicationsFilterBar } from '../../components/applications/ApplicationsFilterBar.jsx';
import { ApplicationsListView } from '../../components/applications/ApplicationsListView.jsx';
import {
  Badge,
  Button,
  DeleteConfirmationDialog,
  EmptyState,
  ListSkeleton,
  Pagination,
} from '../../components/common/index.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import applicationService from '../../services/applicationService.js';
import { ROUTES } from '../../utils/routes.js';

/**
 * Full-featured Applications listing page with debounced search, filters,
 * server sorting & pagination, CSV export, and confirmed delete.
 */
export function ApplicationsPage() {
  useDocumentTitle('Applications');

  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSearch = searchParams.get('search') || '';
  const [searchInput, setSearchInput] = useState(initialSearch);
  const debouncedSearch = useDebounce(searchInput, 300);

  const status = searchParams.get('status') || '';
  const jobType = searchParams.get('jobType') || '';
  const sortBy = searchParams.get('sortBy') || 'createdAt';
  const sortOrder = searchParams.get('sortOrder') === 'asc' ? 'asc' : 'desc';
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(searchParams.get('limit') || '10', 10) || 10)
  );

  const [applications, setApplications] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [feedback, setFeedback] = useState(() =>
    location.state?.successMessage
      ? { tone: 'success', message: location.state.successMessage }
      : null
  );
  const [isExporting, setIsExporting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const abortControllerRef = useRef(null);
  const requestEpochRef = useRef(0);

  const updateParams = useCallback(
    (updates, resetPage = false) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, val] of Object.entries(updates)) {
            if (val === undefined || val === null || val === '') {
              next.delete(key);
            } else {
              next.set(key, String(val));
            }
          }
          if (resetPage) {
            next.delete('page');
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Sync debounced search text into URL query params and reset to page 1.
  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    const currentUrlSearch = searchParams.get('search') || '';
    if (trimmed !== currentUrlSearch) {
      updateParams({ search: trimmed }, true);
    }
  }, [debouncedSearch, searchParams, updateParams]);

  const loadApplications = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const epoch = ++requestEpochRef.current;

    setIsLoading(true);
    setFetchError('');

    try {
      const result = await applicationService.listApplications({
        search: searchParams.get('search') || '',
        status,
        jobType,
        sortBy,
        sortOrder,
        page,
        limit,
        signal: controller.signal,
      });

      if (!controller.signal.aborted && requestEpochRef.current === epoch) {
        setApplications(result.applications);
        setPagination(result.pagination);
      }
    } catch (err) {
      if (err?.isCanceled || err?.code === 'ERR_CANCELED' || controller.signal.aborted) {
        return;
      }
      if (requestEpochRef.current === epoch) {
        setFetchError(err?.message || 'Unable to load applications.');
      }
    } finally {
      if (!controller.signal.aborted && requestEpochRef.current === epoch) {
        setIsLoading(false);
      }
    }
  }, [searchParams, status, jobType, sortBy, sortOrder, page, limit]);

  useEffect(() => {
    loadApplications();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadApplications]);

  const activeSearch = searchParams.get('search') || '';
  const hasActiveFilters = Boolean(
    activeSearch ||
      searchInput ||
      status ||
      jobType ||
      sortBy !== 'createdAt' ||
      sortOrder !== 'desc'
  );

  const handleClearFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  };

  const handleExportCsv = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setFeedback(null);

    try {
      const { csvText, filename } = await applicationService.exportApplicationsCsv({
        search: activeSearch,
        status,
        jobType,
        sortBy,
        sortOrder,
      });
      applicationService.triggerCsvDownload(csvText, filename);
      setFeedback({
        tone: 'success',
        message: `Exported CSV (${filename}) matching your current view.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err?.message || 'Failed to export applications CSV.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');

    try {
      const result = await applicationService.deleteApplication(deleteTarget.id);
      const removedLabel = `${deleteTarget.company} — ${deleteTarget.role}`;
      setDeleteTarget(null);

      setFeedback({
        tone: 'success',
        message:
          result.deletedInterviewsCount > 0
            ? `Deleted "${removedLabel}" and ${result.deletedInterviewsCount} linked ${
                result.deletedInterviewsCount === 1 ? 'interview' : 'interviews'
              }.`
            : `Deleted "${removedLabel}".`,
      });

      if (applications.length === 1 && page > 1) {
        updateParams({ page: page - 1 });
      } else {
        loadApplications();
      }
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete application.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              Applications
            </h1>
            <Badge tone="neutral">{pagination.total} total</Badge>
          </div>
          <p className="text-sm text-ink-secondary">
            Search, filter, update, and export your internship and job applications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            onClick={handleExportCsv}
            disabled={isExporting || isLoading}
          >
            {isExporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Exporting...
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export CSV
              </>
            )}
          </Button>
          <Link
            to={ROUTES.APPLICATIONS_NEW}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Application
          </Link>
        </div>
      </div>

      {/* Filters & Search */}
      <ApplicationsFilterBar
        searchInput={searchInput}
        status={status}
        jobType={jobType}
        sortBy={sortBy}
        sortOrder={sortOrder}
        hasActiveFilters={hasActiveFilters}
        onSearchChange={setSearchInput}
        onClearSearch={() => setSearchInput('')}
        onStatusChange={(val) => updateParams({ status: val }, true)}
        onJobTypeChange={(val) => updateParams({ jobType: val }, true)}
        onSortByChange={(val) => updateParams({ sortBy: val }, true)}
        onToggleSortOrder={() =>
          updateParams({ sortOrder: sortOrder === 'asc' ? 'desc' : 'asc' }, true)
        }
        onClearFilters={handleClearFilters}
      />

      {feedback && (
        <FormAlert tone={feedback.tone} message={feedback.message} />
      )}

      {fetchError && (
        <div className="space-y-3">
          <FormAlert
            tone="error"
            title="Unable to load applications"
            message={fetchError}
          />
          <Button type="button" variant="secondary" size="sm" onClick={loadApplications}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {/* List / Loading / Empty states */}
      {isLoading && applications.length === 0 ? (
        <ListSkeleton rows={6} />
      ) : !isLoading && !fetchError && applications.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={SearchX}
            title="No matching applications"
            description="No applications matched your search or filter criteria. Try broadening or clearing your filters."
            action={
              <Button type="button" variant="secondary" onClick={handleClearFilters}>
                Clear all filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Briefcase}
            title="No applications recorded yet"
            description="Create your first job or internship application to track progress, deadlines, and interviews."
            action={
              <Link
                to={ROUTES.APPLICATIONS_NEW}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Application
              </Link>
            }
          />
        )
      ) : (
        <div className="space-y-4">
          {isLoading && (
            <p className="text-xs font-medium text-ink-muted" role="status">
              Updating results...
            </p>
          )}
          <ApplicationsListView
            applications={applications}
            onRequestDelete={(app) => {
              setDeleteError('');
              setDeleteTarget(app);
            }}
          />
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            limit={pagination.limit}
            hasNextPage={pagination.hasNextPage}
            hasPrevPage={pagination.hasPrevPage}
            isLoading={isLoading}
            onPageChange={(nextPage) => updateParams({ page: nextPage })}
            onLimitChange={(nextLimit) => updateParams({ limit: nextLimit }, true)}
          />
        </div>
      )}

      <DeleteConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete application?"
        itemLabel={
          deleteTarget ? `${deleteTarget.company} — ${deleteTarget.role}` : ''
        }
        description={
          deleteTarget
            ? `Deleting "${deleteTarget.company} — ${deleteTarget.role}" is permanent and will also remove any interviews linked to it. This cannot be undone.`
            : undefined
        }
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          if (!isDeleting) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default ApplicationsPage;
