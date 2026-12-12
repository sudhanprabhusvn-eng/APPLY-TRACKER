# ApplyTrack — Release Notes

## Release 1.0.0-rc1 (Phase 1–6 Complete)

### Phase 1 — Project Foundation
- Initialized monorepo workspace (`client/`, `server/`, `docs/`, `screenshots/`), React 19 + Vite 6 + Tailwind CSS v4 frontend, and Express ES modules backend with Helmet, CORS, and `/api/health`.

### Phase 2 — Authentication & Session Architecture
- Added MongoDB Atlas Mongoose connection, `User` schema, bcryptjs password hashing, HS256 JWT signing/verification, HTTP-only cookie sessions (`applytrack_token`), `GET /api/auth/me`, `POST /api/auth/logout`, and fail-closed CSRF verification.

### Phase 3 — Core Backend API Modules & Hardening
- **Applications:** Full CRUD (`POST`, `GET`, `GET /:id`, `PATCH /:id`, `DELETE /:id`) with debounced search compatibility, status/jobType filtering, deterministic sorting, bounded pagination, strict Zod/ObjectId validation, IDOR protection, and CSV export (`GET /api/applications/export`) with spreadsheet formula-injection protection.
- **Interviews:** CRUD (`POST`, `GET`, `GET /:id`, `PATCH /:id`, `DELETE /:id`), timeframe (`all | upcoming | past`), parent application ownership locks, and fail-closed MongoDB transactions for cascade deletion and reassignment.
- **Dashboard Analytics:** User-scoped MongoDB aggregation pipelines (`GET /api/analytics`) providing totals, conversion rates, zero-filled status/jobType/interview breakdowns, UTC monthly trends, upcoming deadlines, upcoming interviews, and recent applications.
- **Profile, Password & Security Hardening (F1–F8):** `PATCH /api/profile` (`name`, `themePreference`), atomic CAS `PATCH /api/auth/password` with Bearer/cookie token rotation, per-user+IP password rate limiting, dual-credential `401` rejection, global `tokenVersion` revocation on logout, and 72-byte UTF-8 password enforcement.

### Phase 4 — Frontend Architecture & Auth Integration
- Established SaaS design tokens, Axios `withCredentials: true` client with normalized `ApiError` + `401` session-expiry handling, `AuthContext` / `useAuth` (StrictMode-deduplicated `/api/auth/me`), `LoginPage`, `RegisterPage`, `ProtectedRoute`, `GuestRoute`, `AppLayout`, and `AuthLayout`.

### Phase 5 — Complete Frontend Application Modules (Modules 1–6)
- **Dashboard (`/dashboard`):** Live KPI summary cards, status overview chart, recent applications, upcoming interviews, and upcoming/overdue deadlines.
- **Applications (`/applications`):** Desktop table + mobile cards, debounced search, filters, sorting, server pagination, CSV export download, and permanent delete dialog.
- **Application Management (`/applications/new`, `/applications/:id`, `/applications/:id/edit`):** Reusable form controls, strict date/URL validation, full CRUD flow.
- **Interviews (`/interviews`):** Summary metrics, list + timeline toggle, multi-filter toolbar, create/edit/detail modals, confirmed delete.
- **Analytics (`/analytics`):** Overview performance rates, trailing months & horizon filters, Recharts trend, status donut, job-type bar, and interview outcome/format visualizations.
- **Profile & Settings (`/profile`, `/settings`):** Profile name editing, read-only email display, password rotation form, and live `system` / `light` / `dark` theme persistence.

### Phase 6 — Production Readiness, Hardening & Deployment Prep
- Unified multi-origin `CLIENT_URL` normalization shared across CORS and CSRF (`server/src/config/env.js`).
- Added configurable cross-origin cookie `COOKIE_SAMESITE` (`lax` / `strict` / `none` with enforced `Secure`) and strict production startup validation (`validateRuntimeEnvironment`).
- Added `X-Request-Id` request correlation, redacted structured JSON logging (`logger.js`), and database readiness probe (`GET /api/health/ready`).
- Added React top-level `ErrorBoundary`, CSS `prefers-reduced-motion` accessibility support, Vite vendor/chart chunk splitting, Vercel SPA rewrite (`client/vercel.json`), Render Blueprint (`render.yaml`), CI frontend pipeline (`.github/workflows/frontend-tests.yml`), and comprehensive documentation (`DEPLOYMENT.md`, `SECURITY.md`, `TESTING.md`, `ENVIRONMENT_SETUP.md`, `RELEASE_NOTES.md`).
