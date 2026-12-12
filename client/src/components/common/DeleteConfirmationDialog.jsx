import { useEffect } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { Button } from './Button.jsx';

/**
 * Accessible confirmation modal for permanent destructive actions (e.g., deleting applications or interviews).
 */
export function DeleteConfirmationDialog({
  isOpen,
  title = 'Delete item',
  itemLabel = '',
  description,
  confirmLabel = 'Delete permanently',
  isDeleting = false,
  errorMessage = '',
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isDeleting) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-dialog-title"
      aria-describedby="delete-dialog-description"
    >
      <div
        className="fixed inset-0 bg-stone-950/45 backdrop-blur-2xs"
        onClick={() => {
          if (!isDeleting) onCancel?.();
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-xl border border-surface-border bg-surface-card p-6 shadow-xl">
        <button
          type="button"
          onClick={onCancel}
          disabled={isDeleting}
          aria-label="Close confirmation dialog"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink-primary disabled:opacity-50"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 border border-rose-200">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-2 pr-4">
            <h2
              id="delete-dialog-title"
              className="text-base font-semibold text-ink-primary"
            >
              {title}
            </h2>
            <p
              id="delete-dialog-description"
              className="text-sm text-ink-secondary leading-relaxed"
            >
              {description ||
                `This action is permanent and cannot be undone.${
                  itemLabel ? ` "${itemLabel}" will be permanently removed.` : ''
                }`}
            </p>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {errorMessage}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={isDeleting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Deleting...
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default DeleteConfirmationDialog;
