# ApplyTrack — API Contract

Base URL (local development): `http://localhost:5000/api`

---

## 1. Authentication & Cookie Security Model

- `POST /api/auth/login` sets an HTTP-only JWT cookie named `applytrack_token` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in `production`, `Max-Age` derived from `JWT_EXPIRES_IN`).
- The JWT is **not** returned in the JSON response body when using cookie authentication.
- Protected endpoints read the JWT from `req.cookies.applytrack_token` (with optional `Authorization: Bearer <token>` header fallback).
- CORS is configured with `credentials: true` restricted to `CLIENT_URL`.
- Cross-site state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) carrying the auth cookie validate `Origin`/`Referer` against `CLIENT_URL` alongside `SameSite=Lax` cookies (fail-closed: requests missing both `Origin` and `Referer` are rejected with `403`, whereas Bearer-only requests without cookies do not require `Origin`).
- **Credential Precedence:** Provide **either** the `applytrack_token` cookie **or** the `Authorization: Bearer <token>` header; sending both simultaneously is rejected as conflicting (`401`).

---

## 2. Implemented Endpoints

### Health & Readiness Checks

- **Endpoint:** `GET /api/health`
- **Authentication:** None (public)
- **Database Required:** No
- **Response Headers:** Includes `X-Request-Id` correlation header on all responses
- **Success Response (`200 OK`):**

```json
{
  "success": true,
  "message": "ApplyTrack API is running"
}
```

- **Endpoint:** `GET /api/health/ready`
- **Authentication:** None (public readiness probe)
- **Database Required:** Reports live connection state
- **Success Response (`200 OK`):** `{ "success": true, "message": "ApplyTrack API and database are ready", "database": "connected" }`
- **Error Response (`503 Service Unavailable`):** `{ "success": false, "message": "Database connection unavailable", "database": "disconnected" }`

### Register User

- **Endpoint:** `POST /api/auth/register`
- **Authentication:** None (public, rate-limited)
- **Database Required:** Yes (returns `503` if MongoDB is not connected)
- **Request Body:**

```json
{
  "name": "Aarav Sharma",
  "email": "aarav@example.com",
  "password": "StrongPassword123"
}
```

- **Success Response (`201 Created`):**

```json
{
  "success": true,
  "message": "User registered successfully",
  "data": {
    "user": {
      "id": "...",
      "name": "Aarav Sharma",
      "email": "aarav@example.com",
      "themePreference": "system",
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
}
```

- **Error Responses:** `400` (validation/JSON error), `409` (email already exists), `429` (rate limit), `503` (database unavailable)

### Login User

- **Endpoint:** `POST /api/auth/login`
- **Authentication:** None (public, rate-limited); sets HTTP-only `applytrack_token` cookie
- **Database Required:** Yes (returns `503` if MongoDB is not connected)
- **Request Body:**

```json
{
  "email": "aarav@example.com",
  "password": "StrongPassword123"
}
```

- **Success Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "...",
      "name": "Aarav Sharma",
      "email": "aarav@example.com",
      "themePreference": "system",
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
}
```

- **Error Responses:** `400` (validation/JSON error), `401` (`"Invalid email or password"`), `429` (rate limit), `503` (database unavailable)

### Get Current User (Profile Read)

- **Endpoint:** `GET /api/auth/me`
- **Purpose:** Serves as the canonical authenticated profile read endpoint (paired with `PATCH /api/profile` for profile updates).
- **Authentication:** Required (`applytrack_token` HTTP-only cookie or `Authorization: Bearer <token>`)
- **Database Required:** Yes (returns `503` if MongoDB is not connected)
- **Success Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "...",
      "name": "Aarav Sharma",
      "email": "aarav@example.com",
      "themePreference": "system",
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
}
```

- **Error Responses:** `401` (missing, conflicting, invalid, malformed, expired, or revoked token, or user no longer exists), `429` (rate limit), `503` (database unavailable)

### Logout User

- **Endpoint:** `POST /api/auth/logout`
- **Authentication & Session Revocation:** Clears `applytrack_token` cookie using matching `Path`, `HttpOnly`, `SameSite`, and `Secure` attributes. When a valid token (cookie or Bearer) is presented and MongoDB is connected, globally revokes **all active sessions** (both cookie and Bearer) for that user by incrementing `tokenVersion`.
- **Database Required:** No (cookie clearing still succeeds idempotently when offline or without a token)
- **Success Response (`200 OK`):**

```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

### Fallback / Error Responses

- **Unmatched Route (`404 Not Found`):**

```json
{
  "success": false,
  "message": "Route not found"
}
```

### Applications (Phase 3 — Module 1)

All endpoints under `/api/applications` require authentication (`applytrack_token` HTTP-only cookie or `Authorization: Bearer <token>`), validate CSRF origins on cookie-authenticated mutations, are rate-limited (`120` requests / `15` min), and are strictly scoped to the authenticated user (`req.user.id`).

- **`POST /api/applications`** — Creates an application (`201 Created`).
  - Body: `{ company, role, jobType, location?, jobUrl?, status?, applicationDate?, deadline?, notes? }`
  - `jobType`: `Internship | Full-time | Part-time | Contract`
  - `status`: `Applied | Shortlisted | Interview | Selected | Rejected` (default `Applied`)
  - Rejects `userId` or unknown keys (`400`).
- **`GET /api/applications`** — Lists applications owned by the authenticated user (`200 OK`) with `{ applications, pagination }`.
  - Query params: `search` (matches `company` or `role`), `status`, `jobType`, `page` (default `1`, max `1000`), `limit` (default `10`, max `100`), `sortBy` (`createdAt | updatedAt | applicationDate | deadline | company | role | status`), `sortOrder` (`asc | desc`).
- **`GET /api/applications/export`** — Downloads all matching applications owned by the authenticated user as an RFC 4180 CSV file (`200 OK`).
  - **Authentication & Security:** Requires valid JWT (`applytrack_token` cookie or `Authorization: Bearer <token>`), strictly scoped to `req.user.id`; rejects client-supplied `userId` or unknown query params (`400`), never exposes internal DB fields or other users' records, and neutralizes spreadsheet formula injection (prepending `'` to values beginning with `=`, `+`, `-`, `@`, `\t`, `\r`, or any leading whitespace/control characters followed by `=`, `+`, `-`, `@`).
  - **Supported Filters & Sorting:** Reuses `search`, `status`, `jobType`, `sortBy`, and `sortOrder` (`asc | desc`, deterministic `_id: -1` tie-breaker); returns all matching records across all pages.
  - **CSV Columns (in order):** `Company`, `Job Role`, `Job Type`, `Location`, `Job URL`, `Application Status`, `Applied Date`, `Deadline`, `Notes`, `Created At`, `Updated At`.
  - **Response Headers:** `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="applytrack-applications.csv"`.
  - **Empty Export:** Returns `200 OK` with a valid CSV containing only the header row when zero matching records exist.
  - **Error Responses:** `400` (invalid/unknown query parameters), `401` (unauthenticated), `429` (rate limit), `503` (database unavailable).
- **`GET /api/applications/:id`** — Returns a single owned application (`200 OK`), `400` on invalid ObjectId, `404` if missing or owned by another user.
- **`PATCH /api/applications/:id`** — Partially updates allowed application fields (`200 OK`), `400` on invalid ObjectId/body or empty update, `404` if missing or owned by another user.
- **`DELETE /api/applications/:id`** — Deletes an owned application and cascades deletion to its associated user-owned interviews (`200 OK`), `400` on invalid ObjectId, `404` if missing or owned by another user.

### Interviews (Phase 3 — Module 2)

All endpoints under `/api/interviews` require authentication (`applytrack_token` HTTP-only cookie or `Authorization: Bearer <token>`), are rate-limited (`120` requests / `15` min), validate CSRF origins for cookie mutations, and are strictly scoped to the authenticated user (`req.user.id`).

- **`POST /api/interviews`** — Creates an interview linked to an application owned by the authenticated user (`201 Created`).
  - Body: `{ applicationId, round, interviewDate, interviewType?, meetingLink?, notes?, status? }`
  - `interviewType`: `Phone | Video | Onsite | Technical | HR` (default `Video`)
  - `status`: `Scheduled | Completed | Cancelled | Rescheduled` (default `Scheduled`)
  - Rejects `userId` or unknown keys (`400`); returns `404` if `applicationId` does not exist or belongs to another user.
  - Response: `{ success: true, message: "Interview created successfully", data: { interview } }`
- **`GET /api/interviews`** — Lists interviews owned by the authenticated user (`200 OK`) with `{ success: true, data: { interviews, pagination } }` (includes safe `application` summary `{ id, company, role, jobType, status }`).
  - Query params: `search` (matches `round` or `notes`), `status`, `interviewType`, `applicationId`, `timeframe` (`all | upcoming | past`, default `all`), `page` (default `1`, max `1000`), `limit` (default `10`, max `100`), `sortBy` (`interviewDate | createdAt | updatedAt | status | round`, default `interviewDate`), `sortOrder` (`asc | desc`, defaults to `asc` for `all`/`upcoming` and `desc` for `past`).
- **`GET /api/interviews/:id`** — Returns a single owned interview (`200 OK`), `400` on invalid ObjectId, `404` if missing or owned by another user.
- **`PATCH /api/interviews/:id`** — Partially updates allowed interview fields (`200 OK`). Re-verifies application ownership if `applicationId` changes; `400` on invalid ObjectId/body or empty update; `404` if interview or target application is missing or owned by another user.
- **`DELETE /api/interviews/:id`** — Deletes an owned interview (`200 OK` with `{ success: true, message: "Interview deleted successfully", data: { deletedId } }`), `400` on invalid ObjectId, `404` if missing or owned by another user.

### Dashboard Analytics (Phase 3 — Module 3)

- **Endpoint:** `GET /api/analytics`
- **Authentication:** Required (`applytrack_token` HTTP-only cookie or `Authorization: Bearer <token>`)
- **Database Required:** Yes (returns `503` if MongoDB is not connected)
- **Rate Limit:** `120` requests / `15` min
- **Ownership:** Strictly scoped to `req.user.id` (never accepts `userId` in query parameters; aggregates `Application` and `Interview` documents belonging to the authenticated user).
- **Query Parameters (all optional, unknown keys rejected with `400`):**
  - `deadlineDays`: integer `1–90` (default `14`) — lookahead window in days for upcoming active application deadlines (`Applied | Shortlisted | Interview`).
  - `interviewDays`: integer `1–90` (default `14`) — lookahead window in days for upcoming active interviews (`Scheduled | Rescheduled`).
  - `recentLimit`: integer `1–20` (default `5`) — maximum items returned in `upcomingDeadlines`, `upcomingInterviews`, and `recentApplications`.
  - `months`: integer `1–24` (default `6`) — number of trailing UTC calendar months included in `applications.monthlyTrend`.
- **Conversion Rate Definitions (rounded to 1 decimal place; `0` when `totalApplications === 0`):**
  - `responseRate`: percentage of applications whose status is not `Applied`.
  - `interviewConversionRate`: percentage of applications whose status is `Interview` or `Selected`.
  - `selectionRate`: percentage of applications whose status is `Selected`.
- **Success Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "overview": {
      "totalApplications": 7,
      "activeApplications": 5,
      "totalInterviews": 5,
      "upcomingInterviewsCount": 2,
      "upcomingDeadlinesCount": 3,
      "overdueDeadlinesCount": 1,
      "responseRate": 71.4,
      "interviewConversionRate": 42.9,
      "selectionRate": 14.3
    },
    "applications": {
      "byStatus": {
        "Applied": 2,
        "Shortlisted": 1,
        "Interview": 2,
        "Selected": 1,
        "Rejected": 1
      },
      "byJobType": {
        "Internship": 3,
        "Full-time": 2,
        "Part-time": 1,
        "Contract": 1
      },
      "monthlyTrend": [
        { "month": "2026-07", "count": 0 }
      ]
    },
    "interviews": {
      "byStatus": {
        "Scheduled": 2,
        "Completed": 1,
        "Cancelled": 1,
        "Rescheduled": 1
      },
      "byType": {
        "Phone": 1,
        "Video": 1,
        "Onsite": 1,
        "Technical": 1,
        "HR": 1
      }
    },
    "upcomingDeadlines": [],
    "upcomingInterviews": [],
    "recentApplications": []
  }
}
```

- **Error Responses:** `400` (invalid or unknown query parameters), `401` (unauthenticated), `429` (rate limit), `503` (database unavailable)

### Profile & Account Management (Phase 3 — Module 4)

- **`GET /api/auth/me`** — Canonical profile read endpoint (documented above under Authentication).
- **`PATCH /api/profile`** — Updates the authenticated user's `name` and/or `themePreference` (`system | light | dark`, default `system`).
  - **Authentication:** Required (`applytrack_token` HTTP-only cookie or `Authorization: Bearer <token>`)
  - **CSRF / Rate Limit:** Enforces fail-closed CSRF origin/referer validation for cookie-bearing requests and general API rate limit (`120` requests / `15` min).
  - **Request Body:** `{ name?, themePreference? }` (at least one field required; rejects `email`, `passwordHash`, `tokenVersion`, or unknown keys with `400`).
  - **Success Response (`200 OK`):** `{ success: true, message: "Profile updated successfully", data: { user } }` (never includes `passwordHash` or `tokenVersion`).
  - **Error Responses:** `400`, `401`, `403` (CSRF), `429`, `503`.
- **`PATCH /api/auth/password`** — Verifies `currentPassword`, enforces the 72 UTF-8 byte bcrypt ceiling on `newPassword` (without breaking legacy password verification), performs an atomic compare-and-swap update on `passwordHash` and `tokenVersion`, revokes all previously issued JWTs (cookie and Bearer), and delivers the rotated JWT cleanly per auth mode:
  - **Cookie-authenticated requests:** Rotates the HTTP-only `applytrack_token` cookie (`data: { user }` — no `token` in JSON).
  - **Bearer-only requests:** Returns the newly rotated Bearer token in the JSON response (`data: { user, token }`) with no cookie set.
  - **Authentication & Rate Limit:** Required (`applytrack_token` cookie or `Authorization: Bearer <token>`), fail-closed CSRF-protected for cookies, general auth limiter (`20` / `15` min) + dedicated per-user/IP password-change limiter (`5` / `15` min).
  - **Request Body:** `{ currentPassword, newPassword }` (`newPassword` min `8` chars, max `72` UTF-8 bytes, must differ from `currentPassword`; rejects unknown keys with `400`).
  - **Error Responses:** `400`, `401` (unauthenticated, conflicting/revoked token, or incorrect `currentPassword`), `403` (CSRF), `409` (concurrent password update conflict), `429`, `503`.

---

## 3. Planned Endpoints (Phase 4)

- React UI integration (`client/`) — Phase 4
