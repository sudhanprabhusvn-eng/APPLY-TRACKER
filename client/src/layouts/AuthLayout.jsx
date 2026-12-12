import { Link, Outlet } from 'react-router-dom';
import { BriefcaseBusiness, ArrowLeft } from 'lucide-react';
import { ROUTES } from '../utils/routes';

/**
 * Centered SaaS layout shell used for authentication routes (/login, /register).
 */
export function AuthLayout() {
  return (
    <div className="min-h-screen bg-surface-canvas flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          to={ROUTES.HOME}
          className="inline-flex items-center gap-2.5 rounded-lg text-ink-primary hover:opacity-90"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white shadow-xs">
            <BriefcaseBusiness className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-base font-semibold tracking-tight text-ink-primary">
              ApplyTrack
            </span>
            <span className="block text-xs text-ink-muted">
              Application Workspace
            </span>
          </span>
        </Link>

        <Link
          to={ROUTES.DASHBOARD}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Workspace
        </Link>
      </div>

      <main className="mx-auto my-8 w-full max-w-md">
        <Outlet />
      </main>

      <footer className="mx-auto w-full max-w-md text-center text-xs text-ink-muted">
        ApplyTrack &middot; Career &amp; Interview Workspace
      </footer>
    </div>
  );
}

export default AuthLayout;
