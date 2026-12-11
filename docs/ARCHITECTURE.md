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

## 3. Database & Authentication Architecture (Phase 2)

- **Phase 2 (Implemented):**
  - Reusable MongoDB connection helper in `server/src/config/db.js` using `MONGODB_URI` with explicit failure handling (no silent fallback to another database).
  - `Users` Mongoose model in `server/src/models/User.js` (lowercase/trimmed unique `email`, `select: false` + JSON sanitization on `passwordHash`, automatic timestamps).
  - Zod request validation (`server/src/validators/authValidators.js` + `middleware/validateRequest.js`) and bcryptjs password hashing (`BCRYPT_SALT_ROUNDS = 12`).
  - HTTP-only JWT cookie authentication (`utils/cookies.js`, `utils/jwt.js`, `cookie-parser`), CORS `credentials: true`, rate limiting (`middleware/rateLimiters.js`), CSRF origin verification for cookie-bearing mutations (`middleware/csrfProtection.js`), reusable JWT auth middleware (`middleware/authMiddleware.js`), `GET /api/auth/me`, and `POST /api/auth/logout`.
- **Phase 3+ (Planned):**
  - **`Applications`** model and CRUD routes (`company`, `role`, `jobType`, `status`, `deadline`, `notes`, etc.).
  - **`Interviews`** model and CRUD routes (interview rounds, dates, formats, and preparation notes linked to applications).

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
