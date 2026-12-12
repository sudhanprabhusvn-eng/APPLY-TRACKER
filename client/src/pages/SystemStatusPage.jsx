import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, RefreshCw, ServerCrash } from 'lucide-react';
import { API_BASE_URL, checkApiHealth } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { Badge, Button, Card, CardContent, CardHeader } from '../components/common';
import { ROUTES } from '../utils/routes';

const STACK_CHECKS = [
  {
    name: 'Frontend Runtime',
    detail: 'React 19 + Vite (JavaScript ES Modules)',
    state: 'Ready',
  },
  {
    name: 'Styling Engine',
    detail: 'Tailwind CSS v4 (@tailwindcss/vite + CSS tokens)',
    state: 'Ready',
  },
  {
    name: 'Client Routing',
    detail: 'React Router v7 route foundation (/login, /dashboard, /applications, ...)',
    state: 'Ready',
  },
  {
    name: 'HTTP Client',
    detail: `Axios withCredentials enabled (${API_BASE_URL})`,
    state: 'Ready',
  },
  {
    name: 'Backend API & Database',
    detail: 'Auth, Applications, Interviews, Analytics & Profile APIs',
    state: 'Active',
  },
  {
    name: 'Workspace UI & Security',
    detail: 'Protected sessions, Dashboard, CRUD, CSV Export & Theme preferences',
    state: 'Ready',
  },
];

/**
 * Preserved ApplyTrack API & architecture verification screen mounted at '/'.
 */
export function SystemStatusPage() {
  useDocumentTitle('System Status');

  const [healthState, setHealthState] = useState({
    status: 'checking',
    payload: null,
    error: null,
  });
  const abortControllerRef = useRef(null);

  const runHealthCheck = useCallback(async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setHealthState({ status: 'checking', payload: null, error: null });
    try {
      const data = await checkApiHealth(controller.signal);
      if (!controller.signal.aborted) {
        setHealthState({ status: 'connected', payload: data, error: null });
      }
    } catch (err) {
      if (err.isCanceled || err.code === 'ERR_CANCELED' || controller.signal.aborted) {
        return;
      }
      setHealthState({
        status: 'error',
        payload: null,
        error: err.message || 'Unable to reach backend API',
      });
    }
  }, []);

  useEffect(() => {
    runHealthCheck();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [runHealthCheck]);

  const statusMeta = {
    checking: { label: 'Checking API...', tone: 'warning' },
    connected: { label: 'API Connected', tone: 'success' },
    error: { label: 'API Unreachable', tone: 'danger' },
  }[healthState.status];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Frontend Foundation &amp; API Health
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Verifies Vite, Tailwind CSS v4, React Router, and Axios connectivity against the ApplyTrack backend.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={ROUTES.DASHBOARD}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 text-sm font-medium text-ink-primary shadow-2xs hover:bg-surface-muted"
          >
            Dashboard Route
            <ArrowRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
          </Link>
          <Link
            to={ROUTES.LOGIN}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 text-sm font-medium text-white shadow-xs hover:bg-brand-700"
          >
            Login Route
          </Link>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Backend Connectivity Check"
          description="Requests /health with HTTP-only cookie credentials enabled."
          actions={<Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>}
        />
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-surface-border bg-surface-muted/60 p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
                Health Endpoint
              </p>
              <p className="mt-0.5 font-mono text-sm text-ink-primary">
                GET {API_BASE_URL}/health
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={runHealthCheck}
              disabled={healthState.status === 'checking'}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${healthState.status === 'checking' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {healthState.status === 'checking' ? 'Checking...' : 'Re-check Health'}
            </Button>
          </div>

          {healthState.payload && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Live Response
              </div>
              <pre className="mt-2 overflow-x-auto font-mono text-xs text-emerald-900">
                {JSON.stringify(healthState.payload, null, 2)}
              </pre>
            </div>
          )}

          {healthState.error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
              <ServerCrash className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <div>
                <p className="font-semibold">Connection failed</p>
                <p className="mt-0.5">{healthState.error}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Architecture Checklist"
          description="Current status of frontend and backend layers."
        />
        <CardContent className="divide-y divide-surface-border py-2">
          {STACK_CHECKS.map((item) => (
            <div
              key={item.name}
              className="flex flex-wrap items-center justify-between gap-2 py-3.5"
            >
              <div>
                <p className="text-sm font-medium text-ink-primary">{item.name}</p>
                <p className="text-xs text-ink-secondary">{item.detail}</p>
              </div>
              <Badge
                tone={
                  item.state === 'Ready' || item.state === 'Active'
                    ? 'success'
                    : 'neutral'
                }
              >
                {item.state}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default SystemStatusPage;
