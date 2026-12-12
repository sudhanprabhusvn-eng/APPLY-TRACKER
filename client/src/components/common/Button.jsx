import { forwardRef } from 'react';
import { cn } from '../../utils/cn';

const VARIANT_CLASSES = {
  primary:
    'bg-brand-600 text-white border-transparent shadow-xs hover:bg-brand-700 focus-visible:ring-brand-500/30',
  secondary:
    'bg-surface-card text-ink-primary border-surface-border shadow-xs hover:bg-surface-muted focus-visible:ring-stone-400/30',
  ghost:
    'bg-transparent text-ink-secondary border-transparent hover:bg-surface-muted hover:text-ink-primary focus-visible:ring-stone-400/30',
  danger:
    'bg-rose-600 text-white border-transparent shadow-xs hover:bg-rose-700 focus-visible:ring-rose-500/30',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-10 px-5 text-sm gap-2',
};

/**
 * Reusable SaaS button component supporting visual variants, sizes, and accessible focus states.
 */
export const Button = forwardRef(function Button(
  {
    type = 'button',
    variant = 'primary',
    size = 'md',
    className,
    disabled = false,
    children,
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center rounded-lg border font-medium transition-colors',
        'focus-visible:outline-none focus-visible:ring-3',
        'disabled:pointer-events-none disabled:opacity-50',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});

export default Button;
