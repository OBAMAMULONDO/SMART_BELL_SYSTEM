# KEEPMIND.md — Long-Term Development Memory

**Purpose:** Persistent memory for future coding agents. Read this before changing code or docs.  
**Golden rule:** Never claim a feature is implemented when it only exists in documentation. Update this file whenever architecture changes.  
**Cross-references:** `REQUIREMENTS.md`, `SYSTEM_OVERRIDE.md`, `ARCHITECTURE.md`, `design-system/UI_DESIGN.md`, `design-system/tokens.md`.

---

## 1. What the Project Is

The target product is the **Timetable & Substitution Management System**: a native, assignment-based weekly academic timetable application where administrators create classes, subjects, teachers, rooms, periods/breaks, drag teachers/subjects/rooms into timetable cells, detect conflicts immediately, handle smart substitutions, and publish validated versions. Excel/CSV/Lantiv import/export and AI assistance are **later integrations**, not the foundation.

The repository name (`SMART_BELL_SYSTEM`) is historical. It currently contains a working **Smart School Bell System** slice (bell schedule + hardware-oriented API + BYOK MCP drawer) that is being evolved toward the target product.

## 2. Primary Visual Reference

The screenshot supplied with the documentation brief (`Timetable` page: white fixed sidebar with 11 module links + Quick Actions, compact header with class/term/date/publish controls, 5 KPI cards, Table/Timetable toolbar + category legends, Mon–Sat dynamic period grid with color-coded cells and orange substitutions, 3 bottom summary blocks) is the **visual source of truth**. It is transcribed exactly in `design-system/UI_DESIGN.md`. No screenshot image is checked into the repo.

## 3. Selected Design Language

- Flat white / slate / emerald-green light theme (`#F8FAFC`, `#FFFFFF`, `#0F172A`, `#059669`, `#ECFDF5`), flat dark navy counterpart (`#0B132B`, `#131C35`, `#10B981`, `#94A3B8`, `#F8FAFC`).
- Category colors: Lecture green `#EAF7EE`, Lab blue `#EAF3FC`, Activity purple `#F1EAFB`, Break gray `#F3F4F6`, Substitution orange `#FCEBDD`.
- **Zero gradients**, `lucide-react` icons only, zero emojis, no clipping, pinned desktop sidebar / sticky mobile topbar.
- Exact values in `design-system/tokens.md`; motion in `src/design/motion.ts` with reduced-motion guard.

## 4. Core Architectural Decisions

1. **Assignment-based, not teacher-based:** `TimetableAssignment` links `classId + subjectId + teacherId + roomId + periodId + date/dayOfWeek` (`ARCHITECTURE.md` §4.11). Store IDs, not duplicated names.
2. **One shared validation engine** for drag preview, assignment writes, substitutions, and publishing. Never create a second scheduling engine.
3. **Server-authoritative RBAC** with `tenantId` scoping on every query.
4. **Immutable publications & version snapshots**; editing published data creates a new draft version.
5. **JSON-safe in-memory fallback** when `MONGODB_URI` is unset (`dbMode: 'memory'`), MongoDB otherwise.
6. **AI never writes directly** — draft → diff preview → admin approval → validated write → audit (`MCP_SERVICE.md`).
7. **DnD library choice:** `@hello-pangea/dnd` for target (`ARCHITECTURE.md` §8); legacy slice uses native HTML5 DnD.

## 5. Scheduling Business Rules (Must Never Break)

- No teacher double-booking at the same `(date, periodId)`.
- No room double-booking at the same `(date, periodId)`.
- Teacher must be qualified for the subject and available.
- Room must support lesson type (labs require `laboratory`) and capacity.
- Class cannot have two simultaneous lessons; assignments respect period boundaries and never overlap breaks.
- Breaks are full-width rows, never ordinary assignments.
- Never publish an invalid timetable; never hardcode KPI values when real data exists.

## 6. Naming Conventions & Component Organization

- TypeScript React components in `src/ui/{layout,timetable,overlays,states}/`; design tokens/themes/motion in `src/design/`; hooks in `src/hooks/`; API/types in `src/lib/`.
- Backend ESM `.js` modules in `server/src/{config,models,routes,services,middleware,utils}/`.
- Kebab-case branches (`feature/<area>`, `fix/<issue>`, `docs/<topic>`), scoped commit messages (`feat(ui): ...`, `fix(auth): ...`).
- API responses camelCase in new target endpoints; legacy Smart Bell endpoints use snake_case/camelCase mix — do not break them during migration.

## 7. Current Implementation Status (Verified — Do Not Overstate)

**Working today (branch `feature/timetable-builder`, from `feature/review` commit `e186702`; backend slice commit `8f1aece`):**
- React 19 + Vite 8 + TypeScript + Tailwind v4 frontend with `src/design/{tokens.css,themes.ts,motion.ts}` and `src/ui/` folder ownership; light/dark theme toggle (including collapsed-sidebar label fix); Gemini-style fixed collapsible sidebar + mobile drawer + user chip/sign out; `DemoPage` (no data, data-entry redirects to `/login`); `LoginPage` with real flat Google mark, Gmail-only OAuth button, email/password login + create-account toggle; legacy `TimetableBoard` with HTML5 DnD preview/drop tooltip, metrics, filters, break popover, auto-calc toast; `HelpDrawer` AI diff card; `EditPeriodModal`, `States`, `SettingsPage`, `StatusPage`; `xlsx` Excel import, `driver.js` tour, `gsap` motion, `sweetalert2` confirmations.
- **Standalone Timetable Builder on `/builder` (authenticated primary route):** `src/ui/builder/` (`TimetableBuilder`, `TimetableGrid`, modals, `ConflictPanel`, `PreviewModal`, `RecalcPreviewModal`), `src/lib/timetable.ts`, `src/lib/api.ts`, `@hello-pangea/dnd@^18.0.1`, Builder CSS in `src/App.css`. Create/select/delete timetables; mode switching; days/periods/breaks/entries CRUD; `@hello-pangea/dnd` drag for entries, breaks, and period reorder; floating drag preview, dashed green drop indicators, disabled invalid destinations; debounced server preview + conflict highlights; recalculation preview before significant auto-calc changes; save draft, preview, publish, create draft from published.
- Express backend with local MongoDB (`dbMode: mongo` verified via `npm run smoke`) + memory fallback; strict `requireAuth` (401 without session, no dev bypass); `scrypt` email/password register/login with `20 req/min` limiter; Gmail OAuth start/callback with HttpOnly `sb_session` cookie and safe redirect allowlist (redirects to `/login?error=oauth_not_configured` when creds blank); legacy `default_periods` + `day_overrides` schedule API, `/api/today`, `/api/status`; AES-256-GCM BYOK MCP with scoped tools, `20 req/min` tenant rate limit, audit logs, mock fallback; **Timetable Builder API** (`server/src/routes/timetables.js`) with `server/src/models/Timetable.js`, `server/src/services/timetableEngine.js` (single authoritative calculation/validation engine), and Mongo/memory store methods.
- Verification commands: `cd smart-bell-system && npm run lint && npm run build` and `cd smart-bell-system/server && npm run smoke` (all pass; build emits a >500 kB chunk warning).

**Documented but NOT implemented (target system):** Classes, Subjects, Teachers, Rooms, normalized `TimetableAssignment`, teacher/room availability and substitution engine, reports, Excel/CSV/Lantiv import/export, full 5-role RBAC, immutable `TimetableVersion` snapshots/audit logs, legacy `TimetableBoard` migration to `@hello-pangea/dnd`.

## 8. Completed Milestones

1. Documentation specs ingested; docs folder reorganized (`SYSTEM_OVERRIDE.md`, `docs/design-system/`).
2. Backend schedule API + OAuth callbacks + encrypted BYOK MCP with rate limit/audit.
3. Flat green/white/black design system + responsive dashboard + accessible overlays.
4. Gemini-style collapsible sidebar (pin/hover), fixed on scroll + mobile drawer.
5. Light/dark themes, KPI strip, toolbar, DnD preview, break popover, AI quick actions.
6. Complete documentation blueprint (this file set) for the assignment-based target system.
7. Strict auth gate + Gmail-only login + email/password registration (`e186702`).
8. Standalone Timetable Builder backend engine/API/persistence (`8f1aece`) and frontend Builder on `/builder`.

## 9. Known Limitations / Conflicts Discovered

- **Product identity shift:** Existing code implements bell scheduling (Mon–Sun default + overrides, 10 chambers); target docs specify a multi-class assignment-based timetable & substitution system. Both are documented honestly; migration is incremental, not a destructive rewrite.
- **Visual reference shift:** Earlier `SYSTEM_OVERRIDE.md` baseline was the "Weekly Timetable / Smart Bell" screenshot; the documentation brief's screenshot (11-module sidebar, 5 KPI cards, Mon–Sat grid, orange substitutions) is now authoritative for target UI. Updated `SYSTEM_OVERRIDE.md` reflects this while keeping zero-gradient/lucide/no-destructive-change rules.
- No screenshot image checked into repo; visual spec comes from the documentation brief text.
- Legacy `/api/schedule/import` uses `xlsx` and Monday-default model; target Excel import is future work.
- Build chunk >500 kB warning; lazy-loading planned (`PERFORMANCE.md`).
- Sessions still in-memory (lost on server restart); persistent session store needed before production. Gmail OAuth requires real `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` in `server/.env`.
- Legacy `TimetableBoard` DnD still shows notices; moving legacy assignments does not yet persist to backend. The new `/builder` DnD does persist via `/api/timetables`.
- `@hello-pangea/dnd` install reported `1 high severity vulnerability` in `npm audit`; not yet investigated.
- Published Timetable Builder records are immutable; editing creates a new draft instead of an immutable `TimetableVersion` snapshot with audit log.

## 10. Pending Milestones (Recommended Order)

1. **Current slice complete:** standalone Timetable Builder on `/builder` (periods/breaks/entries, DnD, server calculation/validation, draft/publish). Do **not** start future entity modules, AI, Excel import, or OAuth changes inside this slice.
2. Normalized Mongoose models + store abstraction for `Class`, `Subject`, `Teacher`, `Room`, `TimetableAssignment`; extend `timetableEngine.js` with availability/qualification/capacity validation.
3. Assignment drag-and-drop into cells + substitution engine with orange treatment and audit logs.
4. Immutable `TimetableVersion` snapshots + reports; migrate legacy `TimetableBoard` to `@hello-pangea/dnd` and exact screenshot replication (11 nav items, 5 KPIs, Mon–Sat grid, bottom summary).
5. Full 5-role RBAC/auth hardening, then future AI/MCP expansion and import/export.

## 11. How to Continue Safely

- Branch from `staging`, never touch `master` (`SYSTEM_OVERRIDE.md` §Git workflow).
- Implement one slice at a time; run `npm run lint`, `npm run build`, and `cd server && npm run smoke` before committing immediately with a scoped message.
- Keep `docs/` in sync with every architectural change; update this file's status section when a documented feature becomes real.
- Never delete working legacy code without authorization; extend or wrap it during migration.
