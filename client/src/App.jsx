import { useCallback, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { API_BASE_URL, checkApiHealth } from './services/api';

function EnvironmentVerificationPage() {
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
      if (err.code === 'ERR_CANCELED' || controller.signal.aborted) {
        return;
      }
      const message =
        err.response?.data?.message || err.message || 'Unable to reach backend API';
      setHealthState({ status: 'error', payload: null, error: message });
    }
  }, []);

  useEffect(() => {
    runHealthCheck();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [runHealthCheck]);

  const statusBadge = {
    checking: {
      label: 'Checking API...',
      classes: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    connected: {
      label: 'API Connected',
      classes: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    error: {
      label: 'API Unreachable',
      classes: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    },
  }[healthState.status];

  const foundationChecks = [
    { name: 'Frontend Runtime', detail: 'React + Vite (JavaScript ES Modules)', state: 'Ready' },
    { name: 'Styling Engine', detail: 'Tailwind CSS v4 (@tailwindcss/vite)', state: 'Ready' },
    { name: 'Client Routing', detail: 'React Router (BrowserRouter configured)', state: 'Ready' },
    { name: 'HTTP Client', detail: `Axios configured (${API_BASE_URL})`, state: 'Ready' },
    { name: 'Database Layer', detail: 'MongoDB integration scheduled for Phase 2', state: 'Pending Phase 2' },
    { name: 'Authentication & CRUD', detail: 'User auth, applications, and interviews', state: 'Pending Phase 2' },
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto max-w-4xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center font-semibold text-indigo-300">
              AT
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-white">ApplyTrack</h1>
              <p className="text-xs text-slate-400">
                Internship &amp; Job Application Management System
              </p>
            </div>
          </div>
          <span className="inline-flex items-center rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
            Phase 1 — Environment Verification
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-10 space-y-6">
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">
                Temporary Foundation Screen
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-white">
                Backend Connectivity &amp; Stack Check
              </h2>
              <p className="mt-2 text-sm text-slate-300 max-w-2xl">
                This temporary screen verifies the MERN foundation setup before application
                features, authentication, and MongoDB persistence are built in Phase 2.
              </p>
            </div>
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${statusBadge.classes}`}
            >
              {statusBadge.label}
            </span>
          </div>

          <div className="mt-6 rounded-lg border border-slate-800 bg-slate-950/80 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-400">Health Endpoint</p>
                <p className="mt-0.5 font-mono text-sm text-slate-200">
                  GET {API_BASE_URL}/health
                </p>
              </div>
              <button
                type="button"
                onClick={runHealthCheck}
                disabled={healthState.status === 'checking'}
                className="rounded-lg border border-indigo-500/40 bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                {healthState.status === 'checking' ? 'Checking...' : 'Re-check Health'}
              </button>
            </div>

            {healthState.payload && (
              <pre className="mt-4 overflow-x-auto rounded-md border border-emerald-500/20 bg-emerald-950/20 p-3 font-mono text-xs text-emerald-300">
                {JSON.stringify(healthState.payload, null, 2)}
              </pre>
            )}

            {healthState.error && (
              <div className="mt-4 rounded-md border border-rose-500/25 bg-rose-950/25 p-3 text-xs text-rose-300">
                Connection error: {healthState.error}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <h3 className="text-base font-semibold text-white">Foundation Status</h3>
          <div className="mt-4 divide-y divide-slate-800">
            {foundationChecks.map((item) => (
              <div
                key={item.name}
                className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <p className="text-sm font-medium text-slate-200">{item.name}</p>
                  <p className="text-xs text-slate-400">{item.detail}</p>
                </div>
                <span
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    item.state === 'Ready'
                      ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                      : 'bg-slate-800 text-slate-300 border border-slate-700'
                  }`}
                >
                  {item.state}
                </span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        ApplyTrack Foundation &middot; Frigga Cloud Software Developer Internship Assessment
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<EnvironmentVerificationPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
