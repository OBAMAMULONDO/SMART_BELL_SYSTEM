# AUTHENTICATION.md — Authentication & Authorization

**Status:** Target specification for the Timetable & Substitution Management System, aligned with implemented Smart Bell auth slice where noted.  
**Cross-references:** `REQUIREMENTS.md` §2 (role matrix), `ARCHITECTURE.md` §4.1 & §5, `MCP_SERVICE.md`, `SYSTEM_OVERRIDE.md` rules 7–8.

---

## 1. Identity Model

Users belong to a school tenant (`tenantId`) and hold one role: `super_admin`, `school_admin`, `timetable_manager`, `teacher`, `viewer`. Role capabilities are defined in `REQUIREMENTS.md` §2 and enforced **server-side on every request**; UI gating is a convenience only.

---

## 2. Registration & Login

1. **Google OAuth (primary):** OIDC authorization-code flow; backend exchanges code with `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`, verifies `id_token`, creates or links a `User` by provider ID/email, and issues an app session.
2. **GitHub OAuth (staff/admin):** Same backend-only exchange with `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`.
3. **Email + password registration & login (fallback):**
   - Password hashing with `argon2id` (or `bcrypt` cost >= 12); never plaintext, never reversible encryption.
   - Minimum 12 characters, email normalized lowercase, unique per tenant.
   - Generic failure message (`"Invalid credentials"`) to prevent account enumeration; detailed reason logged server-side without secrets.
4. **Email OTP / Magic Link (planned, Resend):** single-use, 10-minute expiry, rate-limited per recipient and IP, `RESEND_API_KEY` / `RESEND_FROM_EMAIL` env-only.

Self-registration and first-time OAuth sign-ins receive the `user` role. Administrator access must be granted by a trusted operator directly in the user store; do not make public registration an administrator bootstrap path. After changing a role, revoke the account's existing sessions so old access tokens cannot retain prior permissions.

For MongoDB deployments, an operator can promote a verified account with `db.users.updateOne({ email: "admin@example.org" }, { $set: { role: "admin" } })` in the application database. Confirm the account identity out of band before running this operation.

**OAuth redirect flow (implemented slice):** `/api/auth/google/start` (Gmail-only UI) → Google → `/api/auth/google/callback` → browser-bound, one-time state and `?next` validated against allowlist → sets HttpOnly auth cookies → redirects to `next`. With blank Google credentials, `/start` redirects to `/login?error=oauth_not_configured`; no auto-login stub.

---

## 3. Session & Token Handling

- Session token stored in `HttpOnly`, `Secure` (production), `SameSite=Lax` cookie named `sb_session`. **Never** store session tokens or OAuth secrets in `localStorage`.
- Current implementation uses an in-memory `sessions` Map (`server/src/middleware/auth.js`) with cryptographically random tokens and an 8-hour TTL. `requireAuth` strictly returns `401` without a valid session (no dev bypass). **Production target:** persistent session store with absolute timeout, rotation, and cross-tab sync.
- Anti-CSRF: `SameSite` cookie + Origin/Referer check or CSRF token on state-changing requests; allowlist for `next`/`returnTo` redirects (already implemented in `server/src/routes/auth.js`).
- Cross-tab sync via `BroadcastChannel` (fallback `storage` event) for login/logout/session-expiry.
- Rate limiting on `/api/auth/*` by IP and identifier with progressive backoff.

---

## 4. Protected Routes & Backend Authorization

| Layer | Mechanism |
| --- | --- |
| Frontend routes | `App.tsx` route guard: unauthenticated → read-only demo with no data; any data-entry attempt → `/login`; unauthorized role → `403` state; Teacher/Viewer see read-only UI. |
| Backend routes | `requireAuth` attaches `req.user` from cookie/Bearer token; `requireRole('school_admin', ...)` enforces matrix; `req.user.tenantId` scopes every query. |
| Sensitive endpoints | Publish, unpublish, user/role management, BYOK key save, and audit reads require `school_admin` or `super_admin`. |
| AI endpoints | `requireAdmin` + `tenantRateLimit` + explicit approval gate (`MCP_SERVICE.md`). |

**Never expose** `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `AUTH_PAYLOAD_SECRET`, `RESEND_API_KEY`, or tenant BYOK keys to frontend code, bundles, or logs. Secrets live in `server/.env` (gitignored) / runtime secret store.

---

## 5. Password Security & Account Recovery

- Argon2id hashing with unique salt per password; periodic rehash on parameter upgrades.
- Forgot password: rate-limited, single-use expiring reset token emailed via Resend; never email the current password.
- Session invalidation on password change; audit entry with actor and timestamp.
- Account lockout/backoff after repeated failures without revealing whether the account exists.

---

## 6. Authentication Error Handling

| Status | Code | UI behavior |
| --- | --- | --- |
| `401` | `UNAUTHENTICATED` | Redirect to `/login`, preserve `next` destination. |
| `403` | `FORBIDDEN` | Flat `TriangleAlert` error state, no mutation controls. |
| `429` | `RATE_LIMITED` | Retry-after message with cooldown. |
| Provider failure | `OAUTH_ERROR` | Generic message + retry link; server logs correlation ID only. |

---

## 7. Public & Policy Pages

`/privacy-policy`, `/help`, `/about`, `/terms`, `/security` — flat green/white/black styling, no gradients or emojis. `/about` describes the Timetable & Substitution Management System (native authoring, assignment-based model); legacy Smart Bell/hardware references are retained only while the old slice is active.

---

## 8. Current Implementation vs Target

| Capability | Status |
| --- | --- |
| Gmail-only OAuth button with real Google mark, safe redirect, HttpOnly cookie, `/api/auth/me`, `/api/auth/logout` | Implemented (redirects to `/login?error=oauth_not_configured` when creds blank) |
| Email + password registration/login with `scrypt` hashing and `20 req/min` limiter | Implemented (`server/src/utils/password.js`, `/api/auth/register`, `/api/auth/login`) |
| Strict `requireAuth` (401 unauthenticated), in-memory sessions (8h) + `requireAdmin` | Implemented |
| Demo preview with no data + login redirect on data entry | Implemented (`src/ui/layout/DemoPage.tsx`, `App.tsx`) |
| Full 5-role RBAC, OTP/magic link, persistent sessions, anti-CSRF, audit | **Planned** |
