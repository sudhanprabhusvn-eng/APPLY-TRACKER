import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  LayoutList,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { FormAlert } from '../../components/auth/FormAlert.jsx';
import {
  Badge,
  Button,
  DeleteConfirmationDialog,
  EmptyState,
  ListSkeleton,
  Pagination,
  Select,
  StatGridSkeleton,
  StatusBadge,
} from '../../components/common/index.js';
import { StatCard } from '../../components/dashboard/StatCard.jsx';
import { InterviewDetailModal } from '../../components/interviews/InterviewDetailModal.jsx';
import { InterviewFormModal } from '../../components/interviews/InterviewFormModal.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import applicationService from '../../services/applicationService.js';
import dashboardService from '../../services/dashboardService.js';
import interviewService from '../../services/interviewService.js';
import {
  INTERVIEW_SORT_OPTIONS,
  INTERVIEW_STATUSES,
  INTERVIEW_TIMEFRAMES,
  INTERVIEW_TYPES,
} from '../../utils/constants.js';
import { formatDateTimeParts } from '../../utils/dateUtils.js';
import { ROUTES } from '../../utils/routes.js';

/**
 * Full interview management workspace: live stats, table/timeline views,
 * filters, sorting, pagination, create/edit modals, details, and confirmed delete.
 */
export function InterviewsPage() {
  useDocumentTitle('Interviews');

  const [viewMode, setViewMode] = useState('list');
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput, 300);

  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [timeframeFilter, setTimeframeFilter] = useState('all');
  const [applicationFilter, setApplicationFilter] = useState('');
  const [sortBy, setSortBy] = useState('interviewDate');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [interviews, setInterviews] = useState([]);
  const [pagination, setPagination] = useState({
    total: 0,
    page: 1,
    limit: 10,
    totalPages: 0,
    hasNextPage: false,
    hasPrevPage: false,
  });
  const [stats, setStats] = useState(null);
  const [applications, setApplications] = useState([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [feedback, setFeedback] = useState(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingInterview, setEditingInterview] = useState(null);
  const [detailInterview, setDetailInterview] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const abortListRef = useRef(null);
  const listEpochRef = useRef(0);

  const loadMetadata = useCallback(async () => {
    setIsStatsLoading(true);
    try {
      const [analyticsRes, appsRes] = await Promise.all([
        dashboardService.getDashboardData({ recentLimit: 5 }),
        applicationService.listApplications({ limit: 100, sortBy: 'company', sortOrder: 'asc' }),
      ]);
      setStats({
        total: analyticsRes.overview.totalInterviews ?? 0,
        upcoming: analyticsRes.overview.upcomingInterviewsCount ?? 0,
        completed: analyticsRes.interviews?.byStatus?.Completed ?? 0,
        cancelled: analyticsRes.interviews?.byStatus?.Cancelled ?? 0,
      });
      setApplications(appsRes.applications);
    } catch {
      // List error handles primary messaging cleanly if backend is unreachable.
    } finally {
      setIsStatsLoading(false);
    }
  }, []);

  const loadInterviews = useCallback(async () => {
    abortListRef.current?.abort();
    const controller = new AbortController();
    abortListRef.current = controller;
    const epoch = ++listEpochRef.current;

    setIsLoading(true);
    setErrorMessage('');

    try {
      const res = await interviewService.listInterviews({
        search: debouncedSearch,
        status: statusFilter,
        interviewType: typeFilter,
        applicationId: applicationFilter,
        timeframe: timeframeFilter,
        sortBy,
        sortOrder,
        page,
        limit,
        signal: controller.signal,
      });

      if (!controller.signal.aborted && listEpochRef.current === epoch) {
        setInterviews(res.interviews);
        setPagination(res.pagination);
      }
    } catch (err) {
      if (err?.isCanceled || err?.code === 'ERR_CANCELED' || controller.signal.aborted) {
        return;
      }
      if (listEpochRef.current === epoch) {
        setErrorMessage(err?.message || 'Unable to load interviews.');
      }
    } finally {
      if (!controller.signal.aborted && listEpochRef.current === epoch) {
        setIsLoading(false);
      }
    }
  }, [
    debouncedSearch,
    statusFilter,
    typeFilter,
    applicationFilter,
    timeframeFilter,
    sortBy,
    sortOrder,
    page,
    limit,
  ]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadInterviews();
    return () => abortListRef.current?.abort();
  }, [loadInterviews]);

  const hasActiveFilters = Boolean(
    searchInput ||
      statusFilter ||
      typeFilter ||
      timeframeFilter !== 'all' ||
      applicationFilter
  );

  const handleClearFilters = () => {
    setSearchInput('');
    setStatusFilter('');
    setTypeFilter('');
    setTimeframeFilter('all');
    setApplicationFilter('');
    setSortBy('interviewDate');
    setSortOrder('asc');
    setPage(1);
  };

  const handleSaveInterview = async (payload) => {
    if (editingInterview) {
      const res = await interviewService.updateInterview(editingInterview.id, payload);
      setFeedback({ tone: 'success', message: res.message });
    } else {
      const res = await interviewService.createInterview(payload);
      setFeedback({ tone: 'success', message: res.message });
    }
    setFormModalOpen(false);
    setEditingInterview(null);
    await Promise.all([loadInterviews(), loadMetadata()]);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');

    try {
      await interviewService.deleteInterview(deleteTarget.id);
      const removedName = deleteTarget.round;
      setDeleteTarget(null);
      setDetailInterview(null);
      setFeedback({ tone: 'success', message: `Deleted interview "${removedName}".` });
      if (interviews.length === 1 && page > 1) {
        setPage((p) => p - 1);
      } else {
        await Promise.all([loadInterviews(), loadMetadata()]);
      }
    } catch (err) {
      setDeleteError(err?.message || 'Unable to delete interview.');
    } finally {
      setIsDeleting(false);
    }
  };

  const nowTs = Date.now();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
            Interviews
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Track upcoming rounds, meeting links, outcomes, and interview notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-surface-border bg-surface-card p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'list'
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'timeline'
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Timeline
            </button>
          </div>

          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setEditingInterview(null);
              setFormModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Schedule Interview
          </Button>
        </div>
      </div>

      {/* Stats */}
      {isStatsLoading && !stats ? (
        <StatGridSkeleton count={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Interviews"
            value={stats?.total ?? 0}
            subtitle="Across all applications"
            icon={Calendar}
            tone="brand"
          />
          <StatCard
            label="Upcoming (14d)"
            value={stats?.upcoming ?? 0}
            subtitle="Scheduled or rescheduled"
            icon={CalendarClock}
            tone="warning"
          />
          <StatCard
            label="Completed"
            value={stats?.completed ?? 0}
            subtitle="Finished rounds"
            icon={CheckCircle2}
            tone="success"
          />
          <StatCard
            label="Cancelled"
            value={stats?.cancelled ?? 0}
            subtitle="Cancelled sessions"
            icon={XCircle}
            tone="danger"
          />
        </div>
      )}

      {applications.length === 0 && !isStatsLoading && (
        <FormAlert
          tone="info"
          message="Add at least one application before scheduling an interview so rounds stay linked cleanly."
        />
      )}

      {/* Filters */}
      <div className="rounded-xl border border-surface-border bg-surface-card p-4 shadow-2xs space-y-3">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-4">
            <label htmlFor="interviews-search" className="sr-only">
              Search interviews by round or notes
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                aria-hidden="true"
              />
              <input
                id="interviews-search"
                type="search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
                placeholder="Search round or notes..."
                maxLength={120}
                className="block h-9 w-full rounded-lg border border-surface-border bg-surface-card pl-9 pr-9 text-sm text-ink-primary shadow-2xs placeholder:text-ink-muted focus-visible:border-brand-600 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-brand-500/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-2">
            <Select
              id="interview-timeframe-filter"
              aria-label="Filter by timeframe"
              value={timeframeFilter}
              onChange={(e) => {
                const nextTimeframe = e.target.value;
                setTimeframeFilter(nextTimeframe);
                setSortOrder(nextTimeframe === 'past' ? 'desc' : 'asc');
                setPage(1);
              }}
            >
              {INTERVIEW_TIMEFRAMES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-2">
            <Select
              id="interview-status-filter"
              aria-label="Filter by interview status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {INTERVIEW_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-2">
            <Select
              id="interview-type-filter"
              aria-label="Filter by interview type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Types</option>
              {INTERVIEW_TYPES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-2 md:col-span-2">
            <Select
              id="interview-sort-by"
              aria-label="Sort interviews by"
              containerClassName="flex-1"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
            >
              {INTERVIEW_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
                setPage(1);
              }}
              aria-label={`Sort direction: ${sortOrder}`}
              className="px-2.5 shrink-0"
            >
              <ArrowUpDown className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              <span className="text-xs uppercase font-semibold">{sortOrder}</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Select
            id="interview-application-filter"
            aria-label="Filter by application"
            containerClassName="w-full sm:w-72"
            value={applicationFilter}
            onChange={(e) => {
              setApplicationFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Applications</option>
            {applications.map((app) => (
              <option key={app.id} value={app.id}>
                {app.company} &mdash; {app.role}
              </option>
            ))}
          </Select>

          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={handleClearFilters}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {feedback && <FormAlert tone={feedback.tone} message={feedback.message} />}

      {errorMessage && (
        <div className="space-y-3">
          <FormAlert tone="error" title="Unable to load interviews" message={errorMessage} />
          <Button type="button" variant="secondary" size="sm" onClick={loadInterviews}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </Button>
        </div>
      )}

      {/* Listing / Empty / Timeline */}
      {isLoading && interviews.length === 0 ? (
        <ListSkeleton rows={5} />
      ) : !isLoading && !errorMessage && interviews.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={
            hasActiveFilters
              ? 'No interviews match your filters'
              : 'You have no interviews scheduled yet.'
          }
          description={
            hasActiveFilters
              ? 'Try changing the search term, status, or timeframe filter.'
              : 'Schedule interview rounds and keep meeting links and preparation notes organized.'
          }
          action={
            hasActiveFilters ? (
              <Button type="button" variant="secondary" onClick={handleClearFilters}>
                Clear filters
              </Button>
            ) : applications.length > 0 ? (
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setEditingInterview(null);
                  setFormModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Schedule Interview
              </Button>
            ) : (
              <Link
                to={ROUTES.APPLICATIONS_NEW}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Application First
              </Link>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {viewMode === 'timeline' ? (
            <div className="space-y-3">
              {interviews.map((item) => {
                const dt = formatDateTimeParts(item.interviewDate);
                const isUpcoming = new Date(item.interviewDate).getTime() >= nowTs;
                return (
                  <article
                    key={item.id}
                    className="relative flex flex-col gap-3 rounded-xl border border-surface-border bg-surface-card p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span
                        className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                          isUpcoming ? 'bg-brand-600' : 'bg-ink-muted'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-ink-primary">
                            {item.round}
                          </span>
                          <Badge tone={isUpcoming ? 'brand' : 'neutral'}>
                            {isUpcoming ? 'Upcoming' : 'Past'}
                          </Badge>
                          <Badge tone="neutral">{item.interviewType}</Badge>
                        </div>
                        <p className="text-xs font-medium text-ink-secondary">
                          {item.application?.company || 'Application'} &mdash;{' '}
                          {item.application?.role || ''}
                        </p>
                        <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {dt.date} at {dt.time}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <StatusBadge status={item.status} kind="interview" />
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailInterview(item)}
                          aria-label={`View ${item.round}`}
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingInterview(item);
                            setFormModalOpen(true);
                          }}
                          aria-label={`Edit ${item.round}`}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setDeleteError('');
                            setDeleteTarget(item);
                          }}
                          aria-label={`Delete ${item.round}`}
                          className="text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-hidden rounded-xl border border-surface-border bg-surface-card shadow-2xs">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-surface-border text-left text-sm">
                    <thead className="bg-surface-muted/70 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                      <tr>
                        <th scope="col" className="px-4 py-3">Company &amp; Role</th>
                        <th scope="col" className="px-4 py-3">Round</th>
                        <th scope="col" className="px-4 py-3">Date &amp; Time</th>
                        <th scope="col" className="px-4 py-3">Type</th>
                        <th scope="col" className="px-4 py-3">Status</th>
                        <th scope="col" className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-border">
                      {interviews.map((item) => {
                        const dt = formatDateTimeParts(item.interviewDate);
                        return (
                          <tr key={item.id} className="hover:bg-surface-muted/40 transition-colors">
                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-ink-primary">
                                {item.application?.company || 'Application'}
                              </p>
                              <p className="text-xs text-ink-secondary">
                                {item.application?.role || ''}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 font-medium text-ink-primary">
                              {item.round}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <p className="text-ink-primary">{dt.date}</p>
                              <p className="text-xs text-ink-secondary">{dt.time}</p>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <Badge tone="neutral">{item.interviewType}</Badge>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <StatusBadge status={item.status} kind="interview" />
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setDetailInterview(item)}
                                  aria-label={`View ${item.round}`}
                                  className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                                >
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingInterview(item);
                                    setFormModalOpen(true);
                                  }}
                                  aria-label={`Edit ${item.round}`}
                                  className="rounded-lg p-1.5 text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
                                >
                                  <Pencil className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError('');
                                    setDeleteTarget(item);
                                  }}
                                  aria-label={`Delete ${item.round}`}
                                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="grid gap-3 md:hidden">
                {interviews.map((item) => {
                  const dt = formatDateTimeParts(item.interviewDate);
                  return (
                    <article
                      key={item.id}
                      className="rounded-xl border border-surface-border bg-surface-card p-4 shadow-2xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold text-ink-primary">
                            {item.round}
                          </p>
                          <p className="truncate text-xs text-ink-secondary">
                            {item.application?.company || 'Application'} &mdash;{' '}
                            {item.application?.role || ''}
                          </p>
                        </div>
                        <StatusBadge status={item.status} kind="interview" />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
                        <Badge tone="neutral">{item.interviewType}</Badge>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                          {dt.date} at {dt.time}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-2 border-t border-surface-border pt-3">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setDetailInterview(item)}
                        >
                          View
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditingInterview(item);
                            setFormModalOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setDeleteError('');
                            setDeleteTarget(item);
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}

          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            total={pagination.total}
            limit={pagination.limit}
            hasNextPage={pagination.hasNextPage}
            hasPrevPage={pagination.hasPrevPage}
            isLoading={isLoading}
            onPageChange={(nextPage) => setPage(nextPage)}
            onLimitChange={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
          />
        </div>
      )}

      <InterviewFormModal
        isOpen={formModalOpen}
        interview={editingInterview}
        applications={applications}
        onClose={() => {
          setFormModalOpen(false);
          setEditingInterview(null);
        }}
        onSubmit={handleSaveInterview}
      />

      <InterviewDetailModal
        interview={detailInterview}
        onClose={() => setDetailInterview(null)}
        onEdit={(item) => {
          setDetailInterview(null);
          setEditingInterview(item);
          setFormModalOpen(true);
        }}
        onDelete={(item) => {
          setDeleteError('');
          setDeleteTarget(item);
        }}
      />

      <DeleteConfirmationDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete interview?"
        itemLabel={deleteTarget?.round || ''}
        description={
          deleteTarget
            ? `Deleting "${deleteTarget.round}" is permanent and cannot be undone.`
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

export default InterviewsPage;
