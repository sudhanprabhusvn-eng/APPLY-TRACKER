# ApplyTrack — Internship & Job Application Tracker

> **Frigga Cloud — Software Developer Intern Practical Assessment**
>
> Built with the **MERN Stack** (`MongoDB Atlas`, `Express.js`, `React 19`, `Node.js`)

ApplyTrack is a full-stack job and internship application management workspace built to replace scattered spreadsheets, sticky notes, and buried confirmation emails with one structured, reliable tracker.

---

## Table of Contents

1. [Problem & Solution](#problem--solution)
2. [Core Features](#core-features)
3. [How Frontend, Backend & MongoDB Atlas Work Together](#how-frontend-backend--mongodb-atlas-work-together)
4. [Tech Stack](#tech-stack)
5. [Project Structure](#project-structure)
6. [REST API Overview](#rest-api-overview)
7. [Local Setup & Running the App](#local-setup--running-the-app)
8. [Testing & Verification](#testing--verification)
9. [Screenshots](#screenshots)
10. [AI Development Experience (Code0 VS Code Extension)](#ai-development-experience-code0-vs-code-extension)
11. [Known Limitations](#known-limitations)
12. [Additional Documentation](#additional-documentation)

---

## Problem & Solution

### The Problem
Students and job seekers applying to dozens of internships and full-time roles quickly lose track of where they applied, what stage each application is in, when deadlines close, what meeting link belongs to an upcoming interview round, and which follow-up notes matter before the next call.

### The Solution
ApplyTrack centralizes the entire workflow into one private, user-scoped workspace:
- Log every role with company, job type, location, posting link, applied date, deadline, status, and notes.
- Schedule and filter linked interview rounds (`Scheduled`, `Rescheduled`, `Completed`, `Cancelled`) with meeting links and round notes.
- View real-time pipeline analytics (`Total Applications`, `Response Rate`, `Interview Conversion`, `Selection Rate`, monthly application trends, and status/type distributions) computed directly from MongoDB data.
- Export filtered application records cleanly as CSV with spreadsheet formula-injection neutralization.

---

## Core Features

- **Authentication & Session Security**
  - User registration and login backed by `bcryptjs` password hashing (`12` rounds) and `Zod` validation (including `8–72` UTF-8 byte enforcement so passwords are never silently truncated by bcrypt).
  - HTTP-only JWT cookie authentication (`applytrack_token`) with optional Bearer token support, strict precedence checks (rejecting conflicting Cookie + Bearer headers), and `tokenVersion` revocation across logout and password changes.
  - CSRF defense for cookie-authenticated mutations using fail-closed `Origin` / `Referer` validation, plus endpoint-specific rate limiters and `Helmet` security headers.
- **Dashboard**
  - Live summary cards (`Total Applications`, `Applied`, `Interviewing`, `Offers`, `Rejected`, `Response Rate`), interactive status distribution chart, recent applications, upcoming deadlines, and upcoming interviews over a configurable lookahead window.
- **Application Management**
  - Full CRUD (`Create`, `Read`, `Patch`, `Delete`) scoped strictly to `req.user.id` so users can never view or modify another user's records.
  - Debounced search across company and role (regex-escaped), filtering by status (`Applied`, `Shortlisted`, `Interview`, `Selected`, `Rejected`) and job type (`Internship`, `Full-time`, `Part-time`, `Contract`), deterministic sorting, and pagination.
  - CSV export (`GET /api/applications/export`) supporting active search/filter criteria and escaping dangerous leading characters (`=`, `+`, `-`, `@`).
- **Interview Management**
  - Interview CRUD linked to owned applications, with List and Timeline views, timeframe filters (`upcoming`, `past`, `all`), status/type filters, and quick actions.
  - Transactional integrity: deleting an application atomically deletes its linked interviews inside a MongoDB transaction; creating or reassigning an interview write-locks the parent application so concurrent deletions cannot leave orphan interview documents.
- **Analytics**
  - Trailing-month trend area chart (zero-filled UTC buckets), status breakdown, job-type breakdown, interview outcome distribution, and interview format distribution powered by MongoDB `$facet` aggregations and `Recharts`.
- **Profile & Settings**
  - Profile updates (`name`, `themePreference`: `system`, `light`, `dark`) and atomic compare-and-swap password rotation that immediately revokes older sessions.

### User Workflows (Account Creation First)
1. **Create Account (`/register`)**: New users start by creating an account with their full name, email address, password (`8–72` UTF-8 bytes), and confirmation password. Client validation runs before submission, and the backend (`POST /api/auth/register`) enforces `Zod` schema validation, checks email uniqueness (`409` if already registered), hashes the password with `bcryptjs`, stores the sanitized user document in MongoDB Atlas (`users`), and redirects cleanly to `/login` with a confirmation banner.
2. **Sign In & Session Restoration (`/login`)**: Signing in (`POST /api/auth/login`) verifies credentials against MongoDB and sets an `HTTP-only` JWT cookie (`applytrack_token`). Refreshing any protected route automatically restores session state via `GET /api/auth/me`.
3. **Dashboard Overview (`/dashboard`)**: View pipeline KPI totals, active application counts, status distribution, recent applications, upcoming deadlines, and upcoming interviews.
4. **Manage Applications & Export CSV (`/applications`)**: Add, inspect, edit (`PATCH`), delete (with confirmation), search, filter by status/job type, sort, paginate, or export matching applications as a formula-safe CSV file.
5. **Schedule & Track Interviews (`/interviews`)**: Create linked interview rounds (`Scheduled`, `Rescheduled`, `Completed`, `Cancelled`), toggle between List and Timeline views, filter by timeframe/format, and safely cascade-delete interviews when an application is removed.
6. **Review Pipeline Analytics (`/analytics`)**: Track response rates, interview conversions, selection rates, 6-month trends, and status/format charts.
7. **Profile, Theme & Password Rotation (`/profile`, `/settings`)**: Update display name and theme (`system`, `light`, `dark`), rotate password (`PATCH /api/auth/password`), or sign out (`POST /api/auth/logout`) to revoke older JWT sessions.

---

## How Frontend, Backend & MongoDB Atlas Work Together

```text
+-----------------------------------+       HTTPS / JSON + HTTP-only Cookie       +-------------------------------------+
|   React 19 + Vite SPA (client/)   |  <--------------------------------------->  |    Express REST API (server/)       |
|                                   |     withCredentials: true (Axios client)    |                                     |
|  - AuthContext (/api/auth/me)     |                                             |  1. requestContext + Helmet + CORS  |
|  - ProtectedRoute / GuestRoute    |                                             |  2. Rate limiters + CSRF check      |
|  - Pages & Services               |                                             |  3. authMiddleware (JWT + user ver) |
|  - Tailwind CSS v4 + Recharts     |                                             |  4. Zod body/query/ObjectId guards  |
+-----------------------------------+                                             +-------------------------------------+
                                                                                                     |
                                                                                                     | Mongoose 9 (TLS)
                                                                                                     v
                                                                                  +-------------------------------------+
                                                                                  |   MongoDB Atlas (db: applytrack)    |
                                                                                  |                                     |
                                                                                  |  - users        (accounts & prefs)  |
                                                                                  |  - applications (job records)       |
                                                                                  |  - interviews   (linked rounds)     |
                                                                                  +-------------------------------------+
```

### Request & Data Lifecycle
1. **Frontend API Client (`client/src/services/api.js`)**: All React pages communicate exclusively through domain service files (`authService.js`, `applicationService.js`, `interviewService.js`, `analyticsService.js`, `profileService.js`) backed by a centralized `Axios` instance with `withCredentials: true` targeting `VITE_API_BASE_URL`. No JWT tokens are stored in `localStorage` or `sessionStorage`.
2. **Session Bootstrapping (`client/src/context/AuthContext.jsx`)**: On app startup, `AuthProvider` calls `GET /api/auth/me` to restore the active user profile and apply the persisted `themePreference`. On HTTP `401` responses from protected endpoints, the client clears state cleanly and navigates back to `/login`.
3. **Express Security & Validation Pipeline (`server/src/app.js` & `routes/*.js`)**: Incoming requests pass through `requestContext` (correlation ID + structured logging), `helmet()`, strict `cors()` origin matching, `cookie-parser`, `express.json({ limit: '16kb' })`, `rateLimiters`, `requireDatabase`, `csrfProtection`, `authenticate` (which verifies the JWT signature and checks `decoded.tokenVersion === user.tokenVersion`), and `Zod` schemas before entering the service layer.
4. **MongoDB Atlas Persistence (`applytrack` database)**:
   - **`users` collection**: Stores `name`, unique normalized lowercase `email`, `passwordHash` (`select: false` in Mongoose and stripped in JSON transforms), `themePreference` (`system` | `light` | `dark`), `tokenVersion`, and timestamps.
   - **`applications` collection**: Stores `userId` (`ObjectId` ref `User`), `company`, `role`, `jobType`, `location`, `jobUrl`, `status`, `applicationDate`, `deadline`, `notes`, and timestamps, indexed for owner filtering, status counts, and deadline lookups.
   - **`interviews` collection**: Stores `userId` (`ObjectId` ref `User`), `applicationId` (`ObjectId` ref `Application`), `round`, `interviewDate`, `interviewType`, `meetingLink`, `notes`, `status`, and timestamps.
   - All multi-document changes (cascade delete of an application + its interviews, or interview creation/reassignment against a parent application) execute inside `withTransaction(...)` on MongoDB Atlas's replica set.

---

## Tech Stack

### Frontend (`client/`)
- **React 19** (`react`, `react-dom`) & **Vite 6**
- **React Router DOM 7** for public, guest, and protected route trees
- **Tailwind CSS v4** (`@tailwindcss/vite`) with custom warm paper/pine light & dark design tokens, `Plus Jakarta Sans`, and `IBM Plex Mono`
- **Axios** (`withCredentials: true`)
- **Recharts 3** for trend area, donut, and horizontal bar charts
- **Lucide React** for UI iconography
- **date-fns 4** for date formatting and deadline calculations
- **Node.js Built-in Test Runner** (`node --test`) for frontend unit/validation/routing tests

### Backend (`server/`)
- **Node.js** & **Express 4** (ES Modules)
- **MongoDB Atlas** & **Mongoose 9**
- **Zod 4** for strict request body and query parameter validation
- **jsonwebtoken** & **bcryptjs** for JWT session rotation and password hashing
- **helmet**, **cors**, **cookie-parser**, **express-rate-limit**, **dotenv**
- **Node.js Built-in Test Runner** (`node --test`) for unit suites and live MongoDB Atlas integration/concurrency tests

---

## Project Structure

```text
ApplyTrack/
├── client/
│   ├── src/
│   │   ├── components/
│   │   │   ├── analytics/       # Distribution & monthly trend chart cards
│   │   │   ├── applications/    # Application form, filter bar, list & status select
│   │   │   ├── auth/            # ProtectedRoute, GuestRoute, password & alert UI
│   │   │   ├── common/          # Reusable Button, Card, Input, Modal, Pagination, Badges
│   │   │   ├── dashboard/       # KPI cards, status chart, deadline & interview widgets
│   │   │   ├── interviews/      # Interview create/edit & detail modals
│   │   │   └── profile/         # Profile form, theme selector & change-password card
│   │   ├── context/             # AuthContext
│   │   ├── hooks/               # useAuth, useDashboardData, useDebounce, useDocumentTitle
│   │   ├── layouts/             # AppLayout & AuthLayout
│   │   ├── pages/               # Auth, Dashboard, Applications, Interviews, Analytics, Profile, Settings, SystemStatus
│   │   ├── services/            # Axios client & API service modules
│   │   ├── utils/               # Client validators, date helpers, route constants, theme helpers
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── tests/                   # Frontend automated tests (.test.mjs)
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/              # Environment loader & MongoDB Atlas connection / transaction helpers
│   │   ├── controllers/         # Thin HTTP handlers delegating to services
│   │   ├── middleware/          # Auth, CSRF, rate limiters, DB guard, ObjectId & Zod validation, requestContext
│   │   ├── models/              # Mongoose schemas: User, Application, Interview
│   │   ├── routes/              # auth, profile, applications, interviews, analytics, health
│   │   ├── services/            # Business logic, MongoDB transactions & analytics aggregations
│   │   ├── utils/               # AppError, cookies, CSV sanitizer, JWT, structured logger, query helpers
│   │   ├── validators/          # Zod schemas & strict calendar date parser
│   │   ├── app.js               # Express app wiring & centralized error handler
│   │   └── server.js            # Startup, DB/topology checks & graceful shutdown
│   ├── tests/                   # Backend unit & live MongoDB Atlas integration tests
│   ├── .env.example
│   └── package.json
├── docs/                        # Detailed engineering specs & Postman collection
├── screenshots/                 # Curated application, Atlas & Code0 screenshots
└── README.md
```

---

## REST API Overview

| Group | Method | Endpoint | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `GET` | `/api/health` | Liveness check (process uptime & environment) |
| **Health** | `GET` | `/api/health/ready` | Readiness check (database connectivity) |
| **Auth** | `POST` | `/api/auth/register` | Create user account (hashed password, unique email) |
| **Auth** | `POST` | `/api/auth/login` | Authenticate user and set HTTP-only JWT cookie |
| **Auth** | `POST` | `/api/auth/logout` | Increment `tokenVersion` and clear auth cookie |
| **Auth** | `GET` | `/api/auth/me` | Return sanitized authenticated user profile |
| **Auth** | `PATCH` | `/api/auth/password` | Atomic password change + session/token rotation |
| **Profile** | `PATCH` | `/api/profile` | Update `name` and/or `themePreference` |
| **Applications** | `POST` | `/api/applications` | Create application record |
| **Applications** | `GET` | `/api/applications` | List with search, status/jobType filters, sort & pagination |
| **Applications** | `GET` | `/api/applications/export` | Download filtered applications as sanitized CSV |
| **Applications** | `GET` | `/api/applications/:id` | Get single owned application |
| **Applications** | `PATCH` | `/api/applications/:id` | Partial update of owned application |
| **Applications** | `DELETE` | `/api/applications/:id` | Transactional delete of application + linked interviews |
| **Interviews** | `POST` | `/api/interviews` | Schedule interview linked to owned application |
| **Interviews** | `GET` | `/api/interviews` | List with search, timeframe, status, type & pagination |
| **Interviews** | `GET` | `/api/interviews/:id` | Get single owned interview |
| **Interviews** | `PATCH` | `/api/interviews/:id` | Partial update / transactional application reassignment |
| **Interviews** | `DELETE` | `/api/interviews/:id` | Delete owned interview |
| **Analytics** | `GET` | `/api/analytics` | Aggregated KPIs, distributions, trends & action lists |

Full request/response contracts are documented in [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) and bundled in [`docs/ApplyTrack_Auth.postman_collection.json`](docs/ApplyTrack_Auth.postman_collection.json).

---

## Local Setup & Running the App

### Prerequisites
- **Node.js `22.12+`** and **npm**
- **MongoDB Atlas cluster** (or local MongoDB replica set, required for multi-document transactions)
- **Git**

### 1. Clone the repository

```bash
git clone https://github.com/sudhanprabhusvn-eng/APPLY-TRACKER.git
cd APPLY-TRACKER
```

*(Note: if your repository places ApplyTrack inside the root directory, run commands from inside `ApplyTrack/server` and `ApplyTrack/client`, or from `server/` and `client/` if cloned at root.)*

### 2. Configure & Start the Backend (`server/`)

```bash
cd server
npm install
```

Copy `server/.env.example` to `server/.env` and fill in your local values (never commit `server/.env`):

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>/applytrack?retryWrites=true&w=majority
JWT_SECRET=<generate-a-long-random-secret>
JWT_EXPIRES_IN=7d
COOKIE_SAMESITE=lax
TRUST_PROXY=false
```

Start the API server:

```bash
npm run dev
```

Verify health on `http://localhost:5000/api/health` and readiness on `http://localhost:5000/api/health/ready`.

### 3. Configure & Start the Frontend (`client/`)

Open a second terminal:

```bash
cd client
npm install
```

Copy `client/.env.example` to `client/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

Start the Vite dev server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser, create an account on `/register`, and sign in on `/login`.

---

## Testing & Verification

### Backend Tests (`server/`)

- **Unit tests** (no database connection required — `45/45` passing):
  ```bash
  cd server
  npm run test:unit
  ```
- **Full suite including live MongoDB Atlas integration & transaction concurrency tests** (requires valid `MONGODB_URI` & `JWT_SECRET` in `server/.env` — `51/51` passing):
  ```powershell
  # Windows PowerShell
  $env:REQUIRE_LIVE_DB_TESTS="true"
  npm test
  ```
  ```bash
  # macOS / Linux / Git Bash
  REQUIRE_LIVE_DB_TESTS=true npm test
  ```

### Frontend Tests & Production Build (`client/`)

- **Frontend unit/validation/routing tests** (`29/29` passing):
  ```bash
  cd client
  npm test
  ```
- **Production build**:
  ```bash
  cd client
  npm run build
  ```

---

## Screenshots

> *Note: The live UI walkthrough screenshots below were captured during localhost verification on MongoDB Atlas Cluster0 before the final typography (`Plus Jakarta Sans` + `IBM Plex Mono`) and warm paper/pine palette refresh; all workflows, API routes, and persisted MongoDB Atlas documents match the final codebase.*

### 1. Create Account (`/register`)
![Create Account Flow](screenshots/01-create-account.png)

### 2. Sign In & Registration Feedback (`/login`)
![Sign In Flow](screenshots/02-login-auth.png)

### 3. Dashboard Overview (`/dashboard`)
![Dashboard Overview](screenshots/03-dashboard-overview.png)

### 4. Application Details (`/applications/:id`)
![Application Details](screenshots/04-application-details.png)

### 5. Interview Management (`/interviews`)
![Interviews Management](screenshots/05-interviews-management.png)

### 6. Analytics KPIs & Monthly Trend (`/analytics`)
![Analytics Overview](screenshots/06-analytics-overview.png)

### 7. Pipeline Status & Job Type Charts (`/analytics`)
![Analytics Distributions](screenshots/07-analytics-distributions.png)

### 8. MongoDB Atlas — `applytrack` Collections & Indexes
![MongoDB Atlas Collections](screenshots/08-mongodb-atlas-collections.png)

### 9. MongoDB Atlas — Live Persisted Application Document
![MongoDB Atlas Application Document](screenshots/09-mongodb-atlas-application-doc.png)

### 10. MongoDB Atlas — Cluster0 Replica Set Health
![MongoDB Atlas Cluster Metrics](screenshots/10-mongodb-atlas-cluster-metrics.png)

---

## AI Development Experience (Code0 VS Code Extension)

Throughout development, I paired implementation in Google Antigravity with independent reviews in VS Code using the **[Code0 VS Code Extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0)** rather than relying on a single AI pass blindly. Below are four concrete activities where Code0 identified issues, how I verified each finding myself, and the final outcome:

### 1. Strict Date Validation & Calendar Boundary Bug Discovery
![Code0 Date Validation Review](screenshots/12-code0-validation-review.jpg)
- **How Code0 helped:** During review of the Application and Interview Zod validators (`server/src/validators/applicationValidators.js` and `commonSchemas.js`), Code0 flagged that `z.coerce.date()` silently coerced `null`, booleans, and numeric `0` into `1970-01-01T00:00:00.000Z`, and also noticed that `deadline`'s union schema emitted a generic `"Invalid input"` message instead of a clear date format error.
- **What I independently verified:** I ran direct Node checks against our Zod schemas with edge inputs (`null`, `0`, `"0"`, `true`, `"2026-02-30"`, `"1900-02-29"`, `"2000-02-29"`, `"0001-01-01"`, and negative/positive timezone offsets) and confirmed both bugs locally.
- **Final outcome:** Built a strict `strictDateSchema` helper rejecting non-ISO dates and non-leap February dates, aligned create vs `PATCH` validation behavior, and added boundary regression tests (`tests/applications.unit.test.js`, `tests/interviews.unit.test.js`).

### 2. Multi-Document MongoDB Transaction & Concurrency Audit
![Code0 Transaction Review](screenshots/11-code0-transaction-review.jpg)
- **How Code0 helped:** When auditing Interview creation, reassignment, and cascade deletion (`server/src/services/applicationService.js`, `interviewService.js`, and `config/db.js`), Code0 highlighted two real gaps: (a) unit test mocks were not verifying that the exact Mongoose `ClientSession` propagated into every query, and (b) fallback non-transactional paths could mask integrity failures during concurrent edits/deletes.
- **What I independently verified:** I inspected `db.js` session error handling, tightened unit mocks to record the passed `session` identity on parent write-locks, creates, updates, and cascade deletes, and tested real race conditions against our 3-node MongoDB Atlas replica set.
- **Final outcome:** Removed silent non-transactional fallbacks on real models, added `verifyTransactionTopology` startup checks, preserved abort/cleanup errors without masking root causes, and verified `20x` concurrent `createInterview vs deleteApplication` and `20x` `reassign vs deleteApplication` live integration runs.

### 3. API Contract Consistency (`PUT` vs `PATCH`)
- **How Code0 helped:** Code0 caught a contract inconsistency where partial updates on applications/interviews had both `PUT /:id` and `PATCH /:id` ambiguity between route handlers and `docs/API_CONTRACT.md`.
- **What I independently verified:** Checked the Express routers (`applicationRoutes.js`, `interviewRoutes.js`), controller behavior, and `API_CONTRACT.md` to confirm updates are partial field updates rather than full resource replacements.
- **Final outcome:** Removed `PUT /:id`, standardized strictly on `PATCH /:id`, updated `docs/API_CONTRACT.md`, and added integration tests confirming `PUT /:id` returns `404` while `PATCH /:id` leaves unspecified fields untouched.

### 4. Authentication Hardening & Password Rotation Review
- **How Code0 helped:** During Phase 3 authentication & profile hardening, Code0 surfaced edge cases around credential precedence (requests sending both an auth cookie and an `Authorization: Bearer` header), fail-closed CSRF checks when both `Origin` and `Referer` are absent on cookie-authenticated mutations, Bearer token rotation response delivery on `PATCH /api/auth/password`, atomic compare-and-swap password updates, and `bcrypt`'s `72`-byte UTF-8 truncation limit. I also rejected suggestions from early reviews that did not fit our MERN stack (such as non-applicable project assumptions when an old template existed in a sibling workspace folder).
- **What I independently verified:** Audited `authMiddleware.js`, `csrfProtection.js`, `authController.js`, `authService.js`, and `authValidators.js` line-by-line and wrote targeted unit + integration tests for every case (conflicting credentials -> `401`, concurrent password change race -> `401`/`409`, revoked `tokenVersion` after logout/password change -> `401`).
- **Final outcome:** All security controls remained enabled and verified in the live `51/51` backend integration suite without relaxing any guardrails.

---

## Known Limitations

1. **Replica Set Requirement for Transactions**: MongoDB multi-document transactions (`withTransaction`) require a replica set (such as MongoDB Atlas) or sharded cluster; running against a standalone local `mongod` without replica set initialization will intentionally fail the readiness/topology check rather than silently skipping cascade integrity.
2. **In-Memory Rate Limiting**: `express-rate-limit` currently uses the default in-memory store, which works cleanly for single-instance deployment; horizontal multi-instance scaling in production would require plugging in a Redis store.
3. **No Email Delivery / Forgot-Password Flow**: Account verification, password reset emails, and deadline email reminders are out of scope for the current release (password changes are authenticated in-app via `PATCH /api/auth/password`).
4. **Single-User Workspace**: Every record is strictly isolated per authenticated user; mentor/recruiter sharing and OAuth social logins are not included yet.
5. **Pre-Refresh UI Captures**: The application UI screenshots above show the first complete dark-mode walkthrough on `localhost:5173` prior to the final typography and warm paper/pine palette update.

---

## Additional Documentation

- [`docs/PROJECT_SPEC.md`](docs/PROJECT_SPEC.md) — Functional specification & prioritized feature roadmap
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System design, data flows, indexing & transaction topology
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) — Endpoint specifications, status codes & validation rules
- [`docs/SECURITY.md`](docs/SECURITY.md) — Auth, CSRF, cookie, CSV sanitization & rate-limiting architecture
- [`docs/TESTING.md`](docs/TESTING.md) — Unit, live Atlas integration & frontend test guide
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) & [`docs/ENVIRONMENT_SETUP.md`](docs/ENVIRONMENT_SETUP.md) — Production deployment & environment variables
- [`docs/ApplyTrack_Auth.postman_collection.json`](docs/ApplyTrack_Auth.postman_collection.json) — Postman collection covering Auth, Applications, CSV Export, Interviews, Analytics & Profile
