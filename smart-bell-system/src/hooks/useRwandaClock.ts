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
