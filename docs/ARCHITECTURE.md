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

## 3. Database Plan (Deferred to Phase 2)

MongoDB is **not connected in Phase 1** and will be integrated in Phase 2.

Three primary collections are planned:
1. **`Users`** — Registered user accounts, hashed credentials, and profile preferences.
2. **`Applications`** — Internship and job application records (`company`, `role`, `jobType`, `status`, `deadline`, `notes`, etc.).
3. **`Interviews`** — Interview rounds, dates, formats, and preparation notes linked to applications.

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
