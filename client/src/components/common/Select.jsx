import { forwardRef, useId } from 'react';
import { cn } from '../../utils/cn';

/**
 * Accessible form select control matching Input styling and validation states.
 */
export const Select = forwardRef(function Select(
  {
    id,
    label,
    hint,
    error,
    className,
    containerClassName,
    children,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const selectId = id || generatedId;
  const hintId = hint ? `${selectId}-hint` : undefined;
  const errorId = error ? `${selectId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-ink-primary"
        >
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={cn(
          'block h-9 w-full rounded-lg border bg-surface-card px-3 text-sm text-ink-primary shadow-2xs transition-colors',
          'focus-visible:outline-none focus-visible:ring-3',
          'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted',
          error
            ? 'border-rose-400 focus-visible:border-rose-500 focus-visible:ring-rose-500/20'
            : 'border-surface-border focus-visible:border-brand-600 focus-visible:ring-brand-500/20',
          className
        )}
        {...props}
      >
        {children}
      </select>
      {error && (
        <p id={errorId} className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="text-xs text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
});

export default Select;
