# ARCHITECTURE.md — System Architecture & Data Model

**Status:** Authoritative implementation blueprint for the Timetable & Substitution Management System.  
**Cross-references:** `REQUIREMENTS.md`, `design-system/UI_DESIGN.md`, `design-system/tokens.md`, `design-system/screens-and-states.md`, `AUTHENTICATION.md`, `MCP_SERVICE.md`, `PERFORMANCE.md`, `KEEPMIND.md`, `SYSTEM_OVERRIDE.md`.

---

## 1. Technology Stack (Established & Target)

| Layer | Technology | Status |
| --- | --- | --- |
| Frontend | React 19 + Vite 8 + TypeScript | Implemented (Smart Bell slice) |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) + flat CSS tokens (`src/design/tokens.css`) | Implemented |
| Icons | `lucide-react@^1.96.0` | Implemented |
| Motion / tours / alerts | `gsap`, `@gsap/react`, `driver.js`, `sweetalert2` | Implemented |
| Future Excel parsing | `xlsx` (SheetJS) | Installed; legacy slice only |
| Backend | Node.js + Express 4 | Implemented (Smart Bell slice) |
| Database | Mongoose 8 + local MongoDB (`mongodb://127.0.0.1:27017/smart_bell_system`) | Implemented |
| JSON-safe fallback | In-memory store (`server/src/services/store.js`) when `MONGODB_URI` empty | Implemented |
| Target DnD | `@hello-pangea/dnd@^18.0.1` | Installed; active in Timetable Builder (`src/ui/builder/`, see §8) |
| Auth | Gmail OAuth + `scrypt` email/password + HttpOnly `sb_session` cookie; full RBAC planned | Implemented (see `AUTHENTICATION.md`) |

**Repository layout (current):**
```text
smart-bell-system/
├── src/
│   ├── App.tsx, main.tsx, index.css, App.css
│   ├── design/            # tokens.css, themes.ts, motion.ts
│   ├── hooks/             # useFocusTrap.ts, useRwandaClock.ts
│   ├── lib/               # api.ts, schedule.ts
│   └── ui/
│       ├── layout/        # Sidebar.tsx, AppShell.tsx, ThemeToggle.tsx, LoginPage.tsx,
│       │                  # SettingsPage.tsx, StatusPage.tsx
│       ├── timetable/     # TimetableBoard.tsx, ScheduleGrid.tsx, BreakPopover.tsx
│       ├── overlays/      # HelpDrawer.tsx, EditPeriodModal.tsx
│       └── states/        # States.tsx
├── server/src/
│   ├── config/            # env.js, db.js
│   ├── models/            # Schedule.js, User.js, AiIntegration.js, AiAudit.js
│   ├── routes/            # schedule.js, auth.js, mcp.js, status.js
│   ├── services/          # store.js, scheduleService.js
│   ├── middleware/        # auth.js, rateLimit.js
│   └── utils/             # crypto.js, time.js
└── docs/                  # this documentation set
```

---

## 2. Architectural Principles

1. **Assignment-based timetable:** `TimetableAssignment` is the central fact connecting `classId`, `subjectId`, `teacherId`, `roomId`, `periodId`, and `date`/`dayOfWeek`. Never store teacher/subject/room names redundantly inside assignments — store object IDs and hydrate on read.
2. **One validation engine:** `validateAssignment` and `validateTimetable` are server-authoritative pure functions used by drag-drop preview (via `POST /api/assignments/validate`), assignment create/update, substitution, and publishing. No duplicate scheduling engines (`SYSTEM_OVERRIDE.md` rule 12).
3. **Tenant isolation:** Every document carries `tenantId`; every query filters by `req.user.tenantId`.
4. **Immutable publications:** Publishing snapshots assignments into `TimetableVersion`; editing a published timetable creates a new `draft` version.
5. **JSON-safe fallback:** `store.js` abstracts persistence so the app runs with in-memory data when MongoDB is unavailable; all services target the store interface, not Mongoose directly.
6. **No direct AI writes:** AI produces proposals; only an approved, re-validated administrator action mutates data (`MCP_SERVICE.md`).

---

## 3. High-Level Component Diagram

```mermaid
flowchart TB
  UI["React SPA (Vite)\nsrc/ui/* + src/design/*"] -->|REST /api/*| API["Express API\nserver/src/routes/*"]
  UI -->|DnD preview| VAL["POST /api/assignments/validate"]
  API --> AUTH["Auth & RBAC\nmiddleware/auth.js"]
  API --> ENG["Scheduling & Validation Engine\nservices/validationService.js (planned)"]
  API --> SUB["Substitution Engine\nservices/substitutionService.js (planned)"]
  API --> PUB["Publication & Versioning\nservices/publicationService.js (planned)"]
  API --> MCP["MCP AI Service\nroutes/mcp.js"]
  ENG --> STORE["Store Abstraction\nservices/store.js"]
  SUB --> STORE
  PUB --> STORE
  MCP --> STORE
  STORE --> DB[("Local MongoDB\nMongoose")]
  STORE --> MEM[("In-memory JSON-safe fallback")]
  ENG --> AUDIT["Audit Logger\nmodels/AuditLog.js (planned)"]
```

---

## 4. Normalized Data Model

All collections include `tenantId`, `createdAt`, `updatedAt`. IDs are `ObjectId` strings. Indexes are listed per model.

### 4.1 User (`users`)
```json
{
  "_id": "u_01", "tenantId": "school_01", "name": "Jane Admin",
  "email": "jane@school.edu", "passwordHash": "argon2id:...",
  "oauthProviders": [{ "provider": "google", "providerId": "..." }],
  "role": "school_admin", "isActive": true, "lastLoginAt": "2026-05-20T09:00:00Z"
}
```
Indexes: `{ tenantId: 1, email: 1 }` unique, `{ tenantId: 1, role: 1 }`.

### 4.2 School / Tenant (`schools`)
`name`, `timezone` (`Africa/Kigali`), `academicYearIds`, `settings`, `isActive`. Index: `{ slug: 1 }` unique.

### 4.3 Academic Year (`academic_years`) & Term (`academic_terms`)
Year: `tenantId`, `name` (`2024–2025`), `startDate`, `endDate`, `isActive`.  
Term: `tenantId`, `yearId`, `name` (`Term 1`), `startDate`, `endDate`, `weekdays[]`, `isActive`.  
Indexes: `{ tenantId: 1, yearId: 1, startDate: 1 }`.

### 4.4 Class (`classes`)
```json
{
  "_id": "cls_10a", "tenantId": "school_01", "name": "Class 10-A",
  "gradeLevel": 10, "section": "A", "studentCount": 38,
  "classTeacherId": "t_01", "requiredPeriodsPerWeek": 40,
  "activeDays": [1,2,3,4,5,6], "isActive": true
}
```
Index: `{ tenantId: 1, name: 1 }` unique.

### 4.5 Subject (`subjects`)
`name`, `code`, `category` (`lecture|lab|activity`), `colorToken`, `teacherIds[]`, `weeklyPeriodRequirement`, `isPractical`, `isActive`.  
Indexes: `{ tenantId: 1, code: 1 }` unique, `{ tenantId: 1, teacherIds: 1 }`.

### 4.6 Teacher (`teachers`)
`name`, `email`, `employeeCode`, `subjectIds[]`, `maxWeeklyPeriods`, `isActive`.  
Indexes: `{ tenantId: 1, employeeCode: 1 }` unique, `{ tenantId: 1, subjectIds: 1 }`.

### 4.7 Teacher Availability (`teacher_availability`)
`teacherId`, `dayOfWeek` (1=Mon..7=Sun), `startTime`, `endTime` (recurring window) OR `date` + `periodId` (specific unavailable slot), `isAvailable`.  
Index: `{ tenantId: 1, teacherId: 1, dayOfWeek: 1, date: 1 }`.

### 4.8 Room (`rooms`)
`name`, `roomNumber`, `type` (`classroom|laboratory|library|ground|other`), `capacity`, `equipment[]`, `availability[]`, `isActive`.  
Index: `{ tenantId: 1, roomNumber: 1 }` unique, `{ tenantId: 1, type: 1 }`.

### 4.9 Period Template (`period_templates`) & Period (`periods`)
Template: `tenantId`, `name`, `termId?`, `periods[]` (ordered `{ number, label, startTime, endTime }`), `breaks[]`.  
Period instance: `tenantId`, `timetableId`, `dayOfWeek?` / `date?`, `number`, `label`, `startTime`, `endTime`, `type` (`period|break`), `breakType?` (`morning|lunch|afternoon|custom`).  
Index: `{ tenantId: 1, timetableId: 1, dayOfWeek: 1, startTime: 1 }`.

### 4.10 Timetable (`timetables`)
```json
{
  "_id": "tt_01", "tenantId": "school_01", "classId": "cls_10a",
  "termId": "term_1", "name": "Class 10-A · Term 1",
  "status": "published", "currentVersion": 3,
  "periodTemplateId": "pt_01", "activeDays": [1,2,3,4,5,6],
  "publishedVersionId": "ver_03", "publishedAt": "2024-05-20T07:15:00Z",
  "publishedBy": "u_01"
}
```
Indexes: `{ tenantId: 1, classId: 1, termId: 1, status: 1 }`, `{ tenantId: 1, classId: 1, termId: 1, currentVersion: 1 }` unique.

### 4.11 Timetable Assignment (`timetable_assignments`)
```json
{
  "_id": "asg_01", "tenantId": "school_01", "timetableId": "tt_01",
  "version": 3, "classId": "cls_10a", "periodId": "p_mon_1",
  "dayOfWeek": 1, "date": "2024-05-20", "startTime": "08:00", "endTime": "08:45",
  "subjectId": "sub_math", "teacherId": "t_sharma", "roomId": "room_201",
  "assignmentType": "lecture", "status": "active",
  "substitutedByTeacherId": null, "notes": ""
}
```
Indexes (all prefixed with `tenantId: 1`):
- `{ timetableId: 1, version: 1, dayOfWeek: 1, periodId: 1 }` — grid lookup
- `{ date: 1, periodId: 1, teacherId: 1 }` — teacher double-booking check
- `{ date: 1, periodId: 1, roomId: 1 }` — room double-booking check
- `{ teacherId: 1, dayOfWeek: 1 }` — teacher schedule/workload
- `{ subjectId: 1, teacherId: 1 }` — qualification reporting

### 4.12 Substitution (`substitutions`)
`tenantId`, `assignmentId`, `date`, `periodId`, `originalTeacherId`, `substituteTeacherId`, `reason`, `status` (`active|cancelled`), `createdBy`, `createdAt`, `cancelledAt`.  
Index: `{ tenantId: 1, date: 1, status: 1 }`, `{ tenantId: 1, originalTeacherId: 1, date: 1 }`.

### 4.13 Publication & Timetable Version (`timetable_versions`, `publications`)
Version: `tenantId`, `timetableId`, `version`, `snapshot[]` (full assignment snapshot for immutable history), `createdBy`, `createdAt`, `validationSummary`.  
Publication: `tenantId`, `timetableId`, `versionId`, `status` (`published|unpublished`), `publishedAt`, `publishedBy`, `unpublishedAt`, `unpublishedBy`.  
Index: `{ tenantId: 1, timetableId: 1, version: 1 }` unique.

### 4.14 Audit Log (`audit_logs`)
`tenantId`, `actorId`, `action`, `entityType`, `entityId`, `before`, `after`, `payloadHash`, `status`, `detail`, `createdAt`.  
Index: `{ tenantId: 1, createdAt: -1 }`, `{ tenantId: 1, actorId: 1, createdAt: -1 }`.

### 4.15 AI Integration & Usage (`ai_integrations`, `ai_usage_buckets`, `ai_action_audit_logs`)
Already partially implemented in `server/src/models/AiIntegration.js` and `AiAudit.js`; see `MCP_SERVICE.md`.

---

## 5. Backend Architecture

- **Entry:** `server/src/index.js` (Express app, `cors`, cookie parsing, router mounting, `connectDb()`).
- **Routes planned:** `/api/auth`, `/api/classes`, `/api/subjects`, `/api/teachers`, `/api/rooms`, `/api/periods`, `/api/timetables`, `/api/assignments`, `/api/substitutions`, `/api/reports`, `/api/audit`, `/api/ai/*`.
- **Legacy routes (working today):** `/api/schedule*`, `/api/today`, `/api/status`, `/api/auth/*`, `/api/ai/*` (`server/src/routes/`).
- **Middleware:** `requireAuth`, `requireRole(...roles)` (extends current `requireAdmin`), `tenantScope`, `tenantRateLimit`, `validateBody`, `errorHandler`.
- **Error format:** `{ "error": "string", "code": "CONFLICT|VALIDATION|FORBIDDEN|NOT_FOUND", "details": [...] }` with appropriate HTTP status (`400`, `401`, `403`, `404`, `409`, `429`, `500`).
- **Store abstraction:** `server/src/services/store.js` exposes async CRUD for all collections and switches transparently between Mongoose and in-memory storage (`dbMode: 'mongo' | 'memory'`).

---

## 6. API Communication

Frontend uses `src/lib/api.ts` (`fetch` with `credentials: 'include'`, JSON headers, typed error throwing). Vite dev server proxies `/api` → `http://localhost:4000` (`vite.config.ts`). Target API additions:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/timetables?classId=&termId=` | List timetables with status |
| `POST` | `/api/timetables` | Create class/term timetable draft |
| `GET` | `/api/timetables/:id/grid?date=` | Hydrated grid (assignments + breaks + KPIs) |
| `POST` | `/api/assignments/validate` | Dry-run `validateAssignment` for drag preview |
| `POST` | `/api/assignments` | Create assignment (validated) |
| `PUT` | `/api/assignments/:id` | Move/edit assignment (validated) |
| `DELETE` | `/api/assignments/:id` | Remove assignment + audit |
| `POST` | `/api/timetables/:id/validate` | Full conflict report |
| `POST` | `/api/timetables/:id/publish` | Publish valid version |
| `POST` | `/api/timetables/:id/unpublish` | Unpublish (SA/SchoolA) |
| `GET/POST` | `/api/substitutions` | List / create substitution |
| `POST` | `/api/substitutions/:id/cancel` | Cancel substitution |
| `GET` | `/api/reports/workloads`, `/rooms`, `/substitutions`, `/conflicts` | Reports |
| `GET` | `/api/dashboard/metrics` | Live KPI values |

---

## 7. Scheduling & Validation Engine (Single Source of Truth)

`validateAssignment(db, candidate)` returns `{ valid: boolean, conflicts: [{ code, message, entityIds }] }` checking, in order:
1. `PERIOD_BOUNDARIES`: `startTime < endTime`, inside day, not overlapping breaks.
2. `SUBJECT_QUALIFICATION`: teacher in `subject.teacherIds` (or subject in `teacher.subjectIds`).
3. `TEACHER_AVAILABILITY`: active availability window, not in unavailable slots.
4. `TEACHER_DOUBLE_BOOKING`: no other active assignment for same `(date, periodId, teacherId)`.
5. `CLASS_DOUBLE_BOOKING`: no other assignment for same `(timetableId, version, dayOfWeek, periodId)`.
6. `ROOM_AVAILABILITY`: no other assignment for same `(date, periodId, roomId)`.
7. `ROOM_TYPE`: lab subjects require `room.type === 'laboratory'`; capacity >= class student count when enforced.
8. `WORKLOAD`: `teacherWeeklyPeriods + 1 <= teacher.maxWeeklyPeriods` (warning or hard block per school setting).

`validateTimetable` runs `validateAssignment` for every assignment in the target version plus coverage checks; publishing is blocked if any error exists.

---

## 8. Drag-and-Drop Architecture

**Library decision:** `@hello-pangea/dnd@^18.0.1` — maintained fork of `react-beautiful-dnd` supporting React 19 patterns, accessible keyboard dragging, `DragHandleProps` (`GripVertical`), smooth drop animation, and multi-column `Droppable` boards. It is **installed and active** in the centralized Timetable Builder: `src/ui/builder/ActivityPanel.tsx` (`Droppable droppableId="activities" type="OCCURRENCE"`, `Draggable` activity cards), `WorkspaceGrid.tsx` (`Droppable type="OCCURRENCE"` cells `slot:${dayId}:${periodId}`, `Draggable` occurrences `occ:${id}`), and `ReorderPeriodsModal.tsx`. The legacy `TimetableBuilder.tsx`/`TimetableGrid.tsx` slice is intact but no longer mounted; `TimetableBoard.tsx` still uses native HTML5 DnD.

**Flow (centralized `/builder`):**
1. `onDragStart` captures `dragInfo` (`type: 'ACTIVITY' | 'OCCURRENCE'`, `id`) and calls `POST /api/timetables/workspace/evaluate` with `candidate` and `workspace: fields(ws)` to compute slot severity (`ok`, `warning`, `blocked`) and conflict messages.
2. `onDragEnd` calls `placeCandidate` → `validateCandidate` via `POST /api/timetables/workspace/validate` with the unsaved workspace snapshot; blocked placements show a notice and never mutate local state; allowed placements add/replace occurrences locally (`dirty = true`) and trigger debounced full `validateWorkspace`.
3. `Save` calls `PUT /api/timetables/workspace` with expected `version` (optimistic concurrency `409` prompts reload); `Publish` calls `POST /api/timetables/workspace/publish` only when no blocking conflicts exist.
4. Server always re-runs `validateWorkspace` on save/publish against persisted state; MongoDB atomic version check is the final guard.

---

## 9. Substitution Engine

1. `GET /api/substitutions/suggestions?teacherId=&date=&assignmentId=` queries teacher's affected assignments, then ranks candidates by: subject qualification → availability at `(date, periodId)` → no double-booking → lowest weekly workload.
2. `POST /api/substitutions` re-validates the substitute against §7 with the original assignment excluded from the teacher/room conflict check only where appropriate; creates a linked `Substitution` record, preserving the original assignment.
3. Timetable hydration overlays active substitutions onto cells with orange styling (`#FCEBDD`).
4. Cancellation marks the substitution `cancelled` and writes an audit entry.

---

## 10. Audit Logging & Error Handling

- Every create/update/delete/publish/substitution/AI-apply writes an `AuditLog` entry with actor, before/after snapshots, and `payloadHash`.
- Validation/conflict errors return `409 CONFLICT` with machine-readable `details`; authorization errors `403`; invalid body `400`.
- Client displays `banner-error` or `sweetalert2` modal; never swallows errors silently.

---

## 11. JSON-Safe Fallback & Persistence Modes

`connectDb()` sets `dbMode = 'mongo'` when `MONGODB_URI` is set and MongoDB connects; otherwise `dbMode = 'memory'`. `store.js` implements the same async API for both, so smoke tests and local development work without a database daemon. Production must set `MONGODB_URI` and never rely on memory mode.

---

## 12. Future Excel Integration (Not Foundation)

`xlsx` is installed and legacy `/api/schedule/import` handles Smart Bell Monday-default + day-override imports. The target importer will map Excel/CSV/Lantiv columns into normalized entities (`Class`, `Subject`, `Teacher`, `Room`, `Period`, `TimetableAssignment`) and pass every row through §7 validation before saving; import never bypasses conflict detection. Export will serialize hydrated published versions.

---

## 13. Implemented Centralized Timetable Builder Slice

Live on authenticated route `/builder` (`src/App.tsx` mounts `SchedulingWorkspace`). The legacy flat-entry `TimetableBuilder.tsx`, `server/src/routes/timetables.js`, and `server/src/services/timetableEngine.js` remain intact and compiling but are no longer the active `/builder` flow.

- **Workspace model (`server/src/models/Timetable.js`):** `tenantId`, `name`, `description`, `academicPeriod`, `mode`, `curricula[]`, `days[]`, `periods[]`, `breaks[]`, `classes[]`, `rooms[]`, `activities[]`, `occurrences[]` (legacy `entries[]` preserved), `startTime`, `endTime`, `autoCalculate`, `status` (`draft`, `published`), `version`, `publishedAt`, indexes `{ tenantId: 1, updatedAt: -1 }`. Stable string IDs on every nested entity; `Activity` holds `classId`, `subjectId`, `teacherId`, `roomId`, `length`, `quantity`, `color`, `enabled`; one `Occurrence` is one scheduled `activityId + dayId + startPeriodId` with `length`, `classId`, `subjectId`, `teacherId`, `roomId`, `overrides`.
- **Resource models (`server/src/models/Scheduling.js`):** `Subject` (`_id` `subj-`), `Teacher` (`tchr-`, `availability`), `TeacherSubjectQualification` (`qual-`), `ClassSubjectRequirement` (`req-`), all with `tenantId`, timestamps and tenant-scoped indexes (including partial-unique `{ tenantId, code }` and unique `{ tenantId, teacherId, subjectId }` / `{ tenantId, classId, subjectId }`).
- **Single engine (`server/src/services/schedulingEngine.js`):** `normalizeWorkspace`, `orderedPeriods`, `spanPeriods`, `occurrenceSlots`, `validateCandidate`, `evaluateSlots`, `rankTeachers`, `rankRooms`, `validateWorkspace`, `calculateProgress`, `availabilityMatrix`, `resourceView`, `prepareWorkspace`, `ACTIVITY_COLORS`; re-exports `DAY_NAMES`, `MODES`, `uid`, `toMinutes`, `fromMinutes`. Global validation covers all saved and unsaved class timetables for breaks/boundaries, teacher/class/room double-booking, qualification, availability, active status, curriculum mismatch, and quantity limits. `snapshotWorkspace(current, body)` merges local unsaved workspace state for `/validate`, `/evaluate`, and `/matches`; `matchResponse(workspace, params)` is shared by GET/POST matches.
- **API (`server/src/routes/scheduling.js`, mounted in `server/src/index.js` before `timetableRouter`; all `requireAuth`, tenant-scoped):** `GET/PUT /api/timetables/workspace`; `POST /api/timetables/workspace/{calculate,validate,evaluate,publish,draft,matches}`; `GET /api/timetables/workspace/{matches,availability,progress,view}`; `GET/POST /api/timetables/subjects`, `PUT/DELETE /api/timetables/subjects/:id`, `GET/POST /api/timetables/teachers`, `PUT /api/timetables/teachers/:id`, `PUT /api/timetables/teachers/:id/qualifications`, `PUT /api/timetables/requirements/:classId`. Published workspaces reject direct `PUT` (`409`); editing creates a draft via `/draft`.
- **Persistence (`server/src/services/store.js`):** `ensureWorkspace`, `getWorkspace`, `saveWorkspace` (optimistic version check; atomic `Timetable.findOneAndUpdate` in Mongo), plus `listSubjects`/`getSubject`/`saveSubject`/`deleteSubject`/`subjectUsage`, `listTeachers`/`getTeacher`/`saveTeacher`, `listQualifications`/`setTeacherQualifications`, `listRequirements`/`setClassRequirements`; MongoDB and JSON-safe in-memory fallback.
- **Frontend:** `src/lib/scheduling.ts`, `src/lib/api.ts`, `src/ui/builder/{SchedulingWorkspace,WorkspaceGrid,ActivityPanel,PropertiesPanel,BottomInfo,ResourceModals,BuilderModal,DaysModal,PeriodModal,PeriodsManagerModal,BreakModal,ReorderPeriodsModal}.tsx`, `.sched-*` styles in `src/App.css`. Debounced `/api/timetables/workspace/validate` (220ms) drives conflict stripes and progress; drag preview uses `/evaluate`; matches use POST `/matches`; undo/redo history, optimistic save, draft/publish, and perspective switching (Class/Teacher/Room) operate on the single occurrence store.
- **Tests:** `server/src/scheduling.test.js` (`npm run test:scheduling`) verifies 17 acceptance checks in memory and Mongo; browser E2E checks cover create/place/save/publish, activity DnD validation, availability, break boundaries, and quantity limits.
- **Not part of this slice:** Full separate entity modules, substitutions, reports, immutable `TimetableVersion` snapshots/audit logs, Excel/CSV import, full 5-role RBAC.
