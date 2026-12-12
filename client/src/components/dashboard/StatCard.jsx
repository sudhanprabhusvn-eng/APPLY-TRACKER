import { Link } from 'react-router-dom';
import { cn } from '../../utils/cn.js';

const TONE_ICON_BG = {
  brand: 'bg-brand-50 text-brand-600 border-brand-200',
  success: 'bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
  warning: 'bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
  danger: 'bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
  neutral: 'bg-surface-muted text-ink-secondary border-surface-border',
};

/**
 * KPI statistic card optionally linking to a filtered workspace view.
 */
export function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  tone = 'brand',
  to,
}) {
  const content = (
    <div
      className={cn(
        'rounded-xl border border-surface-border bg-surface-card p-5 shadow-2xs transition-colors',
        to && 'hover:border-brand-500/50 hover:bg-surface-muted/30'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
          {label}
        </p>
        {Icon && (
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
              TONE_ICON_BG[tone] || TONE_ICON_BG.brand
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-ink-primary sm:text-3xl">
        {value}
      </p>
      {subtitle && (
        <p className="mt-1 text-xs text-ink-secondary">{subtitle}</p>
      )}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="block rounded-xl focus-visible:outline-none">
        {content}
      </Link>
    );
  }

  return content;
}

export default StatCard;
