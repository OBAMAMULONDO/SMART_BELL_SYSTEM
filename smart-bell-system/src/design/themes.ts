import { useEffect, useState } from 'react'

const STORAGE_KEY = 'sb_theme'

export function getStoredTheme(): 'light' | 'dark' {
  return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'
}

export function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  localStorage.setItem(STORAGE_KEY, theme)
}

export function useTheme() {
  const [dark, setDark] = useState(() => getStoredTheme() === 'dark')
  useEffect(() => { applyTheme(dark ? 'dark' : 'light') }, [dark])
  return { dark, toggle: () => setDark((v) => !v), setTheme: (t: 'light' | 'dark') => setDark(t === 'dark') }
}
