# AUTHENTICATION.md — Smart School Bell System

Production-grade authentication, hardening, email delivery, and public legal/info pages specification for the **Smart School Bell System**.

---

## 1. Supported Sign-In & Account Flows

1. **Google Sign-In (Primary Priority):** Default, fastest sign-in flow for school staff and administrators via OAuth/OIDC.
2. **Email OTP Code or Magic Link:** Passwordless sign-in sending a short-lived verification code or one-time login link via **Resend**.
3. **Email + Password Registration & Login:** Fallback account creation and sign-in with sane password rules, password visibility toggle, Caps Lock detection, and expiring reset links (never emailed plaintext passwords).

---

## 2. Security & Auth Hardening

- **Transport & Cookie Discipline:** Enforce HTTPS/HSTS. Store session identifiers in `HttpOnly`, `Secure`, and `SameSite` cookies rather than `localStorage` bearer/session tokens.
- **Parameterized Queries & Sanitization:** Use parameterized DB queries/ORMs and strict output escaping; never interpolate credentials or render raw HTML from error or redirect strings.
- **Rate Limiting, Backoff & Bot Defense:** Throttle auth, OTP, and magic-link endpoints by IP, identifier, and ASN; apply progressive delays or Turnstile/CAPTCHA only on elevated risk.
- **Generic Failure Responses:** Return uniform error messages on login failures to prevent account enumeration while writing detailed diagnostic events to server-side audit logs.
- **Anti-CSRF & Open-Redirect Guards:** Protect state-changing auth routes with CSRF tokens or Fetch metadata checks, and validate `returnTo` / `next` URLs against an explicit allowlist.
- **Session Lifecycle Controls:** Rotate session IDs/refresh tokens on sign-in, enforce idle and absolute timeouts, and support immediate revocation on logout or compromise.
- **Payload Encoding / Decoding:** Encode outgoing auth/email request payloads and decode incoming responses consistently at the transport/API boundary (paired with TLS and schema validation; never treat encoding as a substitute for encryption or hashing).

---

## 3. Resend Email Delivery (OTP & Magic Links)

- **Provider:** **Resend** transactional email API.
- **Configuration (Environment Variables Only — Never Commit Secrets):**
  - `RESEND_API_KEY` — Resend API key (supplied at deploy/runtime).
  - `RESEND_FROM_EMAIL` — Verified sender address (e.g., `noreply@yourdomain.rw`).
  - `AUTH_PAYLOAD_SECRET` — Server-side key used for encoding/decoding auth envelopes where required.
- **Behavior:** Codes and magic links expire quickly, are single-use, and are rate-limited per recipient and IP.

---

## 4. UX, Forms, Accessibility & Multi-Tab Sync

- **Browser & Ergonomics:** Proper `autocomplete` attributes (`username`, `current-password`, `one-time-code`), paste allowed, inline validation, show/hide password toggle, Caps Lock warning, and submit-button lock during in-flight requests.
- **Recovery & Continuity:** Carry entered email into forgot-password/OTP flows and preserve the intended destination across redirects.
- **Cross-Tab Sync:** Broadcast login, logout, and session-expiry events via `BroadcastChannel` (with `storage` fallback) so stale tabs stop firing unauthorized calls.
- **Accessibility & Telemetry:** Explicit `<label>` bindings, logical tab order, focus management on errors/OTP steps, `aria-live` announcements, and structured audit logs (success, failure reason, MFA/OTP challenge, latency—never raw passwords, tokens, or API keys).
- **Decoupled Auth Boundary:** Keep UI state separate from token/session refresh queues with single-flight refresh locks to avoid race-condition logouts.

---

## 5. Brand Identity & Public Pages

- **Brand Logo:** Display the system logo cleanly in the auth header, navigation bar, and emails using the flat green/white/black design rules (no gradients, no emojis).
- **Required Public & Info Pages:**
  - **`/privacy-policy`** — Data collection, OAuth/Resend email handling, retention, and school privacy terms.
  - **`/help`** — Sign-in troubleshooting, OTP/magic-link guide, Lantiv Excel import help, and bell sync FAQs.
  - **`/about`** — Intended school use cases (Lantiv timetables, 10-chamber schedules, Rwanda CAT clock sync, ESP32 + RTC hardware) and developer information.
  - **Additional Policy/Info Routes (as needed):** `/terms` (Terms of Use) and `/security` (Responsible disclosure / auth notes).