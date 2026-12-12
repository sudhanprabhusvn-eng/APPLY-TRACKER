# ApplyTrack — Testing Guide

ApplyTrack uses Node.js's built-in test runner (`node:test`) across both backend and frontend packages, avoiding heavy third-party test runner overhead while testing real schemas, middleware, HTTP routes, Axios contracts, and React 19 UI rendering.

---

## 1. Backend Tests (`server/`)

```powershell
cd ApplyTrack\server

# Unit, schema, validation, security, CSV & mock-session transaction tests (no DB required)
npm run test:unit

# Live MongoDB Atlas integration & transaction concurrency tests (requires server/.env)
$env:REQUIRE_LIVE_DB_TESTS='true'
npm run test:integration

# Full backend suite (unit + integration)
$env:REQUIRE_LIVE_DB_TESTS='true'
npm test
```

### Backend Coverage Breakdown

- **Unit Suites (`server/tests/*.unit.test.js`):**
  - `auth.unit.test.js`: DB connection, JWT/cookie utils, Zod auth schemas, `User` model, registration/login/logout services, CSRF fail-closed checks, dual-credential rejection (`401`), rate limiting (`429`), `/api/health`, `503` DB-down guards.
  - `profile.unit.test.js`: `updateProfile` & `changePassword` validation, service-level empty update guard, atomic CAS race handling (`409`), 72-byte multibyte bcrypt enforcement, password-change rate limiting (`429`), Bearer vs cookie token rotation.
  - `applications.unit.test.js`: strict date/calendar validation, Mongoose schema defaults/bounds, service sorting/filtering/pagination/regex escaping, HTTP CRUD, IDOR isolation, PUT removal (`404`).
  - `applicationsExport.unit.test.js`: CSV escaping, spreadsheet formula neutralization, `.strict()` query bounds, HTTP headers, and DB-down `503`.
  - `interviews.unit.test.js`: interview validation, mock-session propagation, transaction rollback, retry/exhausted conflict (`409`/`503`), topology verification fail-closed checks.
  - `analytics.unit.test.js`: dashboard query validation, user ObjectId aggregation scoping, zero-filling, UTC monthly trend, deadline/interview rules, division-by-zero rate safety.
  - `productionHardening.unit.test.js`: production env validation (`validateRuntimeEnvironment`), `COOKIE_SAMESITE=none` `Secure` enforcement, `X-Request-Id` tracing, `/api/health/ready` (`503` without DB), and secret redaction in `logger`.
- **Integration Suites (`server/tests/*.integration.test.js`, real MongoDB Atlas):**
  - Require `MONGODB_URI` and `JWT_SECRET` (set `REQUIRE_LIVE_DB_TESTS=true` so missing credentials fail rather than skipping).
  - Verify live CRUD, ownership isolation, `20x` concurrent `createInterview` vs `deleteApplication` and `updateInterview` reassignment races, live analytics aggregations, CSV export pagination completeness, profile updates, and CAS password rotation + logout revocation.

---

## 2. Frontend Tests (`client/`)

```powershell
cd ApplyTrack\client

# Run all frontend unit, validation, service, component & route-guard tests
npm test

# Verify production Vite bundle build
npm run build
```

### Frontend Coverage Breakdown

- `authService.test.mjs`: `apiClient` `withCredentials: true`, `/health`, `/auth/me`, `login`, `register` (`authenticated: false`), `logout`, protected `401` listener, network errors, and throwing Web Storage proxies proving zero `localStorage`/`sessionStorage` token access.
- `authValidation.test.mjs`: login & registration form validation, 72-byte UTF-8 limit, password mismatch, backend field error extraction.
- `routingAndSession.test.mjs`: React 19 SSR + `MemoryRouter` route tests for `ProtectedRoute`, `GuestRoute`, loading screens, `AppLayout` user info & logout, `LoginPage` post-logout/failed-logout/`401` banners, public `/`, `*` `NotFoundPage`, and open-redirect/loop protection.
- `dashboard.test.mjs`: `dashboardService`, KPI `StatCard`, empty states, `RecentApplicationsCard`, `UpcomingInterviewsCard`, `UpcomingDeadlinesCard`, `StatusOverviewChart`, and `DashboardPage`.
- `applications.test.mjs`: `applicationService` list/filter/sort/pagination/CRUD & CSV text-error normalization, `validateApplicationForm` (including edit applied-date rule), table/mobile cards, `ApplicationsFilterBar`, `ApplicationForm`, `DeleteConfirmationDialog`.
- `interviews.test.mjs`: `interviewService`, `validateInterviewForm` (date/time ISO construction & URL checks), modals, and `InterviewsPage`.
- `analytics.test.mjs`: `analyticsService` division-by-zero protection, zero-filled status/jobType/interview series, `MonthlyTrendChart`, `DistributionChartCard`, `AnalyticsPage`.
- `profile.test.mjs`: `profileService` allowlist updates & password rotation errors, `validateProfileForm`, `validatePasswordChangeForm` (72-byte ceiling & sameness), theme resolver, `ProfilePage`, and `SettingsPage`.

> **Note on Sequential Execution (Windows):** Avoid running backend `npm run test:unit` and `npm test` concurrently in separate terminals on memory-constrained Windows environments; run them sequentially.

---

## 3. Continuous Integration

- [`.github/workflows/backend-tests.yml`](../.github/workflows/backend-tests.yml): Runs `npm run test:unit` automatically on push/PR (`master`/`main`); runs `npm run test:integration` with `REQUIRE_LIVE_DB_TESTS=true` when `vars.ENABLE_LIVE_DB_TESTS == 'true'` and secrets (`MONGODB_URI`, `JWT_SECRET`) are configured.
- [`.github/workflows/frontend-tests.yml`](../.github/workflows/frontend-tests.yml): Runs `npm test` and `npm run build` for `client/` on push/PR (`master`/`main`).
