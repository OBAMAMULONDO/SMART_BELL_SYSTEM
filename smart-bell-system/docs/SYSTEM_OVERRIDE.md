# SYSTEM_OVERRIDE.md — Non-Negotiable Project Rules

**Authority:** This document defines the non-negotiable rules for the Timetable & Substitution Management System and overrides any earlier conflicting UI, color, folder, or implementation assumptions. Where a rule conflicts with previous drafts, this file wins.  
**Cross-references:** `REQUIREMENTS.md`, `ARCHITECTURE.md`, `design-system/UI_DESIGN.md`, `design-system/tokens.md`, `design-system/screens-and-states.md`, `KEEPMIND.md`.

---

## 1. Visual Baseline (Target Screenshot)

The attached screenshot for the **Timetable & Substitution Management System** is the visual source of truth, transcribed exactly in `design-system/UI_DESIGN.md`:
- Fixed white vertical sidebar titled `Timetable & Substitution / Management System` with `Timetable`, `Dashboard`, `Subjects`, `Classes`, `Teachers`, `Rooms`, `Periods & Breaks`, `Timetable Builder`, `Substitutions`, `Reports`, `Settings` plus Quick Actions (`Create Timetable`, `Add Substitution`, `Manage Teachers`, `Manage Rooms`, `Import Data`).
- Compact header (`Timetable`, `Visual timetable for Class 10-A`, class/term selectors, date navigation, `Publish Timetable`).
- Five KPI cards (Total Periods, Total Teachers, Total Rooms, Substitutions Today, Published Status), all computed from real data.
- Toolbar: `View: Table | Timetable` + Lecture/Lab/Activity/Break/Substitution legends.
- Weekly grid: Time/Day + Mon–Sat, dynamic periods, full-width break rows (Break, Lunch Break), color-coded cells with orange substitutions, teacher panel, and three bottom summary blocks.

The earlier "Weekly Timetable / Smart Bell" screenshot baseline remains the specification for the **existing working Smart Bell slice** only (recorded in `KEEPMIND.md`); it does not override the target UI above.

## 2. Theme Tokens & Zero-Gradient Enforcement

- Forbidden everywhere (CSS, Tailwind, SVG, inline styles): `linear-gradient`, `radial-gradient`, `conic-gradient`.
- Light: canvas `#F8FAFC`, cards `#FFFFFF`, borders `#CBD5E1` / `#E2E8F0`, primary `#059669` / `#10B981`, active mint `#ECFDF5`, ink `#0F172A` / `#000000`.
- Dark: canvas `#0B132B` / `#0F172A`, elevated cards `#131C35`, primary `#10B981`, secondary ink `#94A3B8`, primary ink `#F8FAFC`.
- Category colors: Lecture `#EAF7EE`, Lab `#EAF3FC`, Activity `#F1EAFB`, Break `#F3F4F6`, Substitution `#FCEBDD`.
- Semantic: error `#FEF2F2` / `#991B1B`, warning `#FEFCE8` / `#854D0E`, success `#DCFCE7` / `#166534`.
- Icons: `lucide-react` exclusively; zero emojis in UI, tooltips, modals, or states. All rendered times must be valid `HH:MM`; labels must never clip; desktop sidebar stays pinned on scroll, mobile topbar is sticky.

## 3. Folder Ownership

- `docs/design-system/`: `tokens.md`, `screens-and-states.md`, `UI_DESIGN.md`.
- `src/design/`: `tokens.css`, `themes.ts`, `motion.ts`.
- `src/ui/layout/`: side_nav shell, top header, screens.
- `src/ui/timetable/`: matrix, break popover, drag-drop, KPI strip.
- `src/ui/overlays/`: SweetAlert2 wrappers, AI diff drawer, Driver.js, modals.
- `src/ui/states/`: loading, empty, error+retry, 404.

## 4. Sixteen Non-Negotiable Rules

1. **Never destroy existing working functionality without authorization.**
2. **Never use hardcoded dashboard metrics when real data exists.**
3. **Never implement decorative buttons without functionality.**
4. **Never allow teacher double-booking.**
5. **Never allow room double-booking.**
6. **Never publish an invalid timetable.**
7. **Never allow unauthorized users to modify schedules.**
8. **Never expose API secrets** (OAuth client secrets, session secrets, BYOK keys) in frontend code or logs.
9. **Never allow AI to bypass approval requirements** (draft → diff → explicit approval → validated write → audit).
10. **Never use gradients.**
11. **Never randomly change the approved design** (`design-system/UI_DESIGN.md` + `tokens.md`).
12. **Never create duplicate scheduling engines** — one shared validator for UI, API, substitutions, publishing, and AI.
13. **Never store unnecessary duplicated data** — assignments reference entity IDs (`ARCHITECTURE.md` §4.11).
14. **Never modify `master` directly.**
15. **Document architectural changes** in `KEEPMIND.md` and affected `docs/*.md`.
16. **Test working development slices before committing** (`npm run lint`, `npm run build`, `cd server && npm run smoke`).

## 5. Git Workflow

```text
master            → protected and untouched
staging           → integration and pre-release testing; all work lands here first
main              → release; updated only by fast-forward / PR from verified staging
feature/<area>    → new functionality (e.g. feature/assignment-engine)
fix/<issue>       → bug fixes (e.g. fix/teacher-double-booking)
docs/<topic>      → documentation updates
```

**Feature test-and-commit loop:**
1. `git checkout staging && git pull origin staging && git checkout -b feature/<area>`
2. Implement one small working slice.
3. Verify: `cd smart-bell-system && npm run lint && npm run build && (cd server && npm run smoke)`.
4. Commit immediately with a scoped message (`feat(timetable): ...`, `fix(validation): ...`) and push.
5. Merge into `staging`, run full integration check; fix issues on `fix/...` branches.
6. Promote verified `staging` → `main`; never commit directly to `master`.
