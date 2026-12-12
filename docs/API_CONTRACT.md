# ApplyTrack — API Contract

Base URL (local development): `http://localhost:5000/api`

---

## 1. Authentication & Cookie Security Model

- `POST /api/auth/login` sets an HTTP-only JWT cookie named `applytrack_token` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in `production`, `Max-Age` derived from `JWT_EXPIRES_IN`).
- The JWT is **not** returned in the JSON response body when using cookie authentication.
- Protected endpoints read the JWT from `req.cookies.applytrack_token` (with optional `Authorization: Bearer <token>` header fallback).
- CORS is configured with `credentials: true` restricted to `CLIENT_URL`.
- Cross-site state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) carrying the auth cookie validate `Origin`/`Referer` against `CLIENT_URL` alongside `SameSite=Lax` cookies.

---

## 2. Implemented Endpoints

### Health Check

- **Endpoint:** `GET /api/health`
- **Authentication:** None (public)
- **Database Required:** No
- **Success Response (`200 OK`):**

```json
{
  "success": true,
  "message": "ApplyTrack API is running"
}
```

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
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
}
```

- **Error Responses:** `400` (validation/JSON error), `401` (`"Invalid email or password"`), `429` (rate limit), `503` (database unavailable)

### Get Current User

- **Endpoint:** `GET /api/auth/me`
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
      "createdAt": "...",
      "updatedAt": "..."
    }
  }
}
```

- **Error Responses:** `401` (missing, invalid, malformed, expired token, or user no longer exists), `429` (rate limit), `503` (database unavailable)

### Logout User

- **Endpoint:** `POST /api/auth/logout`
- **Authentication:** Clears `applytrack_token` cookie using matching `Path`, `HttpOnly`, `SameSite`, and `Secure` attributes
- **Database Required:** No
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

All endpoints under `/api/applications` require authentication (`applytrack_token` HTTP-only cookie or `Authorization: Bearer <token>`) and are rate-limited (`120` requests / `15` min) and strictly scoped to the authenticated user (`req.user.id`).

- **`POST /api/applications`** — Creates an application (`201 Created`).
  - Body: `{ company, role, jobType, location?, jobUrl?, status?, applicationDate?, deadline?, notes? }`
  - `jobType`: `Internship | Full-time | Part-time | Contract`
  - `status`: `Applied | Shortlisted | Interview | Selected | Rejected` (default `Applied`)
  - Rejects `userId` or unknown keys (`400`).
- **`GET /api/applications`** — Lists applications owned by the authenticated user (`200 OK`) with `{ applications, pagination }`.
  - Query params: `search` (matches `company` or `role`), `status`, `jobType`, `page` (default `1`, max `1000`), `limit` (default `10`, max `100`), `sortBy` (`createdAt | updatedAt | applicationDate | deadline | company | role | status`), `sortOrder` (`asc | desc`).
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

---

## 3. Planned Endpoints (Phase 3+ — Not Yet Implemented)

- `/api/analytics` — Aggregated status counts and upcoming deadlines derived from real user records
