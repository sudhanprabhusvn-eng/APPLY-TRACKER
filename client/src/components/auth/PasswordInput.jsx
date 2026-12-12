import { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../utils/cn.js';

/**
 * Accessible password field with integrated show/hide toggle using Lucide icons.
 */
export const PasswordInput = forwardRef(function PasswordInput(
  {
    id,
    label,
    hint,
    error,
    className,
    containerClassName,
    disabled = false,
    ...props
  },
  ref
) {
  const [showPassword, setShowPassword] = useState(false);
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
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          type={showPassword ? 'text' : 'password'}
          disabled={disabled}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={cn(
            'block h-9 w-full rounded-lg border bg-surface-card pl-3 pr-10 text-sm text-ink-primary shadow-2xs transition-colors',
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
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          disabled={disabled}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          aria-pressed={showPassword}
          className="absolute inset-y-0 right-0 flex items-center justify-center rounded-r-lg px-2.5 text-ink-muted transition-colors hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 disabled:pointer-events-none disabled:opacity-50"
        >
          {showPassword ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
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

export default PasswordInput;
