import { ArrowUpDown, RotateCcw, Search, X } from 'lucide-react';
import {
  APPLICATION_SORT_OPTIONS,
  APPLICATION_STATUSES,
  JOB_TYPES,
} from '../../utils/constants.js';
import { Button, Select } from '../common/index.js';

/**
 * Search, status/jobType filtering, sorting, and filter-reset controls for Applications.
 */
export function ApplicationsFilterBar({
  searchInput,
  status,
  jobType,
  sortBy,
  sortOrder,
  hasActiveFilters,
  onSearchChange,
  onClearSearch,
  onStatusChange,
  onJobTypeChange,
  onSortByChange,
  onToggleSortOrder,
  onClearFilters,
}) {
  return (
    <div className="rounded-xl border border-surface-border bg-surface-card p-4 shadow-2xs space-y-3">
      <div className="grid gap-3 md:grid-cols-12">
        {/* Search Input */}
        <div className="md:col-span-5">
          <label htmlFor="applications-search" className="sr-only">
            Search applications by company or job role
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="applications-search"
              type="search"
              value={searchInput}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search company or job title..."
              maxLength={120}
              className="block h-9 w-full rounded-lg border border-surface-border bg-surface-card pl-9 pr-9 text-sm text-ink-primary shadow-2xs placeholder:text-ink-muted focus-visible:border-brand-600 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-brand-500/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:bg-surface-muted hover:text-ink-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Status Filter */}
        <div className="md:col-span-2">
          <Select
            id="filter-status"
            aria-label="Filter by status"
            value={status}
            onChange={(event) => onStatusChange(event.target.value)}
          >
            <option value="">All Statuses</option>
            {APPLICATION_STATUSES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>

        {/* Job Type Filter */}
        <div className="md:col-span-2">
          <Select
            id="filter-job-type"
            aria-label="Filter by job type"
            value={jobType}
            onChange={(event) => onJobTypeChange(event.target.value)}
          >
            <option value="">All Job Types</option>
            {JOB_TYPES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </div>

        {/* Sort & Direction */}
        <div className="flex items-center gap-2 md:col-span-3">
          <Select
            id="sort-by"
            aria-label="Sort applications by"
            containerClassName="flex-1"
            value={sortBy}
            onChange={(event) => onSortByChange(event.target.value)}
          >
            {APPLICATION_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>

          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onToggleSortOrder}
            aria-label={`Sort order: ${sortOrder === 'asc' ? 'Ascending' : 'Descending'}. Click to toggle.`}
            title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            className="px-2.5 shrink-0"
          >
            <ArrowUpDown className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            <span className="text-xs uppercase font-semibold">{sortOrder}</span>
          </Button>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}

export default ApplicationsFilterBar;
