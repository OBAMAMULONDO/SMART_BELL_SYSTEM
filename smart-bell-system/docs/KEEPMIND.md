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

1. **Occurrence-based, one central store:** `Timetable.occurrences` is the single source of truth; class/teacher/room resource views are generated from the same occurrences. `Activity` combines `classId + subjectId + teacherId + roomId + length + quantity`; `length` = consecutive periods per occurrence, `quantity` = weekly occurrences, required periods = `length × quantity`. Store stable IDs, not duplicated names.
2. **One shared validation engine** (`server/src/services/schedulingEngine.js`) for drag preview, candidate placement, full workspace validation, matches, availability, progress, and publishing. Never create a second scheduling engine.
3. **Server-authoritative RBAC** with `tenantId` scoping on every query.
4. **Immutable publications & version snapshots**; editing published data creates a new draft version.
5. **JSON-safe in-memory fallback** when `MONGODB_URI` is unset (`dbMode: 'memory'`), MongoDB otherwise.
6. **AI never writes directly** — draft → diff preview → admin approval → validated write → audit (`MCP_SERVICE.md`).
7. **DnD library choice:** `@hello-pangea/dnd` for target (`ARCHITECTURE.md` §8); legacy slice uses native HTML5 DnD.

## 5. Scheduling Business Rules (Must Never Break)

- Global validation across ALL saved and unsaved class timetables; never check one class in isolation.
- No teacher, class, or room double-booking on overlapping slots.
- Teacher must be qualified for the subject (many-to-many `TeacherSubjectQualification`), active, and available for the day/period.
- Breaks are full-width rows, never ordinary occurrences; multi-period occurrences must be consecutive and cannot span breaks or day boundaries.
- Hard blocking codes: `BREAK_BOUNDARY`, `INVALID_DAY`, `INVALID_CLASS`, `INVALID_ACTIVITY`, `INVALID_SUBJECT`, `SUBJECT_INACTIVE`, `SUBJECT_CURRICULUM_MISMATCH`, `INVALID_TEACHER`, `TEACHER_INACTIVE`, `TEACHER_NOT_QUALIFIED`, `INVALID_ROOM`, `ROOM_INACTIVE`, `TEACHER_UNAVAILABLE_DAY`, `TEACHER_UNAVAILABLE_PERIOD`, `CLASS_DOUBLE_BOOKING`, `TEACHER_DOUBLE_BOOKING`, `ROOM_DOUBLE_BOOKING`, `QUANTITY_EXCEEDED`.
- Soft constraint warnings allow explicit authorized overrides with audit fields (`qualificationOverride`, `workloadOverride`, `subjectArchiveOverride`, `reason`, `actor`): `QUALIFICATION_OVERRIDE`, `TEACHER_MAX_DAILY`, `TEACHER_MAX_WEEKLY`, `TEACHER_PREFERRED_PERIOD`, `TEACHER_CONSECUTIVE_LOAD`, `REQUIRED_QUANTITY_EXCEEDED`.
- Subject flexibility: name required; code/abbreviation/curriculum/category/level/description/color/metadata optional; no hardcoded TVET/REB lists; no globally unique subject-name constraint; institution-scoped/curriculum-aware; prefer deactivation/archival if subject in use.
- Synthetic matching probes use `activityId.startsWith('__')` to skip `INVALID_ACTIVITY`.
- `calculateProgress` uses `required = quantity * length` and exposes `length`, `requiredOccurrences`, `required`, `scheduled`, `remaining`, `percent`, `requirements`, `teacherWorkload`.
- Never publish an invalid timetable; never hardcode KPI values when real data exists.

## 6. Naming Conventions & Component Organization

- TypeScript React components in `src/ui/{layout,timetable,overlays,states}/`; design tokens/themes/motion in `src/design/`; hooks in `src/hooks/`; API/types in `src/lib/`.
- Backend ESM `.js` modules in `server/src/{config,models,routes,services,middleware,utils}/`.
- Kebab-case branches (`feature/<area>`, `fix/<issue>`, `docs/<topic>`), scoped commit messages (`feat(ui): ...`, `fix(auth): ...`).
- API responses camelCase in new target endpoints; legacy Smart Bell endpoints use snake_case/camelCase mix — do not break them during migration.

## 7. Current Implementation Status (Verified — Do Not Overstate)

**Working today (branch `feature/timetable-builder`, from `feature/review` commit `e186702`; backend slice commit `8f1aece`; centralized scheduling work uncommitted):**
- React 19 + Vite 8 + TypeScript + Tailwind v4 frontend with `src/design/{tokens.css,themes.ts,motion.ts}` and `src/ui/` folder ownership; light/dark theme toggle (including collapsed-sidebar label fix); Gemini-style fixed collapsible sidebar + mobile drawer + user chip/sign out; `DemoPage` (no data, data-entry redirects to `/login`); `LoginPage` with real flat Google mark, Gmail-only OAuth button, email/password login + create-account toggle; legacy `TimetableBoard` with HTML5 DnD preview/drop tooltip, metrics, filters, break popover, auto-calc toast; `HelpDrawer` AI diff card; `EditPeriodModal`, `States`, `SettingsPage`, `StatusPage`; `xlsx` Excel import, `driver.js` tour, `gsap` motion, `sweetalert2` confirmations.
- **Centralized Scheduling Workspace on `/builder` (authenticated primary route):** `src/ui/builder/SchedulingWorkspace.tsx` mounts instead of legacy `TimetableBuilder.tsx`; `WorkspaceGrid`, `ActivityPanel`, `PropertiesPanel`, `BottomInfo`, `ResourceModals`, `BuilderModal`, reused `DaysModal`/`PeriodModal`/`PeriodsManagerModal`/`BreakModal`/`ReorderPeriodsModal`; `src/lib/scheduling.ts`, `src/lib/api.ts`, `@hello-pangea/dnd@^18.0.1`, `.sched-*` CSS in `src/App.css`. Top toolbar, activities panel, main grid (days columns, periods rows, breaks, drag-drop), properties panel, bottom Progress/Validation/Availability tabs; class/teacher/room perspectives; stable-ID days/periods/breaks; lightweight in-builder Subject/Teacher/Class/Room/Curriculum/Activity CRUD and subject deletion; undo/redo, optimistic-concurrency save, draft/publish, disabled Future/automatic placeholder.
- **Centralized scheduling engine & API:** `server/src/services/schedulingEngine.js` (`normalizeWorkspace`, `validateCandidate`, `evaluateSlots`, `rankTeachers`, `rankRooms`, `validateWorkspace`, `calculateProgress`, `availabilityMatrix`, `resourceView`, `prepareWorkspace`, `ACTIVITY_COLORS`), `server/src/models/Timetable.js` extended with `curricula`, `classes`, `rooms`, `activities`, `occurrences` (legacy `entries` kept), `server/src/models/Scheduling.js` (`Subject`, `Teacher`, `TeacherSubjectQualification`, `ClassSubjectRequirement`), `server/src/routes/scheduling.js`, `server/src/services/store.js`. Routes include `GET/PUT /api/timetables/workspace`, `POST /api/timetables/workspace/{calculate,validate,evaluate,publish,draft,matches}`, `GET /api/timetables/workspace/{matches,availability,progress,view}`, and subject/teacher/qualification/requirement endpoints. `snapshotWorkspace` merges unsaved local `body.workspace` into validation/evaluation/matches so drag preview and placement see unsaved resources/activities.
- Express backend with local MongoDB (`dbMode: mongo` verified via `npm run smoke`) + memory fallback; strict `requireAuth` (401 without session, no dev bypass); `scrypt` email/password register/login with `20 req/min` limiter; Gmail OAuth start/callback with HttpOnly `sb_session` cookie and safe redirect allowlist (redirects to `/login?error=oauth_not_configured` when creds blank); legacy `default_periods` + `day_overrides` schedule API, `/api/today`, `/api/status`; AES-256-GCM BYOK MCP with scoped tools, `20 req/min` tenant rate limit, audit logs, mock fallback; legacy standalone Builder API (`server/src/routes/timetables.js`, `server/src/services/timetableEngine.js`) kept intact.
- Verification: `npm run lint && npm run build && (cd server && npm run smoke) && (cd server && npm run test:scheduling)` passes; `server/src/scheduling.test.js` covers 17 checks in memory and Mongo; browser E2E `check.mjs` (create resources/activity, place, save, publish), `check2.mjs` (activity DnD validation, occupied rejection, availability), `check3.mjs` (break crossing and quantity exceeded) pass with `errors []`. Build emits a >500 kB chunk warning.

**Documented but NOT implemented (target system):** Full separate Classes/Subjects/Teachers/Rooms modules, normalized `TimetableAssignment` and substitution engine, reports, Excel/CSV/Lantiv import/export, full 5-role RBAC, immutable `TimetableVersion` snapshots/audit logs, legacy `TimetableBoard` migration.

## 8. Completed Milestones

1. Documentation specs ingested; docs folder reorganized (`SYSTEM_OVERRIDE.md`, `docs/design-system/`).
2. Backend schedule API + OAuth callbacks + encrypted BYOK MCP with rate limit/audit.
3. Flat green/white/black design system + responsive dashboard + accessible overlays.
4. Gemini-style collapsible sidebar (pin/hover), fixed on scroll + mobile drawer.
5. Light/dark themes, KPI strip, toolbar, DnD preview, break popover, AI quick actions.
6. Complete documentation blueprint (this file set) for the assignment-based target system.
7. Strict auth gate + Gmail-only login + email/password registration (`e186702`).
8. Standalone Timetable Builder backend engine/API/persistence (`8f1aece`) and frontend Builder on `/builder`.
9. Centralized occurrence-based scheduling workspace: `schedulingEngine.js`, `scheduling.js` routes, `Scheduling.js` models, `SchedulingWorkspace.tsx`, snapshot-aware validation/evaluation/matches, DnD placement, resource modals, browser E2E checks.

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
- In-memory fallback `store.js` shares one `mem` object across tenants (`tenantId: "default-tenant"`), so sequential tests with published workspaces can leak across users in memory mode; MongoDB mode is tenant-scoped.
- Period/break/day config modals call `POST /api/timetables/workspace/calculate` after changes; `Automatic (Future)` placeholder is intentionally disabled.

## 10. Pending Milestones (Recommended Order)

1. **Current slice complete:** centralized occurrence-based Timetable Builder on `/builder` (activities, resources, global validation, DnD, draft/publish). Do **not** start separate entity modules, substitutions, AI, Excel import, or OAuth changes inside this slice.
2. Full separate `Class`/`Subject`/`Teacher`/`Room` management modules, immutable `TimetableVersion` snapshots, audit logs, and persistent sessions.
3. Substitution engine with orange treatment and audit logs.
4. Immutable `TimetableVersion` snapshots + reports; migrate legacy `TimetableBoard` to `@hello-pangea/dnd` and exact screenshot replication (11 nav items, 5 KPIs, Mon–Sat grid, bottom summary).
5. Full 5-role RBAC/auth hardening, then future AI/MCP expansion and import/export.

## 11. How to Continue Safely

- Branch from `staging`, never touch `master` (`SYSTEM_OVERRIDE.md` §Git workflow).
- Implement one slice at a time; run `npm run lint`, `npm run build`, and `cd server && npm run smoke` before committing immediately with a scoped message.
- Keep `docs/` in sync with every architectural change; update this file's status section when a documented feature becomes real.
- Never delete working legacy code without authorization; extend or wrap it during migration.
