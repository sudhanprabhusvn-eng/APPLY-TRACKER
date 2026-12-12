import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { Card, CardContent } from '../components/common';
import { ROUTES } from '../utils/routes';

/**
 * Fallback view rendered when no route matches the current URL path.
 */
export function NotFoundPage() {
  useDocumentTitle('Page Not Found');
  const location = useLocation();

  return (
    <div className="mx-auto max-w-lg py-12">
      <Card>
        <CardContent className="space-y-4 text-center py-8">
          <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-surface-muted text-ink-secondary">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-ink-primary">Page not found</h1>
            <p className="text-sm text-ink-secondary">
              No route is configured for{' '}
              <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-xs">
                {location.pathname}
              </code>
              .
            </p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              to={ROUTES.HOME}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 text-sm font-medium text-ink-primary shadow-2xs hover:bg-surface-muted"
            >
              <ArrowLeft className="h-4 w-4 text-ink-muted" aria-hidden="true" />
              System Status
            </Link>
            <Link
              to={ROUTES.DASHBOARD}
              className="inline-flex h-9 items-center rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
            >
              Dashboard
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default NotFoundPage;
