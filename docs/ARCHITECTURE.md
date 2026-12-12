# ApplyTrack — System Architecture

## 1. Architectural Style

ApplyTrack follows a **modular monolithic architecture** split into two top-level packages inside the repository:
- `client/` — React + Vite single-page application styled with Tailwind CSS v4.
- `server/` — Node.js + Express.js REST API using JavaScript ES modules.

---

## 2. Communication & Responsibility Boundaries

- **Frontend (`client/`):**
  - Renders UI views, manages client-side navigation via React Router, and communicates exclusively with the backend through REST APIs via Axios (`src/services/api.js`).
  - Never connects directly to MongoDB and never stores database credentials or signing secrets.
- **Backend (`server/`):**
  - Exposes versionless `/api/*` REST endpoints.
  - Handles input validation (`validators/`), authentication and authorization (`middleware/`), business logic (`services/`, `controllers/`), and database access (`models/`, `config/`).
  - Applies security middleware (`helmet`, `cors`) and environment-based configuration (`dotenv`).

---

## 3. Database & Authentication Architecture (Phase 2 & Phase 3)

- **Phase 2 (Implemented):**
  - Reusable MongoDB connection helper in `server/src/config/db.js` using `MONGODB_URI` with explicit failure handling (no silent fallback to another database).
  - `Users` Mongoose model in `server/src/models/User.js` (lowercase/trimmed unique `email`, `select: false` + JSON sanitization on `passwordHash`, automatic timestamps).
  - Zod request validation (`server/src/validators/authValidators.js` + `middleware/validateRequest.js`) and bcryptjs password hashing (`BCRYPT_SALT_ROUNDS = 12`).
  - HTTP-only JWT cookie authentication (`utils/cookies.js`, `utils/jwt.js`, `cookie-parser`), CORS `credentials: true`, rate limiting (`middleware/rateLimiters.js`), CSRF origin verification for cookie-bearing mutations (`middleware/csrfProtection.js`), reusable JWT auth middleware (`middleware/authMiddleware.js`), `GET /api/auth/me`, and `POST /api/auth/logout`.
- **Phase 3 — Applications, Interviews, Dashboard Analytics, Profile & CSV Export (Implemented):**
  - **`Applications`** model (`server/src/models/Application.js`) and **`Interviews`** model (`server/src/models/Interview.js`) strictly scoped to `userId`, supporting CRUD, search, filtering, sorting, and pagination.
  - **Applications CSV Export (`GET /api/applications/export`):** Implemented via `applicationRoutes.js` / `applicationController.js` / `applicationService.js` (`exportApplicationsCsv`) and `utils/csv.js` (`neutralizeCsvFormula`, `formatCsvCell`, `buildCsvDocument`) with shared filter/sort reuse, RFC 4180 escaping, and formula-injection neutralization across all matching records.
  - **Dashboard Analytics Aggregation (`/api/analytics`):** Implemented via `analyticsRoutes.js` / `analyticsController.js` / `analyticsService.js` / `analyticsValidators.js`, computing per-user `ObjectId`-matched `$facet` aggregations and bounded indexed queries across `Application` and `Interview` records without hardcoded metrics.
  - **Profile & Account Management (`/api/profile`, `/api/auth/password`, `/api/auth/me`):** Implemented via `profileRoutes.js`, `authRoutes.js`, `authController.js`, `authService.js`, `authValidators.js`, and `User.js` (`themePreference` + `tokenVersion`), featuring explicit dual-credential rejection (`401`), fail-closed CSRF verification, dedicated per-user/IP password-change rate limiting (`TRUST_PROXY` disabled by default), atomic compare-and-swap password rotation, global `tokenVersion` revocation on logout and password change, bcrypt 72-byte UTF-8 enforcement on new passwords, and production 32+ character `JWT_SECRET` validation.
  - **MongoDB Transaction & Topology Requirements:** Application cascade deletion (`deleteApplication`) and interview creation/reassignment (`createInterview`, `updateInterview`) execute inside MongoDB multi-document transactions (`runInTransaction` in `server/src/config/db.js`), coordinating on the parent `Application` document without altering `updatedAt`. Multi-document transactions require a **replica set** or **supported sharded deployment** (**MongoDB Atlas** satisfies this requirement). When a database connection is active or required (such as startup after `connectDatabase` or in production), `verifyTransactionTopology` verifies topology via the `hello` command and fails closed with an explicit error—without logging credentials or connection strings—if the instance is standalone or if the `hello` command fails, while preserving disconnected non-production/test-context behavior; runtime `runInTransaction` likewise fails closed when disconnected or unsupported.
- **Phase 4 (Planned):**
  - React authentication, applications, interviews, dashboard analytics, and profile UI integration (`client/`).

### Data Ownership & Security Rules
- Every application and interview record **must** reference its owning user (`userId`).
- All protected endpoints must enforce ownership checks so users can only access and mutate their own records.
- Database credentials (`MONGODB_URI`) and signing secrets (`JWT_SECRET`) must remain in `.env` files excluded from Git and must never be hardcoded or exposed to the client.

---

## 4. Directory Structure

```text
ApplyTrack/
├── client/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── applications/
│   │   │   ├── common/
│   │   │   ├── dashboard/
│   │   │   └── interviews/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   │   └── auth/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── docs/
├── screenshots/
├── .gitignore
└── README.md
```
