import { cn } from '../../utils/cn.js';

export function SkeletonBox({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-surface-muted', className)}
    />
  );
}

export function StatGridSkeleton({ count = 4 }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Loading statistics">
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-xl border border-surface-border bg-surface-card p-5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <SkeletonBox className="h-4 w-24" />
            <SkeletonBox className="h-8 w-8 rounded-lg" />
          </div>
          <SkeletonBox className="h-8 w-16" />
          <SkeletonBox className="h-3 w-32" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 5 }) {
  return (
    <div
      className="rounded-xl border border-surface-border bg-surface-card divide-y divide-surface-border"
      aria-label="Loading records"
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3 flex-1">
            <SkeletonBox className="h-9 w-9 rounded-lg shrink-0" />
            <div className="space-y-2 flex-1 max-w-md">
              <SkeletonBox className="h-4 w-2/3" />
              <SkeletonBox className="h-3 w-1/2" />
            </div>
          </div>
          <SkeletonBox className="h-6 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}
