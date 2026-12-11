# ApplyTrack

Centralized Internship and Job Application Management System built with the MERN stack for the Frigga Cloud Software Developer Internship Assessment.

## Current Phase

**Phase 2: Backend Architecture and Authentication**

- **Frontend:** React + Vite + Tailwind CSS v4 temporary environment verification screen (Phase 1 foundation preserved)
- **Backend:** Node.js + Express.js ES module REST API with MongoDB/Mongoose configuration, `User` model, Zod validation, `bcryptjs` hashing, rate limiting, Helmet, CORS (`credentials: true`), CSRF origin check, and HTTP-only cookie JWT authentication (`register`, `login`, `me`, `logout`)

## Tech Stack

- **Frontend:** React, Vite, JavaScript (ES Modules), Tailwind CSS v4 (`@tailwindcss/vite`), React Router, Axios
- **Backend:** Node.js (>= 22.12), Express.js, Mongoose, Zod, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `express-rate-limit`, Helmet, CORS, `dotenv`
- **Database:** MongoDB Atlas via Mongoose (`Users` implemented; `Applications` and `Interviews` planned)

## Environment Setup

1. Create local `.env` files from the templates (never commit `.env` files):
   - `client/.env.example` -> `client/.env` (`VITE_API_URL=http://localhost:5000/api`)
   - `server/.env.example` -> `server/.env`:
     - `PORT=5000`
     - `NODE_ENV=development`
     - `CLIENT_URL=http://localhost:5173`
     - `MONGODB_URI=` *(MongoDB Atlas SRV connection string)*
     - `JWT_SECRET=` *(random 32+ character secret)*
     - `JWT_EXPIRES_IN=7d`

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

## Authentication Testing & Postman

- **Backend unit & HTTP tests (no live DB required for unit suite; live Atlas test runs when `MONGODB_URI` and `JWT_SECRET` are set):**

```powershell
cd ApplyTrack\server
npm test
```

- **Postman Collection:** Import [`docs/ApplyTrack_Auth.postman_collection.json`](docs/ApplyTrack_Auth.postman_collection.json).
  1. Run **Health Check** (`GET /api/health`).
  2. Run **Register User** (`POST /api/auth/register`).
  3. Run **Login User** (`POST /api/auth/login`) — Postman stores the `applytrack_token` HTTP-only cookie in its cookie jar automatically (not exposed in JSON).
  4. Run **Get Current User** (`GET /api/auth/me`) — uses the stored HTTP-only cookie.
  5. Run **Logout User** (`POST /api/auth/logout`) — clears `applytrack_token`.

## Documentation

- [Project Specification](docs/PROJECT_SPEC.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [API Contract](docs/API_CONTRACT.md)
- [Postman Collection](docs/ApplyTrack_Auth.postman_collection.json)
- [Code0 Activity Log](docs/CODE0_LOG.md)
