# ApplyTrack

Centralized Internship and Job Application Management System built with the MERN stack for the Frigga Cloud Software Developer Internship Assessment.

## Current Phase

**Phase 3 Complete (Modules 1–4): Backend API Complete**

- **Frontend:** React + Vite + Tailwind CSS v4 temporary environment verification screen (Phase 1 foundation preserved; full UI integration scheduled for Phase 4)
- **Backend:** Node.js + Express.js ES module REST API with MongoDB Atlas (`Users`, `Applications`, `Interviews`), Zod validation, `bcryptjs` hashing (72 UTF-8 byte ceiling on new passwords), rate limiting (including per-user/IP password-change limiter), Helmet, CORS (`credentials: true`), fail-closed CSRF origin/referer verification, HTTP-only cookie + Bearer JWT authentication (`tokenVersion` session revocation & atomic CAS password rotation), Applications CRUD + filtering/pagination + CSV export, Interviews CRUD + filtering/pagination + transactional cascade delete, Dashboard Analytics (`/api/analytics`), and Profile/Account Management (`/api/profile`, `/api/auth/password`).
  - **MongoDB Topology Requirement:** Multi-document transactions require a **replica set** or **supported sharded cluster** (satisfied by **MongoDB Atlas**). When MongoDB is configured, startup (`verifyTransactionTopology`) checks topology via the `hello` command and fails closed if the deployment is standalone or if the `hello` check fails, without exposing credentials or connection strings (non-production startup without `MONGODB_URI` keeps `/api/health` active while DB-backed routes return `503`).

## Tech Stack

- **Frontend:** React, Vite, JavaScript (ES Modules), Tailwind CSS v4 (`@tailwindcss/vite`), React Router, Axios
- **Backend:** Node.js (>= 22.12), Express.js, Mongoose, Zod, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `express-rate-limit`, Helmet, CORS, `dotenv`
- **Database:** MongoDB Atlas via Mongoose (`Users`, `Applications`, `Interviews` implemented)

## Environment Setup

1. Create local `.env` files from the templates (never commit `.env` files):
   - `client/.env.example` -> `client/.env` (`VITE_API_URL=http://localhost:5000/api`)
   - `server/.env.example` -> `server/.env`:
     - `PORT=5000`
     - `NODE_ENV=development`
     - `CLIENT_URL=http://localhost:5173`
     - `MONGODB_URI=` *(MongoDB Atlas SRV connection string)*
     - `JWT_SECRET=` *(random 32+ character secret; enforced at `>= 32` chars in `production`)*
     - `JWT_EXPIRES_IN=7d`
     - `TRUST_PROXY=false` *(optional; set to hop count such as `1` only behind a reverse proxy)*

2. Install dependencies:

```powershell
cd ApplyTrack\server
npm install

cd ..\client
npm install
```

3. Run locally:

```powershell
# Terminal 1 — Backend (http://localhost:5000)
cd ApplyTrack\server
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd ApplyTrack\client
npm run dev
```

## API Testing & Postman

- **Backend tests:**
  - `npm run test:unit` — Unit, schema, validation, CSV escaping, security, and mock-session transaction tests (no DB required)
  - `npm run test:integration` — Live MongoDB Atlas integration & concurrency tests (requires `MONGODB_URI` and `JWT_SECRET`; set `REQUIRE_LIVE_DB_TESTS=true` in CI so missing credentials fail loudly instead of skipping)
  - `npm test` — Runs all unit and integration tests

```powershell
cd ApplyTrack\server
npm test
```

- **Postman Collection:** Import [`docs/ApplyTrack_Auth.postman_collection.json`](docs/ApplyTrack_Auth.postman_collection.json) (covers Auth, Profile & Password Management, Applications CRUD/Filter/Pagination/CSV Export, Interviews CRUD/Filter/Pagination, and Dashboard Analytics).
  - Uses collection variables (`baseUrl`, `clientUrl`, `bearerToken`, `userEmail`, `userPassword`, `newPassword`, `applicationId`, `interviewId`) with no hardcoded secrets.
  - Cookie-authenticated mutating requests include `Origin: {{clientUrl}}` to satisfy fail-closed CSRF verification (or remove the cookie and use `Authorization: Bearer {{bearerToken}}`; do not send both simultaneously).
  - Run **Register User** → **Login User** (`applytrack_token` cookie stored in Postman cookie jar) → **Get Current User** (`GET /api/auth/me`) → **Profile**, **Applications**, **Interviews**, **Analytics**, and **Logout** (`POST /api/auth/logout`, which revokes active sessions via `tokenVersion`).

## Documentation

- [Project Specification](docs/PROJECT_SPEC.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [API Contract](docs/API_CONTRACT.md)
- [Postman Collection](docs/ApplyTrack_Auth.postman_collection.json)
- [Code0 Activity Log](docs/CODE0_LOG.md)
