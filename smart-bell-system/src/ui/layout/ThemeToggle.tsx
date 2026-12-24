import { Moon, Sun } from 'lucide-react'

interface Props { dark: boolean; onToggle: () => void }

export function ThemeToggle({ dark, onToggle }: Props) {
  return (
    <button type="button" className="btn" onClick={onToggle} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} aria-pressed={dark}>
      {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
      {dark ? 'Light theme' : 'Dark theme'}
    </button>
  )
}
