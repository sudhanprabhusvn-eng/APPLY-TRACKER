# ApplyTrack — Production Deployment Guide

ApplyTrack is structured cleanly with a static React/Vite frontend (`client/`) and an Express/Mongoose REST API (`server/`) backed by MongoDB Atlas.

---

## 1. Architecture Overview

- **Frontend (`client/`):** Static SPA (`npm run build` → `client/dist/`) with React Router client-side routing (`client/vercel.json` included for SPA fallback rewrites).
- **Backend (`server/`):** Stateless Node.js 22+ Express service (`npm start` → `node src/server.js`) with readiness probes (`/api/health`, `/api/health/ready`), structured JSON logs, and request correlation IDs (`X-Request-Id`).
- **Database:** MongoDB Atlas (replica set topology required for multi-document transactions on Application cascade deletion and Interview creation/reassignment).

---

## 2. Critical Cross-Origin Cookie Considerations

ApplyTrack authenticates browser sessions via an HTTP-only cookie named `applytrack_token` combined with `withCredentials: true` on Axios and fail-closed `Origin`/`Referer` CSRF verification on mutations.

Choose the cookie/domain topology matching your hosting setup:

### Option A — Separate Origins (e.g., Vercel frontend + Render API)

When frontend (`https://applytrack.vercel.app`) and backend (`https://applytrack-api.onrender.com`) have **different domains**:

1. Both frontend and backend **must** serve over **HTTPS**.
2. Set `COOKIE_SAMESITE=none` on the backend (`getAuthCookieOptions()` automatically enforces `Secure: true`).
3. Set `CLIENT_URL=https://applytrack.vercel.app` (exact frontend origin, comma-separated if multiple).
4. Set `TRUST_PROXY=1` on platforms behind a single reverse proxy (Render/Railway/Fly) so Express rate limiting reads the client IP correctly.
5. Set `VITE_API_BASE_URL=https://applytrack-api.onrender.com/api` in the frontend build environment.

### Option B — Shared Same-Site Origin or Proxy Rewrite (Recommended for Safari ITP / Third-Party Cookie Resilience)

Modern browsers (especially Safari ITP) may block third-party `SameSite=None` cookies across unrelated domains. For maximum browser reliability:

- Host frontend and API under the **same site** (e.g., `app.example.com` + `api.example.com`), **or** proxy `/api/*` from the frontend origin to the backend so requests remain first-party (`COOKIE_SAMESITE=lax`).

---

## 3. Database Setup (MongoDB Atlas)

1. Provision a MongoDB Atlas cluster (M0/shared or dedicated replica set — transactions require a replica set or `mongos`).
2. Create a least-privilege database user with read/write permissions limited to the ApplyTrack database.
3. Configure MongoDB Atlas Network Access to allow outbound IPs from your backend hosting provider.
4. Enable Atlas automated snapshots/backups according to retention policy.
5. Do **not** embed credentials in `render.yaml`, CI workflows, or Git history.

---

## 4. Backend Deployment (Render / Node Hosting)

A ready-to-use Blueprint template is included at [`render.yaml`](../render.yaml):

- **Root Directory:** `server`
- **Build Command:** `npm ci --omit=dev`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/health` (and `/api/health/ready` once MongoDB is connected)
- **Required Environment Secrets (configure in provider dashboard):**
  - `NODE_ENV=production`
  - `CLIENT_URL`
  - `MONGODB_URI`
  - `JWT_SECRET` (random `>= 32` characters)
  - `JWT_EXPIRES_IN=7d`
  - `COOKIE_SAMESITE=none` *(or `lax` if same-site/proxied)*
  - `TRUST_PROXY=1`

---

## 5. Frontend Deployment (Vercel / Netlify / Cloudflare Pages)

A Vercel SPA rewrite configuration is provided at [`client/vercel.json`](../client/vercel.json):

- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_BASE_URL=https://<your-api-host>/api`

> **Important:** SPA hosting providers must rewrite non-asset paths (`/(.*)`) to `/index.html` so refreshing protected routes (`/dashboard`, `/applications/:id`, `/interviews`, `/analytics`, `/profile`, `/settings`) does not return HTTP 404.

---

## 6. Post-Deployment Smoke Verification

1. `GET https://<api-host>/api/health` → `200 { "success": true, "message": "ApplyTrack API is running" }`
2. `GET https://<api-host>/api/health/ready` → `200 { "success": true, "database": "connected" }`
3. Verify `X-Request-Id` response header is emitted.
4. Open `https://<frontend-host>` and test Register → Login → Dashboard → Create/Edit/Export/Delete Application → Interview schedule → Analytics → Profile & Theme update → Logout.
