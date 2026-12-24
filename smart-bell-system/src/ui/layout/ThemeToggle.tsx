import { Moon, Sun } from 'lucide-react'

interface Props { dark: boolean; onToggle: () => void; collapsed?: boolean }

export function ThemeToggle({ dark, onToggle, collapsed = false }: Props) {
  const label = dark ? 'Light theme' : 'Dark theme'
  return (
    <button
      type="button"
      className={`btn ${collapsed ? 'is-collapsed' : ''}`}
      onClick={onToggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-pressed={dark}
      title={collapsed ? label : undefined}
    >
      {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
      <span className={`sidebar-label ${collapsed ? '' : 'is-visible'}`}>{label}</span>
    </button>
  )
}
