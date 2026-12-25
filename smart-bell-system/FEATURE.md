# FEATURES.md — Smart School Bell System

Complete feature specification covering automated scheduling, audio/relay output, manual and emergency overrides, role-based security, resilience, and phased build priorities.

---

## 1. Core Timekeeping & Scheduling
- **Auto-Synced Real-Time Clock (RTC):** Syncs via NTP/internet (locked to **Africa/Kigali / CAT, UTC+2**) with a battery-backed **DS3231 RTC** fallback so timing stays exact offline or after power cuts.
- **Recurring Weekly Schedules:** Monday–Sunday timetable covering periods/chambers, breaks, assemblies, and closing bells, with Monday as the default template.
- **Multi-Mode Profiles:** Switch between *Regular*, *Exam Mode*, *Half-Day*, *Weekend/Sports*, or *Holiday* schedules without deleting the master timetable.
- **Import / Export:** Client-side Lantiv Excel (`.xlsx` / `.xls`) and CSV/JSON import, plus backup export and sharing.
- **Per-Day Overrides & Per-Period Mute:** Edit times or mute/unmute specific periods for a single day or all days (with optional `ring_start` / `ring_end` control).
- **Schedule Precedence Rules:** Deterministic resolution order so temporary changes never overwrite defaults:
  1. Emergency / Lockdown Alarm
  2. Master Pause / Holiday Mode
  3. One-Day / Period Override
  4. Active Mode Profile (Exam / Half-Day)
  5. Regular Weekly Schedule (Default Template)

## 2. Audio, Display & Output Control
- **Custom Tones & Voice Alerts:** Distinct chimes, MP3/WAV playback, text-to-speech, or pre-recorded announcements for period starts, breaks, 5-minute warnings, and dismissals.
- **Volume & Duration Control:** Configurable ring duration (in seconds) and per-event volume levels.
- **Zone & Relay Compatibility:** Drive physical gongs, sirens, hooters, or multi-zone amplifiers independently (e.g., Primary block, Secondary block, Staff room, All zones).
- **Live Status & Countdown:** Real-time Rwanda clock, current/next chamber, countdown to next ring, and optional hallway LED/LCD display output.

## 3. Manual & Emergency Controls
- **Instant "Ring Now":** One-tap trigger from the web dashboard or a physical hardware push-button without altering saved schedules.
- **Emergency / Lockdown / Fire Mode:** High-priority continuous pattern that overrides normal rules and surfaces a critical alert.
- **Master Pause / Mute:** Silence automated bells for a set window (exams, ceremonies, maintenance) with an optional auto-resume timer and confirmation prompt.

## 4. Security, Users & Audit Logs
- **Role-Based Access Control (RBAC):**
  - *Admin:* Full control over schedules, users, imports, audio, and hardware settings.
  - *Operator (Prefect / Secretary):* View schedules, trigger manual bells, toggle temporary mutes; cannot delete master schedules.
  - *Viewer (Teachers / Students):* Read-only live timetable and countdown view.
- **Hardened Authentication:** Google Sign-In (primary), Resend OTP/magic links, email + password fallback, rate limiting, `HttpOnly`/`Secure`/`SameSite` sessions, and payload encoding/decoding at the boundary.
- **Activity & Audit Logs:** Immutable history of scheduled vs. manual rings, timetable edits, actor identity, and failed/missed triggers.

## 5. Reliability, Hardware Health & Monitoring
- **Offline-First Execution:** Cache active schedules locally (browser storage, local LAN/hotspot, and ESP32/RTC memory) so bells keep ringing during internet outages.
- **Power-Cut Recovery:** Resume the active period and next queued bell automatically after reboots.
- **Health Monitoring & Diagnostics:** Dedicated Status Page showing device ID, firmware, Wi-Fi/LAN state, RTC sync, backup battery/relay health, and a safe **Self-Test** mode that verifies relays/audio without disrupting classes.
- **Fault Alerts:** Dashboard, email/Resend, or mobile/SMS notifications when a bell fails, hardware drops offline, or power shifts to backup.

## 6. Advanced / Nice-to-Have
- **Multi-Campus Management:** Central dashboard for multiple buildings or branches.
- **Mobile PWA / Native Wrapper:** Phone control and pre-alarm countdown notifications while on campus.
- **API / Webhooks:** Integration with school MIS platforms or alternate controllers (ESP32, STM32, Raspberry Pi).
- **Timezone Safety:** Explicit `Africa/Kigali` handling so remote admins or server shifts never skew bell times.

---

## Build Priority (MVP → Full System)
1. **MVP:** Rwanda-synced clock, Mon–Sun 10-period grid with Monday default + overrides/mute, Lantiv Excel import, custom tones/relay trigger, manual "Ring Now", and core UI states.
2. **Phase 2:** RBAC & hardened auth, Exam/Holiday modes, `driver.js` tour, `gsap` motion, `sweetalert2` alerts, pre-alarm notifications, offline caching, and audit logs.
3. **Phase 3:** Multi-zone relays, diagnostic self-test, SMS/push fault alerts, hallway displays, and multi-campus support.