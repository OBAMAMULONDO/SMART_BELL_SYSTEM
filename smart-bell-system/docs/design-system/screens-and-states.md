# screens-and-states.md — Screens, Overlays & Interactive States

**Status:** Behavioral specification for the target Timetable & Substitution Management System.  
**Cross-references:** `REQUIREMENTS.md` (functional rules), `UI_DESIGN.md` (layout & visuals), `tokens.md` (values), `ARCHITECTURE.md` (API & data), `AUTHENTICATION.md` (permissions), `MCP_SERVICE.md` (AI diff flow).

Each screen/overlay documents: purpose, layout, components, actions, inputs, validation, empty/loading/error/success states, and permissions. Permission shorthand: `SA` Super Admin, `SchoolA` School Admin, `TM` Timetable Manager, `T` Teacher, `V` Viewer.

---

## 1. Timetable Page (default route `/timetable`)

- **Purpose:** Primary visual weekly grid with drag-and-drop assignment and conflict feedback.
- **Layout:** Fixed sidebar + compact header + 5 KPI cards + toolbar + weekly grid + 3 bottom summary blocks (`UI_DESIGN.md` §§1–11).
- **Components:** class/term selectors, date navigation, Publish button, KPI strip, `View: Table | Timetable` segmented control, legends, teacher panel, weekly grid, bottom summary.
- **Actions:** select class/term/date, switch view, drag teacher/subject/room onto cell, click cell to assign, move assignment, edit break, publish.
- **Inputs:** `classId`, `termId`, `activeDate`, `viewMode`.
- **Validation:** all assignment drops run `validateAssignment` (`ARCHITECTURE.md` §7); publish runs `validateTimetable`.
- **Empty:** `"No timetable for this class and term"` + `Create Timetable` CTA (SA/SchoolA/TM).
- **Loading:** skeleton KPI cards + grid placeholders, `LoadingState` spinner.
- **Error:** `ErrorState` with `TriangleAlert` + Retry; API conflicts shown as inline `banner-error`.
- **Success:** flat `CheckCircle2` toast (`2400ms`), KPI values refresh from server.
- **Permissions:** View all; edit SA/SchoolA/TM; publish SA/SchoolA.

## 2. Dashboard (`/dashboard`)

- **Purpose:** Cross-class operational overview.
- **Layout:** 8 metric tiles (Section 13.1 of `REQUIREMENTS.md`), recent substitutions list, publication status per class, quick links.
- **Actions:** drill into class timetable, view substitutions, view conflict report.
- **States:** loading skeletons; empty when no classes exist; error + Retry; metrics always live.
- **Permissions:** SA/SchoolA/TM full; T sees own workload; V read-only published data.

## 3. Subjects Management (`/subjects`)

- **Purpose:** CRUD for subjects and teacher qualifications.
- **Layout:** searchable table + `+ Add Subject` button + detail drawer.
- **Inputs:** `name`, `code`, `category` (`lecture|lab|activity`), `color`, `teacherIds`, `weeklyPeriodRequirement`, `isPractical`, `isActive`.
- **Validation:** unique `code` per tenant; `isPractical: true` requires qualified lab rooms; colors must map to `tokens.md` tokens.
- **Empty/loading/error/success:** standard states; disable delete if assignments reference subject.
- **Permissions:** SA/SchoolA/TM create/edit; T/V read.

## 4. Classes Management (`/classes`)

- **Inputs:** `name`, `gradeLevel`, `section`, `studentCount`, `classTeacherId`, `requiredPeriodsPerWeek`, `activeDays`.
- **Validation:** unique name per term; `studentCount >= 0`; class teacher must be active.
- **Empty:** `"No classes yet"` + `Create Class`.
- **Permissions:** SA/SchoolA/TM create/edit; T/V read.

## 5. Teachers Management (`/teachers`)

- **Inputs:** `name`, `email`, `employeeCode`, `subjectIds`, `maxWeeklyPeriods`, `availability`, `unavailableSlots`, `isActive`.
- **Validation:** unique email/employeeCode per tenant; `maxWeeklyPeriods > 0`; availability windows `start < end`.
- **Views:** table + individual schedule panel showing assignments across classes, availability (`CalendarClock`), double-booking warnings (`TriangleAlert`), workload bar.
- **Permissions:** SA/SchoolA full; TM read + availability edit; T self read/availability; V none.

## 6. Rooms Management (`/rooms`)

- **Inputs:** `name`, `roomNumber`, `type` (`classroom|laboratory|library|ground|other`), `capacity`, `equipment[]`, `availability`, `isActive`.
- **Validation:** unique room number; capacity positive; room type checked against lesson type during assignment.
- **Views:** table + room utilization bar.
- **Permissions:** SA/SchoolA/TM create/edit; T/V read.

## 7. Periods & Breaks Management (`/periods`)

- **Purpose:** Configure variable period count, durations, and breaks per day (no hardcoded 7 or 10 periods).
- **Inputs:** period `label`, `number`, `startTime`, `endTime`; break `label`, `type`, `startTime`, `endTime`, `autoAdjustFollowing`.
- **Validation:** `HH:MM`, `start < end`, no overlap with breaks or other periods; day-specific overrides allowed.
- **States:** empty template prompts `Add Period`; conflict error on overlap; success refreshes grid.
- **Permissions:** SA/SchoolA/TM.

## 8. Timetable Builder (`/builder`)

- **Purpose:** Guided native authoring workflow (the first milestone).
- **Steps:** 1) Create class → 2) Subjects → 3) Teachers → 4) Rooms → 5) Periods & Breaks → 6) Drag teacher/subject/room into cells with immediate conflict detection → 7) Save Draft → 8) Publish.
- **Layout:** left entity panels (teachers, subjects, rooms) + central grid + right validation summary.
- **States:** progress checklist, live conflict counter, autosave draft indicator, publish blocked until valid.
- **Permissions:** SA/SchoolA/TM authoring; SA/SchoolA publish.

## 9. Substitutions (`/substitutions`)

- **Purpose:** Absence-driven replacement workflow (`REQUIREMENTS.md` §11).
- **Layout:** date + absent-teacher selector, affected-period list, ranked recommended replacements, history table with orange `#FCEBDD` badges.
- **Actions:** select absent teacher/date, pick replacement, save substitution, cancel substitution, view audit history.
- **Validation:** subject qualification, teacher availability, no double-booking, workload limit; server returns `409` with conflict detail.
- **Empty:** `"No substitutions recorded"`; Loading/Error/Success standard.
- **Permissions:** SA/SchoolA/TM create; SA/SchoolA approve; T/V read scoped.

## 10. Reports (`/reports`)

- **Purpose:** Teacher workloads, room utilization, class schedules, substitution log, conflict report.
- **Layout:** report-type tabs, filter bar (term/class/date range), tables + flat bar indicators (no gradient charts).
- **Actions:** filter, drill-through to entity, future CSV export.
- **Empty/loading/error:** standard; never show hardcoded sample numbers.
- **Permissions:** SA/SchoolA/TM; T own workload only; V published reports only.

## 11. Settings (`/settings`)

- **Purpose:** School profile, academic years/terms, users & roles, theme preference, notifications, BYOK AI/MCP configuration (`MCP_SERVICE.md`).
- **Inputs:** school name/timezone (`Africa/Kigali` default), term dates, role assignments, provider + encrypted API key (write-only), notification lead time.
- **Validation:** API key min length 8, never echoed back; key shown only as masked hint.
- **Permissions:** SA/SchoolA; TM limited preferences; T/V self preferences only.

---

## 12. Create Timetable Modal

- **Trigger:** `Create Timetable` Quick Action or empty-state CTA.
- **Fields:** name, `classId`, `termId`, `activeDays[]`, `periodTemplateId`, optional copy-from-version.
- **Validation:** class+term+version uniqueness; at least one active day and period.
- **States:** submitting spinner, inline field errors, success navigates to `/builder`, error toast.
- **Permissions:** SA/SchoolA/TM.

## 13. Edit Timetable Modal

- **Trigger:** `Ellipsis` menu → Edit timetable metadata.
- **Fields:** name, active days, term dates (metadata only; assignments edited in cells).
- **Validation:** cannot change term of a published version; creates new draft version if published.
- **Permissions:** SA/SchoolA/TM.

## 14. Teacher Assignment Modal

- **Trigger:** click an empty or assigned cell → `Teacher Assignment` / `UserPlus`.
- **Fields:** teacher picker (filtered by qualified + available first, with option to show all), subject, room, assignment type, time range.
- **Validation:** runs `validateAssignment` pipeline (`REQUIREMENTS.md` §5); shows `TriangleAlert` with each violated rule and disables Save until resolved.
- **States:** loading qualified teachers; empty `"No available qualified teachers"`; conflict errors; success updates cell.
- **Permissions:** SA/SchoolA/TM.

## 15. Room Assignment Modal

- **Trigger:** cell `MapPin` action or drag room.
- **Fields:** room picker filtered by `type`, capacity, and availability at that period.
- **Validation:** no simultaneous room booking; lab subjects require `laboratory`; capacity check.
- **Permissions:** SA/SchoolA/TM.

## 16. Subject Assignment Modal

- **Trigger:** cell `BookMarked` action or drag subject.
- **Fields:** subject picker, assignment type (lecture/lab/activity), weekly requirement progress.
- **Validation:** subject active; teacher picker narrowed to qualified teachers; lab needs lab room.
- **Permissions:** SA/SchoolA/TM.

## 17. Period Editor

- **Trigger:** period header action or `Periods & Breaks`.
- **Fields:** label, number, `startTime`, `endTime`, day applicability.
- **Validation:** `HH:MM`, `start < end`, no overlap with breaks/periods.
- **Permissions:** SA/SchoolA/TM.

## 18. Break Editor

- **Trigger:** break row `Edit` / `Pencil`.
- **Fields:** break label/type, `startTime`, `endTime`, duration `1` to `60+` min, `Auto-adjust following periods` checkbox.
- **Validation:** duration integer >= 1; `60+` suffix allowed; resulting times must remain within the day and not overlap periods.
- **Permissions:** SA/SchoolA/TM; break row is never an ordinary assignment.

## 19. Substitution Editor

- **Trigger:** `Add Substitution` Quick Action or Substitutions page.
- **Fields:** absent teacher, date, affected assignment (pre-filled), replacement teacher (ranked suggestions), reason.
- **Validation:** qualification, availability, no double-booking, workload constraint.
- **Success:** orange cell treatment + audit entry + KPI refresh.
- **Permissions:** SA/SchoolA/TM.

## 20. Publish Confirmation

- **Trigger:** `Publish Timetable` (`Send`).
- **Content:** class, term, version, list of validation results (`CheckCircle2` pass / `TriangleAlert` errors), publication timestamp preview.
- **Validation:** publish disabled while any error exists; server re-validates and returns `409` on conflict.
- **Success:** `Status: Published` KPI, bottom summary date/time, immutable version snapshot.
- **Permissions:** SA/SchoolA.

## 21. Conflict Warning

- **Trigger:** invalid drag/drop or failed validation.
- **Content:** `TriangleAlert` icon, semantic red `#FEF2F2` surface, list of violated rules with entity names (e.g., `"R. Sharma is already assigned to Class 10-B in Period 1"`), plus suggested alternatives when available.
- **Behavior:** action blocked; no persistence; logged when originating from API.
- **Permissions:** all editors.

## 22. Drag-and-Drop Preview

- **Trigger:** drag start from teacher/subject/room panel or existing assignment.
- **Visuals:** `GripVertical` handle, floating card following cursor (entity name + target day/period), valid drop dashed `#059669` / invalid dashed `#DC2626` with tooltip `"Drop here to move <entity> · Checking teacher, room and subject rules..."`.
- **Keyboard:** `@hello-pangea/dnd` keyboard drag support; `Escape` cancels (`ARCHITECTURE.md` §8).
- **Permissions:** SA/SchoolA/TM.

## 23. Empty Timetable State

- Shown when `(classId, termId)` has no assignments; message `"No timetable for this class and term"`; `Create Timetable` CTA for SA/SchoolA/TM; read-only message for T/V. Never shows mock/example assignments as if real.

## 24. Loading State

- `LoadingState` with `lucide-react` spinner and concise label (`"Loading timetable..."`) plus KPI/grid skeletons; respects `prefers-reduced-motion`.

## 25. Error State

- `ErrorState` with `TriangleAlert` / `AlertCircle`, human-readable message, and `Retry` button; semantic red surface; network and `4xx/5xx` errors distinguished.

## 26. Success State

- Flat `CheckCircle2` toast (top-right, `2400–4000ms`), optional detail line, never decorative-only; triggered only after confirmed server response.

---

## 27. Cross-Cutting Interaction Rules

- Focus traps on all modals/drawers (`src/hooks/useFocusTrap.ts`), `Escape` closes non-destructive overlays, previous focus restored.
- `SweetAlert2` wrappers for destructive confirmations and scope choices; no unconfirmed destructive action.
- `Driver.js` guided tour replays from sidebar and persists completion in `localStorage`.
- All overlays use `lucide-react` icons and flat surfaces with zero gradients.
