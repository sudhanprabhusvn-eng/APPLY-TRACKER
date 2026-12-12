import { forwardRef, useId } from 'react';
import { cn } from '../../utils/cn.js';

/**
 * Accessible multiline textarea with integrated label, hint, and error state.
 */
export const Textarea = forwardRef(function Textarea(
  {
    id,
    label,
    hint,
    error,
    rows = 4,
    className,
    containerClassName,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const textareaId = id || generatedId;
  const hintId = hint ? `${textareaId}-hint` : undefined;
  const errorId = error ? `${textareaId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-sm font-medium text-ink-primary"
        >
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={cn(
          'block w-full rounded-lg border bg-surface-card px-3 py-2 text-sm text-ink-primary shadow-2xs transition-colors',
          'placeholder:text-ink-muted',
          'focus-visible:outline-none focus-visible:ring-3',
          'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-ink-muted',
          error
            ? 'border-rose-400 focus-visible:border-rose-500 focus-visible:ring-rose-500/20'
            : 'border-surface-border focus-visible:border-brand-600 focus-visible:ring-brand-500/20',
          className
        )}
        {...props}
      />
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

export default Textarea;
