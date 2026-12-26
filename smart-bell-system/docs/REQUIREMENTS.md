# REQUIREMENTS.md — Timetable & Substitution Management System

**Status:** Authoritative Product Requirements Document (blueprint).  
**Scope:** Defines the target application in full. Existing Smart Bell implementation slices are recorded separately in `KEEPMIND.md`; nothing in this document should be read as already implemented.  
**Cross-references:** `SYSTEM_OVERRIDE.md` (non-negotiable rules), `design-system/UI_DESIGN.md` (visual source of truth), `design-system/tokens.md` (exact values), `design-system/screens-and-states.md` (screen behavior), `ARCHITECTURE.md` (implementation structure), `AUTHENTICATION.md`, `MCP_SERVICE.md`, `PERFORMANCE.md`.

---

## 1. Application Identity

- **Name:** Timetable & Substitution Management System.
- **Repository:** `SMART_BELL_SYSTEM` (`smart-bell-system/` frontend + `smart-bell-system/server/` backend). The repository name is historical; the target product is the assignment-based timetable system specified here.
- **Primary purpose:** Allow schools and educational institutions to **create, organize, publish, and manage weekly academic timetables directly inside the application**, while handling teacher assignments, room allocation, substitutions, periods, breaks, and scheduling conflicts.
- **Foundation rule:** Timetables are authored natively in the application. Excel / CSV / Lantiv import and export are **future additional integrations** (Section 16) and must never be the foundation of timetable creation.
- **Core data principle:** The timetable is **assignment-based, not teacher-based**. A `TimetableAssignment` connects one `class`, `subject`, `teacher`, `room`, `day/date`, and `period` (see `ARCHITECTURE.md` §4). This makes substitutions, reporting, availability checks, and future AI scheduling implementable without duplicating entity data.

### 1.1 Application Users

| Role | Primary goal |
| --- | --- |
| Super Administrator | Platform-wide governance, tenant and role administration, audit oversight. |
| School Administrator | Full school configuration, approvals, publishing, teacher/room/subject/class records. |
| Timetable Manager | Day-to-day timetable authoring, drag-and-drop assignments, conflict resolution, substitutions. |
| Teacher | Read own schedule, availability, substitutions affecting them. |
| Viewer | Read-only published timetables and reports (parents, inspectors, staff without edit rights). |

---

## 2. User Roles & Permission Matrix

Permissions are enforced server-side on every endpoint (`AUTHENTICATION.md` §6) and mirrored by UI gating. `✓` = allowed, `—` = denied, `R` = read only, `A` = approve only.

| Capability | Super Admin | School Admin | Timetable Manager | Teacher | Viewer |
| --- | :---: | :---: | :---: | :---: | :---: |
| View published timetable | ✓ | ✓ | ✓ | ✓ | ✓ |
| View draft timetable | ✓ | ✓ | ✓ | R (own classes only) | — |
| Create/edit classes, subjects, rooms | ✓ | ✓ | ✓ | — | — |
| Register/edit teacher profiles | ✓ | ✓ | R (self) | R (self) | — |
| Set teacher availability | ✓ | ✓ | ✓ | ✓ (self) | — |
| Configure periods & breaks | ✓ | ✓ | ✓ | — | — |
| Create/edit timetable assignments | ✓ | ✓ | ✓ | — | — |
| Move assignments via drag-and-drop | ✓ | ✓ | ✓ | — | — |
| Create/edit substitutions | ✓ | ✓ | ✓ | — | — |
| Approve substitutions / publishing | A | ✓ | — | — | — |
| Publish / unpublish timetable | ✓ | ✓ | — | — | — |
| View conflict reports & audit logs | ✓ | ✓ | R | — | — |
| Manage users and roles | ✓ | ✓ (school scope) | — | — | — |
| Configure AI/MCP BYOK keys | ✓ | ✓ | — | — | — |
| Future import/export | ✓ | ✓ | ✓ | — | — |

**Rules:**
- A user's role is bound to a `tenantId` (school). Super Administrator may span tenants but must explicitly select a tenant context for write operations.
- Teachers can read only their own assignments, availability, and substitutions unless additionally granted `timetable_manager` scope.
- No role may bypass conflict validation or publish invalid timetables (`SYSTEM_OVERRIDE.md` rules 4–7).

---

## 3. Complete Application Modules

### 3.1 Sidebar Navigation (exact labels)
`Timetable`, `Dashboard`, `Subjects`, `Classes`, `Teachers`, `Rooms`, `Periods & Breaks`, `Timetable Builder`, `Substitutions`, `Reports`, `Settings`.

**Quick Actions:** `Create Timetable`, `Add Substitution`, `Manage Teachers`, `Manage Rooms`, `Import Data`. See §15 for behavior.

### 3.2 Module Index

| # | Module | Responsibility |
| --- | --- | --- |
| 1 | Timetable | Primary visual weekly grid with drag-and-drop teacher/subject/room assignment, color coding, conflicts, substitutions, view switch (`Table` / `Timetable`). |
| 2 | Dashboard | Aggregate metrics and operational overview across the active timetable. |
| 3 | Subjects | Subject catalog: names, codes, colors, qualified teachers, weekly requirements, practical/lab flag, active flag. |
| 4 | Classes | Class catalog: grade/section, student count, class teacher, timetable requirements. |
| 5 | Teachers | Teacher directory: subject qualifications, availability, workload, double-booking detection. |
| 6 | Rooms | Room catalog: type, capacity, equipment, availability, simultaneous-booking prevention. |
| 7 | Periods & Breaks | Flexible period templates and break definitions per day; no hardcoded period count or uniform durations. |
| 8 | Timetable Builder | Guided authoring flow: class + term + weekdays + periods + drag-drop assignment + draft/publish with versioning. |
| 9 | Substitutions | Absence-driven replacement workflow with subject-compatible suggestions and audit history. |
| 10 | Reports | Teacher workloads, room utilization, class schedules, substitutions, conflict reports. |
| 11 | Settings | School profile, academic years/terms, roles/users, theme, notification preferences, AI/MCP BYOK settings. |

---

## 4. Timetable Management (Native Authoring)

### 4.1 Functional Requirements
1. **Create a timetable from scratch:** Choose name, academic class, academic term, active weekdays, and a period template. No Excel file is required.
2. **Select an academic class:** Single class per timetable view (e.g., `Class 10-A`), filterable via the header class selector.
3. **Select an academic term:** Bound to an academic year; determines valid dates and version namespace.
4. **Select weekdays:** Monday–Saturday by default (configurable; Sunday optional). Days not selected are hidden from the grid.
5. **Create periods:** From `Periods & Breaks` template or inline via `+ Add Period`; each period has custom number, label, start, end, and optional break afterwards.
6. **Assign subjects, teachers, rooms:** Through drag-and-drop or assignment modal (§5, §14).
7. **Edit / remove assignments:** Edit by clicking a cell; remove with confirmation and audit entry.
8. **Save drafts:** Explicit `Save Draft` persists `status: draft` without publishing.
9. **Publish timetables:** Validates zero conflicts, then sets `status: published`, `publishedAt`, `publishedBy`, and creates an immutable `TimetableVersion` snapshot.
10. **View published timetables:** Published view is read-only for roles without edit rights; managers see a "published, editing creates a new draft version" banner.
11. **Manage versions:** Each publish increments `version`; previous versions remain viewable and restorable by School Administrator/Super Admin.

### 4.2 Business Rules
- A timetable is uniquely identified by `(tenantId, classId, termId, version)`; only one `published` version per `(tenantId, classId, termId)` at a time.
- Editing a published timetable creates a new `draft` version rather than mutating the published snapshot.
- Empty cells are valid in a draft; publishing requires all configured periods to be either assigned, marked `Free`, or separated by a break.
- Deleting a teacher/subject/room that is referenced by an assignment is blocked until assignments are reassigned or explicitly archived.

### 4.3 Acceptance Criteria
- Given an empty class/term, an admin can create a timetable, add periods, assign teacher+subject+room to cells, save a draft, and reload without losing data.
- Publishing a timetable with a teacher conflict returns HTTP `409` with the detailed conflict list and does not create a publication.
- Publishing a conflict-free timetable sets `Status: Published` KPI and the bottom `Timetable Status` block with the actual publication timestamp.

---

## 5. Teacher-to-Period Assignment (Critical Feature)

The administrator picks a teacher from the teacher panel and drags them onto a period, e.g. Monday, Period 1.

**Example teacher panel:**
- `R. Sharma — Mathematics`
- `A. Singh — Science`
- `P. Mehta — Chemistry`
- `V. Joshi — History`

### 5.1 Validation Pipeline (server-authoritative, mirrored in UI for instant feedback)
1. Identify the selected `teacherId`.
2. Identify destination `classId`, `dayOfWeek` / `date`, and `periodId`.
3. Check whether the teacher teaches the selected subject (`Teacher.subjectIds` contains `assignment.subjectId` OR `Subject.teacherIds` contains `teacherId`).
4. Check teacher availability (`TeacherAvailability` windows and unavailable days/periods).
5. Check the teacher has no other assignment at the same `(date, periodId)` in any class.
6. Check room availability and that the room supports the lesson type (lab subjects require `type: laboratory`, etc.) and capacity >= class student count when enforced.
7. Check the class has no conflicting assignment in that period.
8. Validate period boundaries (start < end, no overlap with breaks).
9. If invalid: display a `TriangleAlert` conflict message with reasons and highlight invalid drop zone in red; do not persist.
10. If valid: show assignment preview and allow confirmation (drag confirmation toast or modal for sensitive edits), then persist `TimetableAssignment` and write an audit entry.

Both **drag-and-drop** and **clicking a cell → Teacher Assignment Modal** must perform the exact same pipeline through the same validation service (no duplicate engines).

### 5.2 Acceptance Criteria
- Dropping `R. Sharma (Mathematics)` into a Mathematics period on Monday Period 1 succeeds when he is free and qualified.
- Dropping `R. Sharma` into a Chemistry period fails with `Teacher not qualified for Chemistry`.
- Dropping a teacher already assigned to another class at the same time fails with `Teacher double-booking` naming both classes.
- Clicking a cell opens an editor listing qualified, available teachers with workload badges.

---

## 6. Subject Management

- Create/edit subjects; fields: `name`, `code` (unique per tenant), `category` (`lecture` | `lab` | `activity`), `color` (token-backed), `teacherIds`, `weeklyPeriodRequirement`, `isPractical`, `isActive`.
- Set weekly subject requirements and display progress in Timetable Builder (`3 / 5 periods assigned`).
- Configure practical/laboratory subjects: `isPractical: true` requires a room of type `laboratory`.
- Enable/disable subjects without deleting historical assignments.
- Color must be paired with a text/indicator badge so categories are distinguishable without relying on color alone.

**Acceptance criteria:** Creating a lab subject and assigning a classroom triggers a `Room type mismatch` conflict; teacher qualification list updates immediately when `teacherIds` changes.

---

## 7. Class Management

- Create/edit classes; fields: `name` (e.g., `Class 10-A`), `gradeLevel`, `section`, `studentCount`, `classTeacherId`, `requiredPeriodsPerWeek`, `activeDays`.
- Configure timetable requirements (minimum periods, preferred subjects).
- View class-specific schedule in the Timetable module using the header class selector.
- Deletion blocked when published timetables or assignments reference the class.

---

## 8. Teacher Management

- Register/edit teachers: `name`, `email`, `employeeCode`, `subjectIds`, `maxWeeklyPeriods`, `availability`, `unavailableSlots`, `isActive`.
- Define availability windows (e.g., Mon–Fri 08:00–15:30) and specific unavailable days/periods.
- View teacher schedule (all assignments across classes, including substitutions).
- Detect double-booking and over-workload (`assignedPeriods > maxWeeklyPeriods`) with `TriangleAlert` indicators.
- Teacher panel in the Timetable view shows teacher name, primary subject, current workload, and availability status (`CalendarClock`) and acts as a drag source.

---

## 9. Room Management

- Create rooms: `name`, `roomNumber`, `type` (`classroom` | `laboratory` | `library` | `ground` | `other`), `capacity`, `equipment[]`, `availability`, `isActive`.
- Prevent simultaneous room bookings through the shared validation service.
- View room utilization in Reports (occupied periods / available periods, percentage).

---

## 10. Periods & Breaks

- Periods are **data, not constants**: custom numbering, labels, start/end times (`HH:MM`), variable durations, and per-day variations via `PeriodTemplate` + `DayPeriodOverride`.
- Breaks: `morning`, `lunch`, `afternoon`, `custom pause`; fields `label`, `startTime`, `endTime`, `durationMinutes`, `isEditable`. Breaks span the full grid width and are **never** ordinary subject assignments.
- Default example layout (illustrative only, dynamically configurable):
  - Period 1, Period 2, Period 3, **Break 10:15–10:30**, Period 4, Period 5, **Lunch Break 12:00–12:40**, Period 6, Period 7; additional periods appended dynamically.
- Break editor allows changing duration (1–60+ minutes) with an optional `Auto-adjust following periods` toggle.

---

## 11. Substitution Management

Orange visual treatment (`#FCEBDD` / substitution legend) across grid cells, KPI card, and bottom summary.

### 11.1 Workflow
1. Select absent teacher.
2. Select affected date.
3. System lists that teacher's scheduled periods for the date and affected classes/subjects/rooms.
4. Recommend replacement teachers ordered by: subject qualification → availability at that period → lowest current workload → no double-booking.
5. Validate subject compatibility, availability, workload constraints, and room compatibility.
6. Assign substitute (creates `Substitution` referencing the original `TimetableAssignment`; original assignment is preserved with `substitutedByTeacherId` metadata or a linked replacement record — never overwritten).
7. Display substitution in the timetable with orange styling and original/substitute names.
8. Save substitution and record an audit entry (`actor`, `timestamp`, `originalTeacherId`, `substituteTeacherId`, `assignmentId`, `reason`).

### 11.2 Rules & Acceptance Criteria
- Replacement must not be double-booked; server rejects with `409`.
- Unqualified replacements are excluded from recommendations and rejected if submitted manually.
- Substitutions today and this week metrics are computed from real records; `Next Substitution` shows subject, replacement teacher, date, and period.
- Cancelling a substitution restores the original assignment display and writes an audit entry.

---

## 12. Publishing & Versioning

- **Preview changes:** Diff view of pending edits against the currently published version.
- **Validate conflicts:** Publishing runs full validation (`validateTimetable`) and blocks on any error.
- **Publish:** Creates `TimetableVersion` snapshot + `Publication` record with `publishedAt`, `publishedBy`, `status: published`.
- **Unpublish:** School Administrator / Super Admin only, with confirmation and audit entry; sets `status: unpublished`.
- **History:** Previous versions remain read-only and restorable; restoring creates a new draft version.

---

## 13. Dashboard & Reports

### 13.1 Dashboard Metrics (all calculated from live data; never hardcoded)
| Metric | Source |
| --- | --- |
| Total periods | Count of active `Period` records for the selected class/term |
| Total teachers | Count of active teachers assigned to at least one assignment |
| Total rooms | Count of active rooms in use by assignments |
| Substitutions today | `Substitution` records with `date == today` |
| Published status | `Publication.status` + `publishedAt` |
| Total substitutions this week | `Substitution` records in current week |
| Next substitution | Earliest future substitution with subject, teacher, date, period |
| Timetable status | `draft` / `published` / `unpublished` + version |

### 13.2 Reports
- Teacher workloads (periods/week vs `maxWeeklyPeriods`, substitutions covered).
- Room utilization (occupied vs available, by type).
- Class schedules (per class, term, version).
- Substitution log (filter by date, teacher, class, reason).
- Timetable conflicts (current validation report, exportable later).

---

## 14. Drag-and-Drop Experience (Summary)

Full specification in `ARCHITECTURE.md` §8 and `design-system/screens-and-states.md` §22.

- Drag sources: teacher panel, subject panel, room panel, existing assignment (move).
- Drop targets: timetable cells, break-free period slots, compatible days/classes (when authorized).
- Visual feedback: `GripVertical` handle, floating preview, valid green dashed highlight, invalid red highlight with conflict message, confirmation on sensitive drop.
- Library decision: `@hello-pangea/dnd@^18.0.1` (documented in `ARCHITECTURE.md` §8). Installed and active in the standalone Timetable Builder (`src/ui/builder/`) for entries, breaks, and period ordering; the legacy Smart Bell board still uses native HTML5 DnD, and full teacher/subject/room assignment DnD remains future work.

---

## 15. Quick Actions

| Action | Behavior |
| --- | --- |
| Create Timetable | Opens Create Timetable modal (`screens-and-states.md` §12): class, term, weekdays, template. |
| Add Substitution | Opens Substitution editor pre-filled with absent-teacher selection. |
| Manage Teachers | Navigates to Teachers module with search/add enabled. |
| Manage Rooms | Navigates to Rooms module with search/add enabled. |
| Import Data | **Future integration placeholder** (`SYSTEM_OVERRIDE.md` rule 3: never ship decorative buttons). Render as disabled with a "Available in Phase 2" tooltip until implemented, or hide behind a feature flag. |

---

## 16. Future Import/Export (Not Foundation)

Planned after the core assignment-based timetable is working:
- Excel (`.xlsx`/`.xls`) and CSV import/export, including Lantiv timetable exports.
- Import maps external columns into normalized `Class`, `Subject`, `Teacher`, `Room`, `Period`, and `TimetableAssignment` records through the same validation service; never bypasses conflict checks.
- Existing `xlsx` dependency and `/api/schedule/import` endpoint belong to the legacy Smart Bell slice and are documented in `KEEPMIND.md` as historical, not as the target import pipeline.

---

## 17. Cross-Document Traceability

| Requirement area | Detailed specification |
| --- | --- |
| Visual layout | `design-system/UI_DESIGN.md` |
| Exact colors, spacing, dimensions | `design-system/tokens.md` |
| Screen & modal behavior | `design-system/screens-and-states.md` |
| Data model & API | `ARCHITECTURE.md` |
| Roles & authorization | `AUTHENTICATION.md` |
| AI proposal workflow | `MCP_SERVICE.md` |
| Scale & responsiveness | `PERFORMANCE.md` |
| Training & status memory | `KEEPMIND.md` |
| Non-negotiable constraints | `SYSTEM_OVERRIDE.md` |

---

## 18. Global Acceptance Criteria

1. An administrator can complete the first milestone entirely in-app: create class → subjects → teachers → rooms → periods/breaks → drag teachers/subjects/rooms into cells → immediate conflict detection → save draft → publish.
2. All KPI numbers and summary blocks derive from persisted entities.
3. No teacher or room double-booking is possible through any UI or API path.
4. Published timetables are valid and versioned.
5. UI matches `design-system/UI_DESIGN.md` in both light and dark themes with zero gradients and `lucide-react` icons only.

---

## 19. Implemented Centralized Scheduling Slice (Verified — `/builder`)

This records the live implementation slice; the blueprint above remains the target system. See `ARCHITECTURE.md` §13 and `KEEPMIND.md` §7 for exact files and verification commands.

- **Central model:** one authoritative `Timetable.occurrences` store; `Activity` combines `classId + subjectId + teacherId + roomId + length + quantity`; required periods = `length × quantity`; class/teacher/room views derive from the same occurrences.
- **In-builder resource support:** lightweight Subject/Teacher/Class/Room/Curriculum/Activity modals, stable day IDs, teacher availability and many-to-many subject qualifications, subject archival/deletion guard; full separate entity modules remain future work.
- **Global conflict validation:** server-authoritative `server/src/services/schedulingEngine.js` checks ALL saved and unsaved class timetables for breaks/boundaries, teacher/class/room double-booking, qualification, availability, active status, curriculum mismatch, and quantity limits; soft constraints support explicit authorized overrides with `reason`/`actor`.
- **UI:** `SchedulingWorkspace` toolbar + activities panel + main grid + properties panel + Progress/Validation/Availability bottom area, `@hello-pangea/dnd` activity/occurrence drag-drop, perspective switch, undo/redo, optimistic-concurrency save, draft/publish; disabled `Automatic (Future)` placeholder.
- **API:** `GET/PUT /api/timetables/workspace`, `POST /api/timetables/workspace/{calculate,validate,evaluate,publish,draft,matches}`, `GET /api/timetables/workspace/{matches,availability,progress,view}`, plus subject/teacher/qualification/requirement endpoints; snapshot-aware validation/evaluation/matches include unsaved local workspace state.
