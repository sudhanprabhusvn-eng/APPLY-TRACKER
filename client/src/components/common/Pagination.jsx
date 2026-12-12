import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button.jsx';
import { Select } from './Select.jsx';

const DEFAULT_PAGE_SIZES = [5, 10, 20, 50];

/**
 * Accessible server-backed pagination bar with page navigation and optional page-size control.
 */
export function Pagination({
  page = 1,
  totalPages = 1,
  total = 0,
  limit = 10,
  hasNextPage = false,
  hasPrevPage = false,
  isLoading = false,
  onPageChange,
  onLimitChange,
  pageSizes = DEFAULT_PAGE_SIZES,
}) {
  const safeTotalPages = Math.max(1, totalPages || 1);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-surface-border bg-surface-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
        <span>
          Page <strong className="text-ink-primary">{page}</strong> of{' '}
          <strong className="text-ink-primary">{safeTotalPages}</strong>
        </span>
        <span aria-hidden="true">&middot;</span>
        <span>
          <strong className="text-ink-primary">{total}</strong> total{' '}
          {total === 1 ? 'record' : 'records'}
        </span>
        {onLimitChange && (
          <div className="flex items-center gap-2 ml-1">
            <label htmlFor="pagination-limit" className="text-xs text-ink-muted">
              Per page
            </label>
            <Select
              id="pagination-limit"
              value={String(limit)}
              onChange={(event) => onLimitChange(Number(event.target.value))}
              disabled={isLoading}
              className="h-7 w-20 px-2 text-xs"
            >
              {pageSizes.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onPageChange?.(page - 1)}
          disabled={isLoading || !hasPrevPage || page <= 1}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => onPageChange?.(page + 1)}
          disabled={isLoading || !hasNextPage}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

export default Pagination;
