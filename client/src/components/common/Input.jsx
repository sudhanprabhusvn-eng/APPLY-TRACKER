import { forwardRef, useId } from 'react';
import { cn } from '../../utils/cn';

/**
 * Accessible form text input with integrated label, helper text, and error messaging.
 */
export const Input = forwardRef(function Input(
  {
    id,
    label,
    hint,
    error,
    className,
    containerClassName,
    type = 'text',
    ...props
  },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-ink-primary"
        >
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        type={type}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={cn(
          'block h-9 w-full rounded-lg border bg-surface-card px-3 text-sm text-ink-primary shadow-2xs transition-colors',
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

export default Input;
