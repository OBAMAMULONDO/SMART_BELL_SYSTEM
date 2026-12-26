# tokens.md — Design Tokens (Light / Dark)

**Source of truth in code:** `src/design/tokens.css` (flat CSS custom properties).  
**Authority:** Part 4 of the documentation blueprint + `SYSTEM_OVERRIDE.md` zero-gradient rule.  
**Cross-references:** `UI_DESIGN.md` (application of tokens), `screens-and-states.md` (component states), `src/design/themes.ts` (persistence), `src/design/motion.ts` (motion).

**Hard rule:** `linear-gradient`, `radial-gradient`, and `conic-gradient` are forbidden everywhere (CSS, Tailwind classes, SVG, inline styles). Depth comes only from flat surface shifts and crisp `1px` borders. Icons are `lucide-react` only; zero emojis.

---

## 1. Light Theme Colors (Screenshot Baseline)

| Token | Hex | Usage |
| --- | --- | --- |
| `--color-bg-page` | `#F8FAFC` | Canvas |
| `--color-bg-surface` | `#FFFFFF` | Sidebar, cards, modals, table cells |
| `--color-bg-subtle` | `#F8FAFC` | Hover, secondary rows, break rows |
| `--color-border` | `#CBD5E1` | Inputs, control borders |
| `--color-border-subtle` | `#E2E8F0` | Dividers, card outlines |
| `--color-text-primary` | `#0F172A` | Headings, primary text |
| `--color-text-secondary` | `#334155` | Captions, helper text |
| `--color-text-muted` | `#64748B` | Subtitles, meta labels |
| `--color-text-inverse` | `#FFFFFF` | Text on accent fills |
| `--color-accent-solid` | `#059669` | Primary buttons, active nav icon/text |
| `--color-accent-hover` | `#047857` | Primary hover |
| `--color-accent-bright` | `#10B981` | Active indicators, dark accent |
| `--color-accent-soft` | `#ECFDF5` | Active mint pill, lecture tint base |
| `--color-error-bg` / `-border` / `-text` | `#FEF2F2` / `#F87171` / `#991B1B` | Errors, conflicts |
| `--color-warning-bg` / `-border` / `-text` | `#FEFCE8` / `#EAB308` / `#854D0E` | Warnings, scope prompts |
| `--color-success-bg` / `-border` / `-text` | `#DCFCE7` / `#10B981` / `#166534` | Success, publish badge |
| `--color-focus` | `#059669` | Focus ring |

### Category & KPI Identity Tokens

| Category | Background | Border | Indicator / icon ink |
| --- | --- | --- | --- |
| Lecture | `#EAF7EE` | `#A7F3D0` | `#059669` (green) |
| Lab | `#EAF3FC` | `#BFDBFE` | `#2563EB` (blue) |
| Activity | `#F1EAFB` | `#DDD6FE` | `#7C3AED` (purple) |
| Break | `#F3F4F6` | `#E2E8F0` | `#475569` (gray) |
| Substitution | `#FCEBDD` | `#FDBA74` | `#EA580C` (orange) |

KPI tints reuse the category tokens: Total Periods (green), Total Teachers (purple), Total Rooms (blue), Substitutions Today (orange), Published Status (green).

---

## 2. Dark Theme Colors (Flat Counterpart)

Dark mode preserves the exact same layout, hierarchy, grids, and active states.

| Token | Hex | Usage |
| --- | --- | --- |
| `--color-bg-page` | `#0B132B` | Canvas |
| `--color-bg-surface` | `#131C35` | Sidebar, cards, modals |
| `--color-bg-subtle` | `#0F172A` | Hover, secondary rows |
| `--color-border` | `#334155` | Inputs, control borders |
| `--color-border-subtle` | `#1E293B` | Dividers, card outlines |
| `--color-text-primary` | `#F8FAFC` | Headings, primary text |
| `--color-text-secondary` | `#94A3B8` | Captions, secondary ink |
| `--color-accent-solid` | `#059669` | Primary fill |
| `--color-accent-hover` / `-bright` | `#10B981` | Hover & active indicators |
| `--color-accent-soft` | `#064E3B` | Active nav pill |
| `--color-success-bg` / `-text` | `#064E3B` / `#A7F3D0` | Success |
| `--color-error-bg` / `-text` | `#3B1219` / `#FCA5A5` | Errors |
| `--color-warning-bg` / `-text` | `#3B2F0B` / `#FDE047` | Warnings |
| `--color-focus` | `#10B981` | Focus ring |

Dark category surfaces use low-opacity flat tints over `#131C35` while retaining category borders and text badges (color is never the only signal).

---

## 3. Typography

| Role | Family / size | Weight | Line height |
| --- | --- | :---: | --- |
| Font stack | `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | — | — |
| Page title | `24px` | `700` | `1.2` |
| Section heading | `18–20px` | `700` | `1.25` |
| Card heading | `14px` | `700` | `1.3` |
| KPI value | `28px` | `700` | `1.1` (tabular-nums) |
| Body / cell primary | `13–14px` | `400–700` | `1.45` |
| Meta / supporting label | `11–12px` | `500–600` | `1.4` |
| Eyebrow / section label | `11px` uppercase, `0.06–0.08em` tracking | `700` | `1.2` |

Letter-spacing on headings: `-0.015em`.

---

## 4. Spacing Scale

`--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-6: 24px`, `--space-8: 32px`.  
Workspace padding `24px 28px 40px`; KPI/grid/summary gaps `16px`; toolbar gap `12px`; cell padding `10px 12px`.

---

## 5. Border Radii, Shadows, Borders

| Token | Value |
| --- | --- |
| `--radius-sm` | `6px` (buttons, inputs, nav items) |
| `--radius-md` | `10px` (banners, popovers, cells) |
| `--radius-lg` | `14px` (cards, dialogs) |
| `--radius-pill` | `999px` (status pills, mode chips, legends) |
| `--shadow-1` | `0 1px 2px rgb(0 0 0 / 0.06), 0 1px 3px rgb(0 0 0 / 0.04)` |
| `--shadow-2` | `0 4px 12px rgb(0 0 0 / 0.10), 0 1px 3px rgb(0 0 0 / 0.06)` |
| Border widths | `1px` flat; `2px dashed` for drop zones; `2px solid` for focus/selection |

Shadows are flat drop shadows only — never glow or gradient.

---

## 6. Icon Sizes & Stroke

Stroke width `1.8–2px`. Sidebar icons `18px`, toolbar `15–16px`, KPI `25–30px`, action icons `14–18px`, drag handle `13–14px`. Icon mapping in `UI_DESIGN.md` §12.

---

## 7. Component Heights & Dimensions

| Component | Dimension |
| --- | --- |
| Sidebar (desktop) | `240px` expanded / `64px` collapsed rail |
| Sidebar row / button | `40px` min-height |
| Page header | `72px` min-height |
| Button / input / select | `40px` min-height |
| Compact toolbar button / pill | `32–36px` min-height |
| KPI card | `~104px` height, 5 equal columns |
| Timetable Time/Day column | `132px`, sticky |
| Timetable cell | `min-width: 168px`, `min-height: 104px` |
| Break row | `~44px` height, full width |
| Bottom summary card | `~112px` height, 3 equal columns |
| Modal / dialog | `max-width: 480px` (edit), `640px` (import review) |

---

## 8. Z-Index Hierarchy

| Layer | z-index |
| --- | --- |
| Base content | `0` |
| Sticky table header / Time column | `10` |
| Sticky mobile topbar | `25` |
| Fixed desktop sidebar | `30` |
| Floating drag preview / tooltip | `40–50` |
| Mobile drawer backdrop / panel | `60` |
| Overlay dialogs, popovers, drawers | `70` |
| Toast / drag preview global | `80` |
| Skip link | `100` |

---

## 9. Transitions & Motion

Flat color/border transitions `150ms ease-out`; sidebar width `200ms ease-out`; entrance rise `240ms cubic-bezier(0.2, 0, 0, 1)`, `80ms` stagger via `src/design/motion.ts` with `prefers-reduced-motion` guard. No glow, bounce, or gradient animation.

---

## 10. Breakpoints

| Name | Range | Layout |
| --- | --- | --- |
| `xl` | `>= 1280px` | Full grid, 5 KPIs, teacher panel |
| `lg` | `1024–1279px` | KPI 3+2, horizontal grid scroll |
| `md` | `768–1023px` | Collapsed `64px` sidebar rail, wrapped toolbar |
| `sm` | `< 768px` | Sticky mobile topbar + drawer, 1-column KPIs, day-tab cards |
