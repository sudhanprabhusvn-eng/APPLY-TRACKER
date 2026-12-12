import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { cn } from '../../utils/cn.js';

const TONE_STYLES = {
  error: {
    container: 'border-rose-200 bg-rose-50 text-rose-800',
    icon: AlertCircle,
    iconClass: 'text-rose-600',
    role: 'alert',
  },
  success: {
    container: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    icon: CheckCircle2,
    iconClass: 'text-emerald-600',
    role: 'status',
  },
  info: {
    container: 'border-brand-200 bg-brand-50 text-brand-900',
    icon: Info,
    iconClass: 'text-brand-600',
    role: 'status',
  },
};

/**
 * Accessible alert banner used across auth forms for backend errors and status feedback.
 */
export function FormAlert({ tone = 'error', title, message, className }) {
  if (!message && !title) return null;

  const config = TONE_STYLES[tone] || TONE_STYLES.error;
  const Icon = config.icon;

  return (
    <div
      role={config.role}
      aria-live="polite"
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs sm:text-sm',
        config.container,
        className
      )}
    >
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', config.iconClass)} aria-hidden="true" />
      <div className="space-y-0.5 leading-relaxed">
        {title && <p className="font-semibold">{title}</p>}
        {message && <p>{message}</p>}
      </div>
    </div>
  );
}

export default FormAlert;
