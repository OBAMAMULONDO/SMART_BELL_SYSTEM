# SYSTEM OVERRIDE — Smart Bell UI, Layout & Agent Rules

This document overrides any earlier conflicting UI, color, folder, or implementation assumptions in prior docs or prompts. Where a rule conflicts with previous drafts, this file wins.

## 1. Visual Baseline (Light Mode)
- Shell: left collapsible `Smart Bell` sidebar with `MANAGE` (Timetable active in `#ECFDF5` pill with `#059669` icon/text, Bell Rules & Status, External Tools, Settings), `SYSTEM` (Excel Import, Device status), bottom actions (Ask For Help, Guided tour, Sign in).
- Header: `Weekly Timetable`, `Africa/Kigali` + Monday template + RTC synced subtitle, `Status: Active` pill, `Import Excel / Lantiv` green button, `Ask For Help` button.
- KPIs: `TODAY'S RINGS`, `OVERRIDES`, `MUTED OVERRIDES` (live values from backend).
- Matrix: mode chips (`Regular Schedule`, `Exam Mode`, `Half-Day`, `Holiday Overrides`), action pills (`+ Drag & Drop to Reorder`, `+ Auto Calculate Matching ON/OFF`, `+ Customize Periods`, `+ Add Break / Pause`, `+ Add Period`), Chamber rows across Mon–Sun (`Thu - TODAY` highlighted).
- Overlays: floating drag preview, dashed drop zone with `"Drop here to move Period · Auto-calculating matching times..."`, `Auto-Calculating Matching Schedule` toast, `Edit Break Duration` popover (`1` to `60+` min + auto-adjust), bottom-right `Ask For Help - Smart Bell AI` diff card with `Approve & Apply`.

## 2. Theme Tokens & Zero-Gradient Enforcement
- Forbidden everywhere (CSS, Tailwind, SVG, inline styles): `linear-gradient`, `radial-gradient`, `conic-gradient`.
- Light: canvas `#F8FAFC`, cards `#FFFFFF`, borders `#CBD5E1` / `#E2E8F0`, primary `#059669` / `#10B981`, active mint `#ECFDF5`, ink `#0F172A` / `#000000`.
- Dark: canvas `#0B132B` / `#0F172A`, elevated cards `#131C35`, primary `#10B981`, secondary ink `#94A3B8`, primary ink `#F8FAFC`.
- Semantic: error `#FEF2F2` / `#991B1B`, warning `#FEFCE8` / `#854D0E`, success `#DCFCE7` / `#166534`.
- Icons: `lucide-react` exclusively; zero emojis in UI, tooltips, modals, or states.

## 3. Folder Ownership
- `docs/design-system/`: `tokens.md`, `screens-and-states.md`, `UI_DESIGN.md`.
- `src/design/`: `tokens.css`, `themes.ts`, `motion.ts`.
- `src/ui/layout/`: side_nav shell, top header, screen layouts.
- `src/ui/timetable/`: matrix, break popover, drag-drop, KPI strip.
- `src/ui/overlays/`: SweetAlert2 wrappers, AI diff drawer, Driver.js, edit modal.
- `src/ui/states/`: loading, empty, error+retry, 404.

## 4. Hard Fixes
- Replace placeholder warning triangles with proper `lucide-react` icons.
- Validate every rendered time as `HH:MM` (`00:25`, `17:90`, `18:30` invalid); backend rejects invalid times too.
- Keep labels crisp without clipping; desktop sidebar stays pinned on scroll, mobile topbar is sticky.
