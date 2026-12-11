# ApplyTrack — API Contract

Base URL (local development): `http://localhost:5000/api`

---

## 1. Implemented Endpoints (Phase 1)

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

### Fallback / Error Responses

- **Unmatched Route (`404 Not Found`):**

```json
{
  "success": false,
  "message": "Route not found"
}
```

---

## 2. Planned Endpoints (Phase 2+ — Not Yet Implemented)

The following resource groups are planned for subsequent phases and are **not implemented in Phase 1**:

- `/api/auth` — User registration, login, and current user session verification
- `/api/applications` — Protected CRUD, search, filtering, status updates, and pagination
- `/api/interviews` — Protected interview scheduling and notes tied to user applications
- `/api/analytics` — Aggregated status counts and upcoming deadlines derived from real user records
