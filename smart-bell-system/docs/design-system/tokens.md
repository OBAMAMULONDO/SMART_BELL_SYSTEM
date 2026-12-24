# Design Tokens (Light / Dark)

Source of truth: `src/design/tokens.css`. Flat surfaces only — zero `linear-gradient`, `radial-gradient`, or `conic-gradient`.

| Token | Light | Dark |
| --- | --- | --- |
| `--color-bg-page` | `#F8FAFC` | `#0B132B` |
| `--color-bg-surface` | `#FFFFFF` | `#131C35` |
| `--color-bg-subtle` | `#F8FAFC` | `#0F172A` |
| `--color-border` | `#CBD5E1` | `#334155` |
| `--color-border-subtle` | `#E2E8F0` | `#1E293B` |
| `--color-accent-solid` | `#059669` | `#059669` |
| `--color-accent-hover` | `#047857` | `#10B981` |
| `--color-accent-soft` | `#ECFDF5` | `#064E3B` |
| `--color-accent-bright` | `#10B981` | `#10B981` |
| `--color-text-primary` | `#0F172A` | `#F8FAFC` |
| `--color-text-secondary` | `#334155` | `#94A3B8` |
| `--color-error-bg` / `-text` | `#FEF2F2` / `#991B1B` | `#3B1219` / `#FCA5A5` |
| `--color-warning-bg` / `-text` | `#FEFCE8` / `#854D0E` | `#3B2F0B` / `#FDE047` |
| `--color-success-bg` / `-text` | `#DCFCE7` / `#166534` | `#064E3B` / `#A7F3D0` |

Focus ring: `2px solid var(--color-focus)`. Motion uses `src/design/motion.ts` with `prefers-reduced-motion` guard. Icons: `lucide-react` only; no emojis.
