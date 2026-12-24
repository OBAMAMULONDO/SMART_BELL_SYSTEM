Here is the complete **`PROJECT.md`** combining everything from the conversation—architecture, Lantiv Excel import flow, the Monday-default + override data model, bell mute/on-off logic, the minimal backend API, hardware integration, and the flat green/white/black UI design system—ready to drop into your repository.

```markdown
# Smart School Bell System

A lean, full-stack automated school bell scheduling system designed to integrate with **Lantiv Timetabler** Excel exports (`.xlsx` / `.xls`), manage a **Monday–Sunday, 10-period (chamber) schedule**, support per-period overrides and mute toggles, and drive a physical school bell via an **ESP32 + DS3231 RTC + Relay**.

---

## 1. Core Concept & Features

- **Weekly Grid (Mon–Sun × 10 Periods):** One clean dashboard displaying Monday through Sunday across the top and Periods/Chambers 1–10 down the side.
- **Monday as Default Template:** Monday's 10 periods act as the default template for the entire week. Tuesday–Sunday inherit those times automatically unless explicitly overridden.
- **Smart Override Scope ("This Day Only" vs. "All Days"):** Editing any period's start/end time or toggling its bell status prompts the admin to choose:
  - **Apply to [Selected Day] only** (creates/updates a day override)
  - **Apply to All Days (Mon–Sun)** (updates the default template)
- **Per-Period Bell On/Off Toggle:** Mute or unmute any period globally or for a single day (with optional separate `ring_start` and `ring_end` control).
- **Lantiv Excel Import (No API Required):** Since Lantiv does not expose a public REST API, admins upload the exported `.xlsx` / `.xls` timetable directly in the browser. Image exports are intentionally ignored to avoid OCR errors on times.
- **Offline-Resilient Hardware:** The ESP32 pulls today's active alarm times once a day (and on schedule updates) and caches them locally using a **DS3231 RTC** so the bell still rings on time if Wi-Fi drops.

---

## 2. Tech Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React (Vite) + Tailwind CSS + `lucide-react` | Lean single-page admin dashboard (no SSR/Next.js overhead) |
| **Excel Parsing** | `xlsx` (SheetJS) | Client-side parsing of Lantiv `.xlsx` / `.xls` exports |
| **Backend API** | Node.js (Express) | Serves schedule CRUD and lightweight ESP32 endpoint |
| **Database** | MongoDB / Supabase (PostgreSQL) / JSON | Stores `default_periods` and `day_overrides` |
| **Hardware** | ESP32 + DS3231 RTC + Relay Module | Wi-Fi sync, accurate offline timekeeping, physical bell trigger |

---

## 3. Data Model (Template + Overrides)

Instead of duplicating 70 separate rows (7 days × 10 periods), the system stores only **10 defaults** plus **exceptions**.

### A. Default Periods (`default_periods`)
Initialized from Monday's timetable.
```json
{
  "period_number": 6,
  "label": "Chamber 6",
  "start_time": "11:40",
  "end_time": "12:20",
  "ring_start": true,
  "ring_end": true,
  "enabled": true
}

```

### B. Day-Specific Overrides (`day_overrides`)

`day_of_week`: `1` (Monday) through `7` (Sunday). Only created when a day differs from the default.

```json
{
  "day_of_week": 3,
  "period_number": 6,
  "custom_start": "11:50",
  "custom_end": "12:30",
  "is_muted": false
}

```

### C. Schedule Resolution Logic

```javascript
function getDaySchedule(dayOfWeek, defaults, overrides) {
  return defaults.map(period => {
    const override = overrides.find(
      o => o.day_of_week === dayOfWeek && o.period_number === period.period_number
    );
    return override
      ? {
          ...period,
          start_time: override.custom_start ?? period.start_time,
          end_time: override.custom_end ?? period.end_time,
          enabled: !override.is_muted
        }
      : period;
  });
}

```

---

## 4. Lantiv Excel Import Pipeline

1. Admin exports the school timetable from **Lantiv** as `.xlsx` or `.xls`.
2. Admin drops the file into the **Import Timetable** section of the dashboard.
3. SheetJS (`xlsx`) parses the rows and columns client-side to extract unique period start/end times for Periods 1–10.
4. **Monday's 10 periods** populate `default_periods`.
5. The importer loops through **Tuesday–Sunday**:
* Identical times inherit the default template.
* Different times are automatically saved to `day_overrides` and highlighted in the UI for admin review (*Keep for this day only* vs. *Apply to all days*).


6. Clean schedule JSON is saved to the backend and ready for the ESP32.

---

## 5. Minimal Backend API

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/schedule` | Returns all `default_periods` and `day_overrides` for the dashboard |
| `PUT` | `/api/schedule/default/:period` | Updates a default period (when user selects **All Days**) |
| `PUT` | `/api/schedule/override` | Upserts a day-specific override or mute state (**This Day Only**) |
| `DELETE` | `/api/schedule/override/:day/:period` | Resets a specific day/period back to Monday's default |
| `POST` | `/api/schedule/import` | Bulk-saves parsed Lantiv Excel schedule |
| `GET` | `/api/today` | **Hardware endpoint:** returns a flat, sorted array of active ring times for today (muted periods filtered out), e.g.: `["07:30", "08:10", "08:50"]` |

---

## 6. Hardware Architecture

* **Microcontroller:** ESP32 (Wi-Fi enabled)
* **Timekeeping:** DS3231 RTC module (prevents drift and keeps ringing offline)
* **Switching:** Relay module wired to the school bell/gong/siren
* **Sync Behavior:** On boot, once daily, or upon manual refresh, the ESP32 calls `GET /api/today`, caches the active alarm timestamps locally, and triggers the relay when the DS3231 matches a scheduled time.

---

## 7. UI Design System Summary

* **Palette:** Flat **Green (`#15803D`)**, **White (`#FFFFFF`)**, and **Black (`#000000`)** text. **No linear or radial gradients.**
* **Semantic States:**
* **Error:** Soft red background (`#FEF2F2`), `#F87171` border, dark red text (`#991B1B`).
* **Warning:** Soft yellow background (`#FEFCE8`), `#EAB308` border, black/dark-amber text.
* **Success:** Soft green background (`#DCFCE7`), `#22C55E` border, black/dark-green text.


* **Icons:** Real React icons only (`lucide-react`). **Zero emojis** in the UI.
* **Responsive Table:**
* *Desktop (`>= 1024px`):* Full Mon–Sun × 10 Periods matrix.
* *Tablet (`768px – 1023px`):* Horizontal scroll with sticky Period/Chamber column.
* *Mobile (`< 768px`):* Day-tab switcher (`Mon`–`Sun`) with stacked period cards.


* **Action Priority:** Always show **Bell On/Off**, **Edit**, and a **More Options (`MoreVertical`)** dropdown for secondary actions (*Apply to all days*, *Reset to default*, *Delete override*, *Mute start/end separately*).
* **Required Screens:** Main Dashboard, Excel Import Review, Edit Scope Warning Modal, Inline Error Validation, Loading Screen, Blank/Empty State, Error State with Retry, Custom 404 Page, and Confirmation Modals.

---

## 8. Implementation Roadmap

1. **Phase 1 — Frontend Dashboard (React + Vite + Tailwind)**
* Build responsive Mon–Sun × 10-period grid, mobile day tabs, and flat green/white/black design system.
* Implement Bell On/Off toggle and *"This Day Only vs. All Days"* confirmation modal.
* Add client-side SheetJS (`.xlsx`) importer and review screen.
* Build Loading, Empty, Error, Warning Modal, and 404 states.


2. **Phase 2 — Backend API**
* Set up Node.js/Express endpoints backed by MongoDB, Supabase, or local JSON.
* Implement `GET /api/today` returning filtered active ring times.


3. **Phase 3 — Hardware Integration**
* Wire ESP32 + DS3231 RTC + Relay.
* Flash firmware to poll `GET /api/today`, cache alarms, and trigger the bell relay.



```

```