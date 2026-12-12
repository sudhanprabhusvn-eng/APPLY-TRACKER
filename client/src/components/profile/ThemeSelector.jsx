import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '../../utils/cn.js';

const THEME_OPTIONS = [
  {
    value: 'system',
    label: 'System',
    description: 'Match OS appearance',
    icon: Monitor,
  },
  {
    value: 'light',
    label: 'Light',
    description: 'Clean bright workspace',
    icon: Sun,
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-glare dark interface',
    icon: Moon,
  },
];

/**
 * Accessible radio group for backend-supported theme preferences (`system | light | dark`).
 */
export function ThemeSelector({
  value = 'system',
  onChange,
  disabled = false,
  error = '',
}) {
  return (
    <div className="space-y-2">
      <div
        role="radiogroup"
        aria-label="Theme preference"
        className="grid gap-3 sm:grid-cols-3"
      >
        {THEME_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isSelected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => onChange?.(option.value)}
              className={cn(
                'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors',
                'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-brand-500/30',
                'disabled:pointer-events-none disabled:opacity-50',
                isSelected
                  ? 'border-brand-600 bg-brand-50/70'
                  : 'border-surface-border bg-surface-card hover:bg-surface-muted/60'
              )}
            >
              <span
                className={cn(
                  'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                  isSelected
                    ? 'border-brand-200 bg-brand-600 text-white'
                    : 'border-surface-border bg-surface-muted text-ink-secondary'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink-primary">
                  {option.label}
                </span>
                <span className="block text-xs text-ink-secondary">
                  {option.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {error && (
        <p className="text-xs font-medium text-rose-600">{error}</p>
      )}
    </div>
  );
}

export default ThemeSelector;
