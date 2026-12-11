# ApplyTrack

Centralized Internship and Job Application Management System built with the MERN stack for the Frigga Cloud Software Developer Internship Assessment.

## Current Phase

**Phase 1 (Stage A): Project Foundation**

- React + Vite + Tailwind CSS v4 frontend with a temporary environment verification screen
- Node.js + Express.js ES module backend with `GET /api/health`
- Modular monolithic folder structure prepared for Phase 2 MongoDB, authentication, and CRUD modules

## Tech Stack

- **Frontend:** React, Vite, JavaScript (ES Modules), Tailwind CSS v4 (`@tailwindcss/vite`), React Router, Axios
- **Backend:** Node.js (>= 22.12), Express.js, Helmet, CORS, dotenv
- **Database (Phase 2):** MongoDB (planned collections: `Users`, `Applications`, `Interviews`)

## Environment Setup

1. Copy environment templates when configuring local secrets (do not commit `.env` files):
   - `client/.env.example` -> `client/.env`
   - `server/.env.example` -> `server/.env`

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

4. Verify API health endpoint:
   - `GET http://localhost:5000/api/health` returns:
     `{"success":true,"message":"ApplyTrack API is running"}`

## Documentation

- [Project Specification](docs/PROJECT_SPEC.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [API Contract](docs/API_CONTRACT.md)
- [Code0 Activity Log](docs/CODE0_LOG.md)
