import { useEffect, useState } from 'react'

export function useRwandaClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Kigali',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now)
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Kigali',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  }).format(now)
  const hhmm = time.slice(0, 5)
  return { now, time, date, hhmm }
}

export function minutesUntil(hhmm: string, nowHHMM: string) {
  const [h1, m1] = hhmm.split(':').map(Number)
  const [h2, m2] = nowHHMM.split(':').map(Number)
  const diff = (h1 * 60 + m1) - (h2 * 60 + m2)
  return diff >= 0 ? diff : diff + 1440
}

export function secondsUntilRing(startTime: string, dayOffset: number, nowHHMMSS: string) {
  const [h1, m1] = startTime.split(':').map(Number)
  const [h2, m2, s2] = nowHHMMSS.split(':').map(Number)
  return dayOffset * 86400 + (h1 * 60 + m1) * 60 - (h2 * 3600 + m2 * 60 + (s2 || 0))
}

export function formatCountdown(totalSeconds: number) {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) return `${hours}h ${minutes}m ${secs}s`
  if (minutes > 0) return `${minutes}m ${secs}s`
  return `${secs}s`
}

export function ringDayLabel(day: string, dayOffset: number) {
  const label = day ? day.charAt(0).toUpperCase() + day.slice(1) : ''
  if (dayOffset === 0) return `Today (${label})`
  if (dayOffset === 1) return `Tomorrow (${label})`
  return label
}
