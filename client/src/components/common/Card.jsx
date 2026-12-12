import { cn } from '../../utils/cn';

/**
 * Surface container card for dashboard panels, forms, and lists.
 */
export function Card({ className, children, ...props }) {
  return (
    <section
      className={cn(
        'rounded-xl border border-surface-border bg-surface-card shadow-2xs',
        className
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function CardHeader({ className, title, description, actions, children }) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-start justify-between gap-4 border-b border-surface-border px-5 py-4',
        className
      )}
    >
      {children || (
        <>
          <div className="space-y-0.5">
            {title && (
              <h2 className="text-base font-semibold tracking-tight text-ink-primary">
                {title}
              </h2>
            )}
            {description && (
              <p className="text-sm text-ink-secondary">{description}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </>
      )}
    </div>
  );
}

export function CardContent({ className, children }) {
  return <div className={cn('p-5', className)}>{children}</div>;
}

export default Card;
