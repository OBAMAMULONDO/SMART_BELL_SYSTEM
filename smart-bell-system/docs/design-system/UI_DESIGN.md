# UI Design System — Smart School Bell System

> Consolidated spec. Where this file conflicts with `docs/SYSTEM_OVERRIDE.md`, the override wins (emerald `#059669`/`#10B981`, mint `#ECFDF5`, dark navy `#0B132B`/`#131C35`, folder ownership in `src/design/` and `src/ui/`).

## 1. Visual Identity & Color Palette
The interface uses a **flat, high-contrast design** centered around **Green**, **White**, and **Black**.
* **Strict Rule:** **No linear gradients or radial gradients** anywhere in the UI. Depth is created solely with flat surface shifts and crisp `1px` borders.

| Role | Color Name | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Brand** | Deep School Green | `#15803D` | Primary buttons, active navigation, active bell toggles, table header accents |
| **Primary Hover** | Forest Green | `#166534` | Hover/focus state for primary actions |
| **Primary Soft Tint** | Pale Green | `#DCFCE7` | Subtle highlight for active/default cells (always paired with Black text) |
| **Background (Page)** | Off-White | `#F8FAFC` | Main app canvas |
| **Surface (Cards/Modals)** | Pure White | `#FFFFFF` | Tables, modals, dropdowns, sidebars |
| **Border / Divider** | Neutral Gray | `#CBD5E1` | Table gridlines, input borders, card outlines |
| **Text (Primary)** | Pure Black | `#000000` | Headings, body copy, table cell values, primary labels |
| **Text (Secondary)** | Charcoal | `#334155` | Timestamps, helper captions, muted period labels |

### Semantic Feedback Colors (High Contrast, Soft Surfaces)
| State | Surface Background | Border | Text / Icon Color | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Error** | Soft Red (`#FEF2F2`) | `#F87171` | `#991B1B` (Dark Red) | Invalid time ranges (e.g., end time before start time), failed Excel import, form validation errors |
| **Warning** | Soft Yellow (`#FEFCE8`, low opacity feel) | `#EAB308` | `#000000` / `#854D0E` | Overriding a single day vs. all days, muting a period, unsaved schedule changes |
| **Success** | Soft Green (`#DCFCE7`) | `#22C55E` | `#000000` / `#166534` | Timetable imported, schedule saved, bell ring synced to hardware |

---

## 2. Iconography
* **Library:** Real React Icons only (`lucide-react` or `react-icons`).
* **Strict Rule:** **Zero emojis** anywhere in the UI, tooltips, buttons, alerts, or empty states.

| Action / Concept | Recommended Icon (`lucide-react`) |
| :--- | :--- |
| Bell Active (On) | `Bell` |
| Bell Muted (Off) | `BellOff` |
| Import / Update Timetable | `FileSpreadsheet` / `Upload` |
| Edit Period / Time | `Pencil` |
| Delete / Clear Override | `Trash2` |
| More Options (Dropdown) | `MoreVertical` |
| Warning / Conflict | `AlertTriangle` |
| Error / Validation Issue | `AlertCircle` |
| Success / Synced | `CheckCircle2` |
| Loading Spinner | `Loader2` (`animate-spin`) |
| Schedule / Days | `CalendarDays` |
| Time / Chamber | `Clock` |

---

## 3. Responsive Layout & Priority Actions
Every screen, modal, and data table works seamlessly across **Mobile**, **Tablet**, and **Desktop**.

### Table Responsiveness (Monday–Sunday × 10 Periods)
* **Desktop (`>= 1024px`):** Displays the full Mon–Sun weekly matrix with Periods/Chambers 1–10 as rows. High-priority actions (**Edit time**, **Bell On/Off toggle**) remain visible inline or on hover.
* **Tablet / Small Desktop (`768px – 1023px`):** Wraps the table in a horizontal scroll container with a **sticky left Period/Chamber column** (`position: sticky; left: 0`) so users never lose context while scrolling across days.
* **Mobile (`< 768px`):** Switches to a **Day-Tab Card View** (`Mon | Tue | Wed | Thu | Fri | Sat | Sun` pills across the top, stacked Period cards below) so there is zero cramped horizontal pinching.

### Action Priority & "More Options" Dropdown
To keep smaller screens clean without hiding functionality:
1. **Always Visible (Primary Actions):**
   * **Bell On/Off Toggle** (`Bell` / `BellOff`)
   * **Edit Period** (`Pencil`)
   * **More Options Button** (`MoreVertical`)
2. **Inside the Compact Dropdown (`MoreVertical`):**
   * *Apply this time to all days (Mon–Sun)*
   * *Reset to Monday default*
   * *Mute/Unmute start or end ring separately*
   * *View override details*
   * *Delete override / clear period*

---

## 4. Required System Screens & States

### A. Core Functional Views
1. **Main Dashboard & Weekly Timetable:** Overview of today's next bell, active/muted period count, quick **Import Excel (`.xlsx`)** button, and the responsive Mon–Sun 10-period schedule.
2. **Excel Import Review Screen:** Previews parsed Lantiv Excel rows before saving, highlighting any day where a period's time differs from Monday's default.
3. **Edit Period & Scope Modal (Warning Pop-up):** Triggered when saving a change or toggling a bell. Displays a soft-yellow warning banner asking:
   * **Apply to [Selected Day] only**
   * **Apply to All Days (Mon–Sun)**
4. **Inline Editing Validation (Error State):** Displays a soft-red bordered input and clear dark-red inline message immediately if a user enters invalid times (e.g., overlapping periods or empty start/end time).

### B. Dedicated Utility & Feedback Screens
5. **Loading Screen:** Centered flat white surface with a green `Loader2` spinner and clear black status text (e.g., *"Parsing Lantiv Excel timetable..."* or *"Syncing today's schedule..."*).
6. **Blank / Empty State Screen:** Shown when no timetable has been imported yet or a filtered day has zero active periods. Features a muted `FileSpreadsheet` or `CalendarOff` icon, a short black explanation, and a prominent green **Import Excel Timetable** / **Add Period** CTA button.
7. **Error State Screen:** Shown when a backend fetch, save, or Excel parse fails. Uses the soft-red surface container, `AlertCircle` icon, human-readable error details in black/dark-red, and a **Retry** button.
8. **Custom 404 Not Found Page:** Clean flat white page with a large black `404`, `AlertTriangle` or `BellOff` icon, brief explanation (*"This schedule page doesn't exist"*), and a solid green **Back to Dashboard** button.
9. **Confirmation / Warning Pop-up Modals:** Used before destructive or wide-reaching actions (deleting an override, resetting all days to default, clearing the entire timetable). Uses soft-yellow warning accents for reversible overrides and soft-red accents for permanent deletes.