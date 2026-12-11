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

---

## 3. Planned Endpoints (Phase 3+ — Not Yet Implemented)

- `/api/applications` — Protected CRUD, search, filtering, status updates, and pagination
- `/api/interviews` — Protected interview scheduling and notes tied to user applications
- `/api/analytics` — Aggregated status counts and upcoming deadlines derived from real user records
