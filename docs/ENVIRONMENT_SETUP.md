# ApplyTrack — Environment Setup Guide

This guide covers configuring local development and production environments for ApplyTrack without exposing credentials or committing secret files.

---

## 1. Environment File Rules

- **Never commit** `server/.env`, `client/.env`, or `.env.*` files (`.gitignore` ignores all `.env` files while keeping `.env.example` templates tracked).
- **Never expose secrets** (`MONGODB_URI`, `JWT_SECRET`, database passwords) in frontend code, `VITE_*` variables, logs, or API responses.

---

## 2. Backend Environment (`server/.env`)

Copy `server/.env.example` to `server/.env` and configure the following variables:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `PORT` | No | `5000` | HTTP port the Express server binds to. |
| `NODE_ENV` | Yes (prod) | `development` | Set to `production` in deployed environments to enable strict secret/origin enforcement, `Secure` cookies, and generic `500` error masking. |
| `CLIENT_URL` | Yes (prod) | `http://localhost:5173` | Allowed frontend origin(s) for CORS (`credentials: true`) and fail-closed CSRF origin verification. Supports comma-separated origins (trailing slashes normalized automatically). |
| `MONGODB_URI` | Yes (prod) | — | MongoDB Atlas SRV connection string (`mongodb+srv://...`). Requires a replica set or supported sharded cluster for multi-document transactions. |
| `JWT_SECRET` | Yes | — | Cryptographic secret used to sign/verify HS256 JWTs. Must be **at least 32 characters** in `production`. |
| `JWT_EXPIRES_IN` | No | `7d` | JWT and `applytrack_token` cookie lifetime (`7d`, `12h`, `30m`, `60s`, or numeric seconds). |
| `COOKIE_SAMESITE` | No | `lax` | Cookie `SameSite` policy (`lax`, `strict`, or `none`). Setting `none` automatically enforces `Secure: true` for cross-origin HTTPS deployments. |
| `TRUST_PROXY` | No | `false` | Express `trust proxy` configuration (`false`, `1`, hop count, or `loopback`). Keep `false` locally; set `1` when deployed behind a single reverse proxy (e.g., Render) so rate limiters inspect the real client IP safely. |

### Startup Validation Behavior

- **Production (`NODE_ENV=production`):** Startup validates `JWT_SECRET` (`>= 32` chars), `MONGODB_URI`, `CLIENT_URL` (at least one valid `http`/`https` origin), and `COOKIE_SAMESITE` via `validateRuntimeEnvironment()` and fails fast (`exit 1`) if any mandatory value is missing or invalid.
- **Development (`NODE_ENV=development`):** Missing `MONGODB_URI` emits a structured warning and starts `/api/health` (`200`) while database-backed endpoints return `503 Database connection unavailable`.

---

## 3. Frontend Environment (`client/.env`)

Copy `client/.env.example` to `client/.env`:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | Yes (prod) | `http://localhost:5000/api` | Base URL of the ApplyTrack Express API (`https://your-api.example.com/api` in production). `VITE_API_URL` is also supported as a legacy fallback. |

---

## 4. Quick Local Setup

```powershell
# Backend
cd ApplyTrack\server
copy .env.example .env
# Populate MONGODB_URI and JWT_SECRET in server/.env
npm install
npm run dev

# Frontend (new terminal)
cd ApplyTrack\client
copy .env.example .env
npm install
npm run dev
```

- Frontend runs on `http://localhost:5173` (`strictPort: true` in `vite.config.js`).
- Backend runs on `http://localhost:5000`.
