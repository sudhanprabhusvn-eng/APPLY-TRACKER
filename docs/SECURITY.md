# ApplyTrack — Security Architecture & Controls

This document details the security controls implemented and verified across the ApplyTrack frontend and backend.

---

## 1. Authentication & Session Security

- **Password Hashing:** `bcryptjs` with work factor `12` (`BCRYPT_SALT_ROUNDS = 12`).
- **72-Byte UTF-8 Bcrypt Ceiling:** New passwords (`registerSchema`, `changePasswordSchema`, and `authService`) validate UTF-8 byte length `<= 72` bytes via `Buffer.byteLength(password, 'utf8')` on the backend and `TextEncoder` on the frontend so multibyte passwords cannot be silently truncated by bcrypt. Legacy password verification remains compatible.
- **Timing-Normalized Login:** Nonexistent emails run a dummy `bcryptjs.compare` against a precomputed hash before returning generic `401 Invalid email or password`.
- **JWT Signing & Secret Strength:** HS256 JWTs (`jsonwebtoken`), enforcing non-empty `JWT_SECRET` and minimum `32`-character secret length in `production`.
- **HTTP-Only Cookie Sessions:** Login (`POST /api/auth/login`) and cookie-based password change (`PATCH /api/auth/password`) set `applytrack_token` with `httpOnly: true`, `path: '/'`, `sameSite: 'lax' | 'strict' | 'none'`, and `secure: true` in `production` or when `SameSite=None`. JWTs are never returned in JSON bodies for cookie-authenticated flows and never stored in `localStorage` or `sessionStorage`.
- **Credential Precedence (`extractCredentials`):** Rejects requests supplying **both** an auth cookie and an `Authorization: Bearer` header with `401 Conflicting authentication credentials`.
- **Bearer Password-Change Token Delivery:** Cookie-authenticated `PATCH /api/auth/password` rotates the HTTP-only cookie; Bearer-only `PATCH /api/auth/password` returns the rotated `{ user, token }` in JSON.
- **Server-Side Session Revocation (`tokenVersion`):**
  - `POST /api/auth/logout` increments `user.tokenVersion` globally and clears the `applytrack_token` cookie idempotently, immediately invalidating all existing cookie and Bearer JWTs for that account.
  - `PATCH /api/auth/password` performs an atomic compare-and-swap update keyed on `{ _id, passwordHash, tokenVersion }` (returning `409` on concurrent password-change race loss) and increments `tokenVersion`.

---

## 2. Authorization & Resource Ownership

- Every protected endpoint (`/api/auth/me`, `/api/auth/password`, `/api/profile`, `/api/applications/*`, `/api/interviews/*`, `/api/analytics`) enforces JWT authentication and database readiness.
- Every query, update, aggregation (`$match`), and deletion scopes strictly by authenticated `req.user.id` (never trusting `userId` from query/body payloads).
- Cross-user resource reads/updates/deletes and cross-user `applicationId` references return `404` to prevent IDOR enumeration.
- Mongoose model transforms strip `passwordHash`, `tokenVersion`, and `__v` from serialized JSON/object responses.

---

## 3. Input Validation, Injection & Web Protections

- **Strict Schema Validation:** Zod `.strict()` schemas validate request bodies and query parameters, rejecting unknown fields (`mass assignment`), malformed JSON (`400`), non-ObjectId path parameters (`400`), calendar-invalid dates (`2026-02-30`, `"0"`, numeric/null coercion), and non-HTTP(S) URLs (`javascript:`, `ftp:`).
- **Regex Injection Defense:** Search inputs escape regex metacharacters (`escapeRegex`) before constructing Mongoose regex filters.
- **CSV Formula Injection Defense (`utils/csv.js`):** Neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab/CR), including after leading whitespace or control characters, and properly escapes commas, double quotes, and newlines.
- **XSS & Open Redirect Defense:** React JSX escapes all text output (zero `dangerouslySetInnerHTML`), external links enforce `http://`/`https://` + `rel="noopener noreferrer"`, and `getSafeRedirectTarget` restricts post-login redirects to internal paths without auth loops.
- **CSRF Protection (`csrfProtection.js`):** Fail-closed verification on cookie-authenticated mutations (`POST`, `PUT`, `PATCH`, `DELETE`): validates normalized `Origin` (preferred) or `Referer` against `CLIENT_URL`, rejecting missing headers, empty/opaque (`Origin: null`, `file://`), and mismatched origins with `403`.
- **Rate Limiting (`rateLimiters.js`):**
  - General `/api/*`: 120 requests / 15 min per IP
  - Auth endpoints (`/api/auth/*`): 20 requests / 15 min per IP
  - Password change (`PATCH /api/auth/password`): 5 requests / 15 min keyed by `user.id + ipKeyGenerator(req.ip)`, respecting configurable `TRUST_PROXY` (`false` by default).
- **Security Headers & Safe Observability:** Helmet middleware is active on all routes; `requestContext` generates sanitized `X-Request-Id` headers; `logger.js` redacts credential/secret keys and production `500` responses never leak internal stack traces.
