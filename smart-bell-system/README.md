Here is your complete **`README.md`**, ready to copy into the root of your repository.

````markdown
# Smart School Bell System

A lean, full-stack automated school bell scheduling system built with **React (Vite)** and **Tailwind CSS**. It imports **Lantiv Timetabler** Excel exports (`.xlsx` / `.xls`), manages a **Monday–Sunday, 10-period (chamber)** schedule with **Monday as the default template**, supports per-period overrides and mute toggles, and syncs with an **ESP32 + DS3231 RTC + Relay** bell controller.

---

## Features

- **Weekly Schedule Grid (Mon–Sun × 10 Periods):** Single dashboard showing Monday–Sunday across the top and Periods/Chambers 1–10 down the side.
- **Monday Default + Smart Overrides:** Monday sets the 10 base periods. Editing any period or bell toggle prompts you to apply the change to **This Day Only** or **All Days (Mon–Sun)**.
- **Per-Period Bell On/Off Toggle:** Mute or unmute any period globally or for a specific day (supports separate `ring_start` and `ring_end` flags).
- **Lantiv Excel Import (`.xlsx` / `.xls`):** Client-side parsing using SheetJS (`xlsx`)—no Lantiv API or error-prone image OCR required.
- **Guided Onboarding (`driver.js`):** Interactive, action-gated tutorial for new users covering the schedule grid, override modal, dropdown options, device status page, and master power switch.
- **Smooth Motion (`gsap`):** Lightweight, lifecycle-safe scroll animations via `gsap` and `@gsap/react` that respect `prefers-reduced-motion`.
- **Custom Alerts (`sweetalert2`):** High-contrast warning, confirmation, import summary, and error modals.
- **Pre-Alarm Mobile Notifications:** Configurable lead-time alerts (default: **5 minutes** before a bell) showing the period name, exact ring time, and countdown. Skips muted periods.
- **Rwanda Clock Synchronization:** Locked to **Africa/Kigali (CAT, UTC+2)** so the dashboard and schedule always match local school time, paired with NTP + DS3231 RTC on the ESP32 for offline accuracy.
- **Dedicated Device Status Page:** Displays controller ID, firmware version, Wi-Fi status, last sync time, RTC sync state, next scheduled bell, and a **Master System ON/OFF** toggle (with confirmation prompt).

---

## Tech Stack & Packages

### Frontend

| Package                                              | Purpose                                              |
| :--------------------------------------------------- | :--------------------------------------------------- |
| `react`, `react-dom`                                 | Core UI framework (bootstrapped with Vite)           |
| `tailwindcss`                                        | Flat, high-contrast styling                          |
| `lucide-react`                                       | Icons (zero emojis used anywhere in the UI)          |
| `xlsx` (SheetJS)                                     | Client-side Lantiv `.xlsx` / `.xls` timetable parser |
| `driver.js`                                          | Action-gated interactive user onboarding tour        |
| `gsap`, `@gsap/react`                                | Smooth scroll animations (`useGSAP`)                 |
| `sweetalert2`                                        | Custom confirmation, warning, and error pop-ups      |
| Notifications API / `@capacitor/local-notifications` | Pre-alarm mobile/browser warnings                    |

### Backend & Hardware

- **Backend:** Node.js + Express (backed by MongoDB, Supabase/PostgreSQL, or local JSON).
- **Hardware:** ESP32 (Wi-Fi) + DS3231 RTC module + Relay module wired to the school bell.

---

## UI Design Rules

- **Colors:** Flat **Green (`#15803D`)**, **White (`#FFFFFF`)**, and **Black (`#000000`)** text. **No linear or radial gradients.**
- **Feedback States:**
  - **Error:** Soft red (`#FEF2F2`), border `#F87171`, dark red text (`#991B1B`).
  - **Warning:** Soft yellow (`#FEFCE8`), border `#EAB308`, black/dark-amber text.
  - **Success:** Soft green (`#DCFCE7`), border `#22C55E`, black/dark-green text.
- **Responsive Layout:**
  - **Desktop (`>= 1024px`):** Full Mon–Sun × 10-period matrix.
  - **Tablet (`768px – 1023px`):** Horizontal scroll with a sticky left Period/Chamber column.
  - **Mobile (`< 768px`):** Day-tab switcher (`Mon`–`Sun`) with stacked period cards.
- **Action Priority:** Always show **Bell On/Off**, **Edit**, and a **More Options (`MoreVertical`)** dropdown for secondary actions (_Apply to all days_, _Reset to default_, _Delete override_, _Mute start/end separately_).
- **Required Screens:** Dashboard, Excel Import Review, Scope Warning Modal, Inline Validation Error, Loading Screen, Empty/Blank State, Error State with Retry, Device Status Page, and Custom 404 Page.

---

## Data Model (Template + Overrides)

Only **10 default periods** and **day-specific exceptions** are stored:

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
````

---

## Backend API Endpoints

| Method   | Endpoint                              | Description                                                                                          |
| -------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `GET`    | `/api/schedule`                       | Fetch all `default_periods` and `day_overrides`                                                      |
| `PUT`    | `/api/schedule/default/:period`       | Update a default period (**All Days**)                                                               |
| `PUT`    | `/api/schedule/override`              | Upsert a day override or mute state (**This Day Only**)                                              |
| `DELETE` | `/api/schedule/override/:day/:period` | Reset a day/period back to Monday's default                                                          |
| `POST`   | `/api/schedule/import`                | Bulk-save parsed Lantiv Excel schedule                                                               |
| `GET`    | `/api/today`                          | **ESP32 endpoint:** sorted list of active ring times for today (e.g., `["07:30", "08:10", "08:50"]`) |
| `GET`    | `/api/status`                         | Device health, last sync timestamp, RTC status, and master power state                               |

---

## Getting Started

```bash
# 1. Clone the repository
git clone <your-repo-url>
cd smart-school-bell-system

# 2. Install frontend dependencies
npm install
npm install lucide-react xlsx driver.js gsap @gsap/react sweetalert2

# 3. Run the development server
npm run dev

```

_(If running a separate Express backend, navigate to your server folder, run `npm install`, configure your database connection in `.env`, and start it with `npm start` or `node server.js`.)_

---

## Documentation

- **`PROJECT.md`** — System architecture, Lantiv Excel import pipeline, and hardware flow.
- **`REQUIREMENTS.md`** — Full package list, onboarding tour specs, notification rules, Rwanda clock sync, and Device Status requirements.

```

```

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — System architecture, Lantiv Excel import pipeline, and hardware flow.
- [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md) — Packages, onboarding tour, notifications, Rwanda clock sync, and Device Status page.
- [`docs/UI_DESIGN.md`](docs/UI_DESIGN.md) — Flat green/white/black palette, `lucide-react` icons, responsive tables, and screen states.
- [`docs/AUTHENTICATION.md`](docs/AUTHENTICATION.md) — Google OAuth, Resend OTP/magic links, hardening, and public legal/info pages.
- [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) — Initial load `Promise.all` strategy and request batching rules.

- [`docs/MCP_SERVICE.md`](docs/MCP_SERVICE.md) - Talks on the mcp service for the user can integrate 3rd party things to use in the system making it efficient and work off pc



### a very critical file to keep in mind
- [`docs/KEEPMIND.md`](docs/KEEPMIND.md) - Talks on what to keep in mind usage of git command to keep the project alive and running

---

## Backend (MongoDB)

```bash
cd server
npm install
cp .env.example .env   # fill MONGODB_URI, OAuth client IDs/secrets, secrets
npm start              # http://localhost:4000
npm run smoke          # API smoke check (OAuth callback, schedule, BYOK MCP)
```

Vite proxies `/api` to `http://localhost:4000`. OAuth callbacks use `GOOGLE_REDIRECT_URI` / `GITHUB_REDIRECT_URI` from `.env` and redirect to `/dashboard`.

## Branching & Release Strategy

- **`master`**: Untouched / retired. Do not push or merge work here.
- **`staging`**: Integration and pre-release branch; all features/fixes land here first and must pass checks.
- **`main`**: Production-ready branch, updated only by fast-forward/PR merge from verified `staging`.
- **Feature branches:** `feature/<area>-<short-name>`, `fix/<target>-<cause>`, `docs/<topic>` cut from `staging`.
- **Loop:** branch off `staging` → implement one slice → `npm run lint && npm run build` + `cd server && npm run smoke` → commit immediately (`feat(...)` / `fix(...)`) → merge into `staging`.