import { Loader2 } from 'lucide-react';

/**
 * Accessible loading placeholder rendered while AuthContext resolves the initial session.
 */
export function RouteLoadingScreen({ message = 'Checking your session...' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-surface-canvas flex flex-col items-center justify-center px-4 text-center"
    >
      <div className="flex flex-col items-center gap-3 rounded-xl border border-surface-border bg-surface-card px-8 py-6 shadow-2xs">
        <Loader2 className="h-6 w-6 animate-spin text-brand-600" aria-hidden="true" />
        <p className="text-sm font-medium text-ink-primary">{message}</p>
        <p className="text-xs text-ink-muted">ApplyTrack Session Verification</p>
      </div>
    </div>
  );
}

export default RouteLoadingScreen;
