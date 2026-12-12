import { cn } from '../../utils/cn.js';

/**
 * Visual form group section with heading and optional helper text.
 */
export function FormSection({ title, description, children, className }) {
  return (
    <div className={cn('space-y-4', className)}>
      {(title || description) && (
        <div className="border-b border-surface-border pb-2">
          {title && (
            <h3 className="text-sm font-semibold text-ink-primary">{title}</h3>
          )}
          {description && (
            <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>
          )}
        </div>
      )}
      {children}
    </div>
  );
}

export default FormSection;
