# UI_DESIGN.md — Exact Screenshot Replication

**Status:** Visual source of truth for the target Timetable & Substitution Management System.  
**Authority:** This document implements Part 2 & Part 3 of the documentation blueprint. Where it conflicts with legacy Smart Bell screen descriptions, this document wins for the target UI; `SYSTEM_OVERRIDE.md` governs non-negotiable rules, and `tokens.md` holds exact values.  
**Note on reference image:** No image file is checked into the repository; the attached screenshot supplied with the documentation brief is the authoritative visual reference. Its measured structure and labels are transcribed below. Do not invent a "generic dashboard inspired by the image": reproduce this hierarchy, proportions, spacing, colors, and interactions exactly.

---

## 1. Application Shell

```mermaid
flowchart LR
  subgraph Shell["Fixed shell (100svh)"]
    S["White vertical sidebar<br/>240px desktop"]
    M["Main content workspace<br/>flex: 1, scrollable"]
  end
  subgraph M
    H["Compact page header"]
    K["5 KPI summary cards"]
    T["Timetable toolbar"]
    G["Weekly timetable grid"]
    B["Bottom summary: 3 blocks"]
  end
```

| Region | Desktop geometry | Behavior |
| --- | --- | --- |
| Sidebar | `240px` fixed width, `#FFFFFF` surface, `1px solid #E2E8F0` right border, `position: fixed; inset-block: 0; inset-inline-start: 0` | Does **not** scroll with main content. Collapsible to `64px` rail via hamburger trigger (`PanelLeft`/`PanelLeftClose`); hover-expand overlay when unpinned; pin pushes main content. |
| Main workspace | `margin-inline-start: 240px` (or `64px` collapsed), `padding: 24px 28px 40px`, `#F8FAFC` canvas | Independent vertical scroll. |
| Compact header | `min-height: 72px`, `padding-block: 16px`, bottom divider `#E2E8F0` | Title/subtitle left, controls right, wraps gracefully on medium widths. |
| KPI strip | 5 equal columns, `gap: 16px`, card height `~104px` | Stack to 3+2 below `1200px`, 1 column below `640px`. |
| Toolbar | `min-height: 48px`, `gap: 12px`, `margin-block: 20px 16px` | Left view toggle; right category legends. |
| Weekly grid | Full width of workspace, `min-width: 1120px` inside horizontal-scroll wrapper | Sticky Time/Day column; horizontal scroll below `1280px`; day-tab card view below `768px`. |
| Bottom summary | 3 blocks, `gap: 16px`, `margin-block-start: 24px` | Responsive to 1 column on mobile. |

The desktop sidebar stays pinned on scroll (implemented rule from `882a717`); the mobile topbar is `position: sticky; inset-block-start: 0`.

---

## 2. Sidebar

**Brand block (top, `min-height: 72px`):**
- Icon: `CalendarDays` inside a `#ECFDF5` rounded square with `#059669` stroke.
- Two-line wordmark: **Timetable & Substitution** / **Management System** (first line semibold `14px` `#0F172A`, second line `11px` `#64748B` uppercase tracking). Never clip these lines when expanded; when collapsed show only the icon with `title` tooltip.

**Navigation (exact labels, in order, with exact `lucide-react` icons from §12):**

| Section heading | Items |
| --- | --- |
| *(none / primary)* | `Timetable` (`CalendarDays`), `Dashboard` (`House`), `Subjects` (`BookOpen`), `Classes` (`UsersRound`), `Teachers` (`UserRound`), `Rooms` (`DoorOpen`), `Periods & Breaks` (`Clock`), `Timetable Builder` (`CalendarPlus`), `Substitutions` (`CalendarSync`), `Reports` (`ChartNoAxesCombined`), `Settings` (`Settings`) |
| **QUICK ACTIONS** | `Create Timetable` (`CalendarPlus`), `Add Substitution` (`ArrowLeftRight`), `Manage Teachers` (`UsersRound`), `Manage Rooms` (`PanelsTopLeft`), `Import Data` (`Upload`) |

- Active item: soft mint pill `#ECFDF5`, `1px` border `#A7F3D0`, icon and text `#059669`, `font-weight: 600`.
- Hover: `#F8FAFC` background, `#0F172A` text, `150ms` flat color transition.
- Icon size `18px`, stroke width `1.8`, row height `40px`, gap `12px`, radius `8px`.
- Bottom actions (separated by top border): `Ask For Help` (`Sparkles`), `Guided tour` (`Compass`), `Sign in` (`LogIn`), plus persisted light/dark theme toggle (`Moon` / `Sun`).
- Substitutions nav shows an optional orange count badge when substitutions exist today.
- `Import Data` is rendered disabled with tooltip `"Available in Phase 2"` until the future import integration exists (`SYSTEM_OVERRIDE.md` rule 3).

---

## 3. Page Header

| Side | Control | Purpose & behavior |
| --- | --- | --- |
| Left | Title `Timetable` (`24px`, `700`, `#0F172A`) | Identifies the active module. |
| Left | Subtitle `Visual timetable for Class 10-A` (`13px`, `#64748B`) | Reflects the currently selected class dynamically. |
| Right | Class selector (`select`, e.g. `Class 10-A`) | Switches the grid to another class's timetable; calls `GET /api/timetables?classId=...`. |
| Right | Academic term selector (`select`, e.g. `Term 1 · 2024–2025`) | Filters timetable, periods, and substitutions to the selected term. |
| Right | Previous date button (`ChevronLeft`) | Moves the active date back one day; updates substitution/date overlays. |
| Right | Today button (`CalendarCheck`) | Resets active date to today (`Africa/Kigali` school clock when configured). |
| Right | Next date button (`ChevronRight`) | Moves the active date forward one day. |
| Right | Publish Timetable button (`Send`, `#059669` fill, white text) | Runs conflict validation then opens Publish Confirmation modal (`screens-and-states.md` §20). Disabled for Viewer/Teacher. |

All selectors show `focus-visible` outline `2px solid #059669`; controls never overlap or clip at `1024px`.

---

## 4. KPI Cards (exact five)

Five flat white `#FFFFFF` cards, `1px solid #E2E8F0`, radius `12px`, `padding: 16px`, icon in a soft tinted `40×40` rounded square, value `28px / 700`, supporting label `12px / 600`. **Every value is computed from real data** (`REQUIREMENTS.md` §13.1).

| # | Title | Icon | Example value | Supporting label | Identity color |
| --- | --- | --- | --- | --- | --- |
| 1 | Total Periods | `BookOpen` | `42` | Per Week | Green `#059669` / `#ECFDF5` |
| 2 | Total Teachers | `UserRound` | `14` | Assigned | Purple `#7C3AED` / `#F1EAFB` |
| 3 | Total Rooms | `DoorOpen` | `12` | In Use | Blue `#2563EB` / `#EAF3FC` |
| 4 | Substitutions Today | `ArrowLeftRight` | `3` | View Details (clickable → Substitutions filtered to today) | Orange `#EA580C` / `#FCEBDD` |
| 5 | Published Status | `CircleCheck` | `Published` (or `Draft` / `Unpublished`) | `On 20 May 2024` (actual `publishedAt`) | Green `#059669` / `#ECFDF5` |

---

## 5. Timetable Toolbar

**Left — View switch (segmented control):**
- `View: Table` — structured accessible HTML `<table>` of the same assignment data (columns: Day, Period, Time, Subject, Teacher, Room, Type, Substitution), sortable, keyboard navigable.
- `View: Timetable` — default; the weekly grid in §6.

**Right — Legend (each `Circle` indicator `10px` filled with category color + label):**
`Lecture` (`#EAF7EE` / green border), `Lab` (`#EAF3FC` / blue), `Activity` (`#F1EAFB` / purple), `Break` (`#F3F4F6` / gray), `Substitution` (`#FCEBDD` / orange).

Switching views retains selected class, term, date, and active scroll state. Legends explain cell colors; they are not filters unless a filter interaction is explicitly added later.

---

## 6. Weekly Timetable Grid

The application's most important component.

**Columns:** `Time / Day`, `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, `Saturday`. Additional configured days extend the grid dynamically.

**Rows (dynamic; example default layout):**
`Period 1`, `Period 2`, `Period 3`, `Break`, `Period 4`, `Period 5`, `Lunch Break`, `Period 6`, `Period 7`, plus additional periods appended dynamically from `PeriodTemplate`.

**Time/Day column:** `132px` wide, sticky on horizontal scroll, shows `Period N` label and `HH:MM – HH:MM` in `tabular-nums`.

**Cell geometry:** `min-width: 168px`, `min-height: 104px`, `padding: 10px 12px`, `border-radius: 8px`, `1px solid` subtle category border, `8px` gap between cells.

**Cell content (data-driven, never hardcoded):**
1. Subject name (`13px / 700`, dark ink).
2. Teacher name (`12px / 500`).
3. Room name (`12px / 500` with `MapPin` icon).
4. Assignment type badge (`Lecture` / `Lab` / `Activity` / `Substitution`).
5. Time range (`08:00 – 08:45`, `tabular-nums`).
6. Substitution indicator (`ArrowLeftRight` + `Substituted: <name>`) when applicable.
7. `GripVertical` drag handle on hover/focus for authorized roles.

**Example rendering of a real assignment object** (illustrative — values come from database):
```
Mathematics
R. Sharma
Room 201
08:00 – 08:45
[ Lecture ]
```

---

## 7. Timetable Cell Colors & States

| Category | Background | Border / indicator |
| --- | --- | --- |
| Lecture | `#EAF7EE` | `#A7F3D0` / green |
| Lab | `#EAF3FC` | `#BFDBFE` / blue |
| Activity | `#F1EAFB` | `#DDD6FE` / purple |
| Break | `#F3F4F6` | `#E2E8F0` / gray |
| Substitution | `#FCEBDD` | `#FDBA74` / orange |

Category is always paired with a text badge or icon so color is never the sole signal.

| State | Visual treatment |
| --- | --- |
| Hover | Raise `1px` border contrast, show `GripVertical` and `Ellipsis` action menu. |
| Focus | `2px solid #059669` outline, `2px` offset. |
| Selected | `2px solid #059669` ring + soft mint overlay. |
| Dragging | Source `opacity: 0.45`, floating preview card follows cursor with subject + teacher + target day/period. |
| Valid drop | Dashed `#059669` border, `#ECFDF5` fill, tooltip `"Drop here to move <entity> · Checking teacher, room and subject rules..."`. |
| Invalid drop / conflict | Dashed `#DC2626` border, `#FEF2F2` fill, `TriangleAlert` message naming the violated rule (`REQUIREMENTS.md` §5.1). |
| Disabled | `opacity: 0.55`, `pointer-events: none` for read-only roles or locked published periods. |
| Substitution | `#FCEBDD` fill, orange left bar `3px`, `ArrowLeftRight` badge, shows substitute teacher. |

---

## 8. Break Rows

- Full-width row spanning all day columns; gray `#F3F4F6` background, centered title and times.
- Examples: `Break: 10:15–10:30`, `Lunch Break: 12:00–12:40`.
- Fields: `label`, `startTime`, `endTime`, `durationMinutes`; editable by authorized roles via Break Editor (`screens-and-states.md` §18).
- Breaks are **not** subject assignments: cannot accept teacher/subject/room drops, are excluded from teacher workload counts, and are not bookable in rooms.

---

## 9. Teacher Panel & Availability (Power Interactions)

Shown beside or above the grid in the Timetable/Timetable Builder views.

- Each row: `UserRound` avatar badge, teacher name, primary subject, workload badge (`e.g. 18/22 periods`), `CalendarClock` availability status.
- Dragging a teacher onto a cell triggers `REQUIREMENTS.md` §5 validation pipeline and shows real-time conflict or confirmation.
- Clicking a teacher opens a side panel with their weekly schedule (existing assignments highlighted), unavailable windows, and substitutions.
- Teacher availability view must be reachable **before** confirming an assignment.

---

## 10. Smart Substitution Interaction

- In the Substitutions module (and via `Add Substitution` Quick Action), selecting an absent teacher + date displays affected periods and classes.
- Recommended replacements show qualification match, availability badge, current workload, and `CheckCircle2` / `TriangleAlert` status.
- Applying a substitution paints the affected cell with the orange substitution treatment and updates the `Substitutions Today`, `Next Substitution`, and `Total Substitutions (This Week)` blocks from real records.

---

## 11. Bottom Summary Section

Three equal blocks below the grid (`gap: 16px`, `margin-block-start: 24px`, white `#FFFFFF` cards, `1px solid #E2E8F0`, radius `12px`, `padding: 16px`):

| Block | Content |
| --- | --- |
| **Timetable Status** | `Published` / `Draft` / `Unpublished` badge + exact publication date and time (`On 20 May 2024, 09:15 CAT`), version number. |
| **Next Substitution** | Subject, replacement teacher, date, and period of earliest future substitution; explicit empty state `"No upcoming substitutions"`. |
| **Total Substitutions (This Week)** | Live count + `View All Substitutions` action linking to Substitutions module filtered to current week. |

---

## 12. Icon System (`lucide-react` only, verified against installed `lucide-react@^1.96.0`)

All 33 recommended components were verified present in the installed package. Stroke width `1.8–2px`; sizes: sidebar `18px`, toolbar `15–16px`, KPI `25–30px`, action `14–18px`. **Zero emojis.**

| UI element | Lucide component |
| --- | --- |
| Brand | `CalendarDays` |
| Timetable | `CalendarDays` |
| Dashboard | `House` |
| Subjects | `BookOpen` |
| Classes | `UsersRound` |
| Teachers | `UserRound` |
| Rooms | `DoorOpen` |
| Periods & Breaks | `Clock` |
| Timetable Builder | `CalendarPlus` |
| Substitutions | `CalendarSync` |
| Reports | `ChartNoAxesCombined` |
| Settings | `Settings` |
| Create Timetable | `CalendarPlus` |
| Add Substitution | `ArrowLeftRight` |
| Manage Teachers | `UsersRound` |
| Manage Rooms | `PanelsTopLeft` |
| Import Data | `Upload` |
| Total Periods | `BookOpen` |
| Total Teachers | `UserRound` |
| Total Rooms | `DoorOpen` |
| Substitutions Today | `ArrowLeftRight` |
| Published Status | `CircleCheck` |
| Previous | `ChevronLeft` |
| Next | `ChevronRight` |
| Today | `CalendarCheck` |
| Publish | `Send` |
| Lecture / Lab / Activity / Break / Substitution | `Circle` (with category color) |
| Search | `Search` |
| Add | `Plus` |
| Edit | `Pencil` |
| Delete | `Trash2` |
| Close | `X` |
| More actions | `Ellipsis` |
| Conflict | `TriangleAlert` |
| Availability | `CalendarClock` |
| Teacher assignment | `UserPlus` |
| Room assignment | `MapPin` |
| Subject assignment | `BookMarked` |
| Drag handle | `GripVertical` |
| Success | `CheckCircle2` |

Additional shell icons already in use: `PanelLeft`, `PanelLeftClose`, `Sparkles`, `Compass`, `LogIn`, `Moon`, `Sun`.

---

## 13. Responsive Behavior

| Breakpoint | Behavior |
| --- | --- |
| `>= 1280px` | Full shell, 5 KPI cards, full Mon–Sat grid, teacher panel visible. |
| `1024–1279px` | KPI 3+2 wrap, grid horizontal scroll with sticky Time/Day column. |
| `768–1023px` | Sidebar collapses to `64px` rail with hover overlay; toolbar wraps. |
| `< 768px` | Sticky mobile topbar + drawer sidebar, KPI 1 column, day-tab card representation of the grid, floating action button for primary actions. |

---

## 14. Theme Behavior

Light theme is the screenshot baseline (`#F8FAFC` canvas, `#FFFFFF` cards, `#0F172A` ink, emerald `#059669` primary, `#ECFDF5` mint active). Dark theme is the flat counterpart (`#0B132B` / `#0F172A` canvas, `#131C35` cards, `#10B981` accent, `#94A3B8` secondary ink, `#F8FAFC` primary ink) preserving identical layout, grids, and active states. Zero gradients in either theme. Exact values in `tokens.md`.
