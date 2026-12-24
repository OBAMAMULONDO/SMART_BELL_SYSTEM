# REQUIREMENTS.md — Smart School Bell System

## 1. Project Overview
A lean, full-stack automated school bell system that imports **Lantiv** Excel timetables (`.xlsx` / `.xls`), manages a **Monday–Sunday, 10-period (chamber)** schedule with **Monday as the default template**, supports **"This Day Only" vs. "All Days"** overrides and **Bell On/Off** mute toggles, and drives an **ESP32 + DS3231 RTC + Relay** bell controller.

---

## 2. Packages & Dependencies

### Frontend (React + Vite + Tailwind CSS)
- **`react`, `react-dom`** — Core UI framework.
- **`lucide-react`** — Icon library (zero emojis anywhere in the UI).
- **`driver.js`** — Guided interactive product tours and step-gating (users must complete an action before advancing).
- **`gsap` + `@gsap/react`** — Smooth scroll choreography and `useGSAP()` lifecycle-safe animations (desktop/responsive-aware).
- **`sweetalert2`** — Custom high-contrast alert, confirmation, and warning pop-ups.
- **`xlsx` (SheetJS)** — Client-side parsing of Lantiv `.xlsx` / `.xls` exports.

### Mobile / Web Pre-Alarm Notifications
- **Web / PWA:** Browser **Notifications API** + Service Worker push alerts (for installed mobile web apps).
- **Capacitor (if wrapping as a native Android/iOS build):** `@capacitor/local-notifications` for scheduled pre-bell warnings (e.g., 5 minutes or user-configured lead time before a period rings).

### Backend (Node.js + Express)
- **`express`** — REST API including `GET /api/today` for the ESP32.
- **Database client** — MongoDB (`mongoose`) or PostgreSQL/Supabase client.

---

## 3. Guided Onboarding & Tour (`driver.js`)
- **Action-Gated Steps:** New users cannot skip past critical steps until they perform the required action (for example: uploading/selecting a sample Lantiv Excel file, opening a period editor, or toggling a bell mute state).
- **Full Design-System Coverage:** The tour highlights the weekly grid, the **More Options** (`MoreVertical`) dropdown, the **"This Day Only vs. All Days"** warning modal, the **Device Status** page, and the system master power switch.
- **Replayable:** Persists completion in `localStorage` and can be re-triggered from the header or Help menu.

---

## 4. Motion & Scroll Behavior (`gsap`)
- Use `gsap` with `@gsap/react` (`useGSAP`) and clean revert/cleanup on unmount.
- Keep scroll entrances subtle and flat—no linear or radial gradients, and respect `prefers-reduced-motion` / lower-powered mobile viewports.

---

## 5. Alerts & Pre-Alarm Mobile Notifications
- **In-App Alerts (`sweetalert2`):** Scope warnings (*This day only* vs. *All days*), destructive delete confirmations, import summaries, and validation errors.
- **Lead-Time Pre-Alarm Warnings:** Configurable lead time (default **5 minutes**, or any user-selected minute offset) before the next active bell.
  - Triggers a mobile/browser notification containing the **chamber/period name**, **exact ring time**, and **remaining countdown** (e.g., *"Chamber 6 bell in 5 minutes at 11:40"*).
  - Respects muted periods—no pre-alarm fires for a period toggled **OFF**.

---

## 6. Clock Synchronization (Rwanda / CAT)
- Synchronize the dashboard clock and schedule evaluation to **Africa/Kigali (CAT, UTC+2)** so users in Rwanda—or admins viewing remotely—always see the exact Rwanda school clock without ambiguous local-device drift.
- Pair frontend/backend time formatting with **NTP + DS3231 RTC** on the ESP32 so hardware triggers remain accurate during outages.

---

## 7. Device Status Page & Master Power Control
Replace generic *"System offline"* banners with a dedicated **Status Page**:
- **Device Metadata:** Controller ID, firmware version, Wi-Fi/signal state, last sync timestamp, RTC sync status, and current Rwanda clock.
- **Next Scheduled Bell:** Shows the exact upcoming period, ring time, and countdown—or clearly states when no further bells are queued.
- **Master System Toggle (ON / OFF):** Dedicated control to enable or disable automated bell firing across the system, paired with a `sweetalert2` confirmation prompt so admins never accidentally silence the school.

---

## 8. UI Design Rules (Carried Forward)
- Flat **Green (`#15803D`)**, **White (`#FFFFFF`)**, and **Black (`#000000`)** text; **no linear or radial gradients**.
- Soft-red error surfaces, low-opacity yellow warning surfaces, and high-contrast typography.
- Responsive Mon–Sun × 10-period table (matrix on desktop, horizontal scroll with sticky period column on tablet, day tabs + stacked cards on mobile).
- Dedicated Loading, Empty/Blank, Error (with Retry), Warning Modal, and Custom 404 screens.