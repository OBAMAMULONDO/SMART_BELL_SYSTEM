# Smart Bell System

A React + Express app for school bell schedules and weekly timetable authoring. The bell side runs a Monday–Sunday, 10-period (chamber) schedule with Monday as the base template, imports Lantiv Timetabler Excel exports, and talks to an ESP32 + DS3231 RTC + relay controller. The authenticated `/builder` route adds a drag-and-drop weekly timetable workspace backed by one shared validation engine.

## Run it locally

Node.js is required; MongoDB is optional. Without `MONGODB_URI`, the backend uses an in-memory store so you can try the app without a database.

```bash
# from smart-bell-system/
npm install
npm install --prefix server
cp server/.env.example server/.env
npm run dev            # frontend on :5173
npm run --prefix server dev   # backend on :4000, in a second terminal
```

From the repository root, `npm run dev:all` starts both processes in one command. The frontend proxies `/api` to the Express server on `http://localhost:4000`.

Set `MONGODB_URI`, `SESSION_SECRET`, and `AUTH_PAYLOAD_SECRET` in `server/.env` before using authentication in production; `.env.example` lists the rest.

## What works today

- **Weekly bell grid (Mon–Sun × 10 periods):** Monday defines the default periods. Editing a period or bell toggle asks whether to apply it to this day or all days.
- **Per-period bell flags:** separate `ring_start` / `ring_end` switches, day-specific overrides, and mute.
- **Lantiv Excel import:** `.xlsx` / `.xls` files parsed in the browser with SheetJS (`xlsx`), no Lantiv API or OCR.
- **Timetable Builder (`/builder`):** authenticated, occurrence-based weekly workspace with `@hello-pangea/dnd` drag-and-drop, draft/publish, versioned saves, undo/redo, and class/teacher/room views. One shared validator (`server/src/services/schedulingEngine.js`) checks breaks, boundaries, teacher/class/room double-booking, subject qualification, availability, and weekly quantities.
- **Auth:** Gmail-only Google OAuth and email/password (`scrypt`) with an HttpOnly `sb_session` cookie. Without Google credentials, `/api/auth/google/start` redirects to `/login?error=oauth_not_configured`.
- **Rwanda clock:** `useRwandaClock` formats the live clock in `Africa/Kigali` (CAT, UTC+2).
- **Device status page:** controller ID, firmware, Wi-Fi, last sync, RTC state, next bell, and a master ON/OFF switch with confirmation.
- **Tooling:** `driver.js` guided tour, `gsap` motion with a `prefers-reduced-motion` guard, `sweetalert2` confirmations, PostHog analytics, and an AES-256-GCM BYOK MCP assistant drawer.

## API

| Method | Endpoint | What it does |
| --- | --- | --- |
| `GET` | `/api/schedule` | Returns `default_periods` and `day_overrides` |
| `PUT` | `/api/schedule/default/:period` | Updates a default period (all days) |
| `PUT` | `/api/schedule/override` | Upserts a day override or mute state (this day only) |
| `DELETE` | `/api/schedule/override/:day/:period` | Resets a day/period to Monday's default |
| `POST` | `/api/schedule/import` | Bulk-saves a parsed Lantiv Excel schedule |
| `GET` | `/api/today` | ESP32 endpoint: sorted active ring times for today, e.g. `["07:30", "08:10", "08:50"]` |
| `GET` | `/api/status` | Device health, last sync, RTC status, master power state |

The `/builder` workspace, reports, versioning, onboarding, device, and BYOK MCP routes also live under `/api`; see `server/src/routes/` and `docs/ARCHITECTURE.md`.

## Data model (template + overrides)

Only the 10 default periods and day-specific exceptions are stored:

```json
// default_periods (initialized from Monday)
{
  "period_number": 6,
  "label": "Chamber 6",
  "start_time": "11:40",
  "end_time": "12:20",
  "ring_start": true,
  "ring_end": true,
  "enabled": true
}

// day_overrides (1 = Monday ... 7 = Sunday)
{
  "day_of_week": 3,
  "period_number": 6,
  "custom_start": "11:50",
  "custom_end": "12:30",
  "is_muted": false
}
```

## Stack

| Layer | Uses |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript, Tailwind CSS v4, `lucide-react`, `xlsx`, `driver.js`, `gsap`, `sweetalert2`, `@hello-pangea/dnd` |
| Backend | Node.js, Express 4, Mongoose 8 / MongoDB with an in-memory fallback, `helmet`, `express-rate-limit`, `posthog-node` |
| Deployment | Vercel (`vercel.json`) |

Flat green / white / black palette (`#15803D`, `#FFFFFF`, `#000000`), `lucide-react` icons only, no gradients. Exact values are in `docs/design-system/tokens.md`.

## Checks

```bash
npm run lint
npm run build
npm run smoke --prefix server
npm run test:scheduling --prefix server
npm run test:versioning --prefix server
```

## Docs

- `docs/REQUIREMENTS.md` — target product requirements and role matrix.
- `docs/ARCHITECTURE.md` — data model, API, and the implemented `/builder` slice.
- `docs/design-system/UI_DESIGN.md`, `docs/design-system/tokens.md`, `docs/design-system/screens-and-states.md` — visual and interaction spec.
- `docs/AUTHENTICATION.md`, `docs/MCP_SERVICE.md`, `docs/PERFORMANCE.md` — auth, BYOK assistant, performance rules.
- `docs/KEEPMIND.md` — long-term memory for coding agents; read before changing code or docs.
- `docs/SYSTEM_OVERRIDE.md` — non-negotiable project rules.
- `FEATURE.md` — original Smart Bell feature specification.

## Known limitations

- Sessions are in-memory and lost on server restart; persistent sessions and full 5-role RBAC are planned.
- Pre-alarm notifications, exam/holiday profiles, multi-zone relays, and Lantiv import into normalized timetable entities are specified in `FEATURE.md` and `docs/REQUIREMENTS.md` but not implemented yet.

## Branches

`master` is retired. Land work on `staging` through `feature/<area>`, `fix/<issue>`, or `docs/<topic>` branches, then promote verified `staging` to `main`. See `docs/SYSTEM_OVERRIDE.md` §5.
