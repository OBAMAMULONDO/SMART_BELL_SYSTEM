import { useCallback, useEffect, useMemo, useState } from 'react'
import { BellRing, CalendarClock, CalendarDays, CheckCircle2, Clock, AlertTriangle, ExternalLink } from 'lucide-react'
import Swal from 'sweetalert2'
import { api, type WeeklyBellScheduleResponse } from '../../lib/api'
import { DAYS } from '../../lib/schedule'

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const

interface Props {
  todayDay: number
  onGoBuilder: () => void
  refreshKey?: number
}

interface BellEventLike {
  eventId?: string
  type: string
  title: string
  startTime: string
  endTime: string
  periodId?: string
  breakId?: string
  durationMinutes?: number
}

const isHHMM = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const minutesOf = (v: string) => { const [h, m] = v.split(':').map(Number); return h * 60 + m }

function labelTime(e: BellEventLike) {
  if (e.type === 'period_start' && isHHMM(e.endTime)) return `${e.startTime} – ${e.endTime}`
  if (e.type === 'break_start' && isHHMM(e.endTime)) return `${e.startTime} – ${e.endTime}`
  return e.startTime
}

export function WeeklyBellSchedule({ todayDay, onGoBuilder, refreshKey = 0 }: Props) {
  const [data, setData] = useState<WeeklyBellScheduleResponse | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [dayTab, setDayTab] = useState(todayDay)
  const activeDayTab = dayTab || todayDay

  const load = useCallback(async (id?: string) => {
    setLoading(true)
    setError('')
    try {
      const res = await api.getWeeklyBellSchedule(id || undefined)
      setData(res)
      if (res.selected) setSelectedId(String(res.selected._id))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { const t = window.setTimeout(() => { void load(selectedId || undefined) }, 0); return () => window.clearTimeout(t) }, [load, refreshKey, selectedId])

  const days = useMemo(() => {
    const byDay: Record<string, BellEventLike[]> = {}
    const versionDays = data?.version?.bellEvents?.days || {}
    for (const key of DAY_KEYS) {
      const raw = Array.isArray(versionDays[key]) ? versionDays[key] as BellEventLike[] : []
      byDay[key] = raw.filter((e) => e && isHHMM(e.startTime))
    }
    return byDay
  }, [data])

  const rows = useMemo(() => {
    const slots = new Map<string, { key: string; type: string; startTime: string; endTime: string; title: string }>()
    for (const key of DAY_KEYS) {
      for (const e of days[key]) {
        if (e.type === 'period_end' || e.type === 'break_end') continue
        const slotKey = `${e.startTime}|${e.type}|${e.title}`
        if (!slots.has(slotKey)) slots.set(slotKey, { key: slotKey, type: e.type, startTime: e.startTime, endTime: e.endTime || '', title: e.title })
      }
    }
    return [...slots.values()].sort((a, b) => minutesOf(a.startTime) - minutesOf(b.startTime) || a.type.localeCompare(b.type))
  }, [days])

  const cellFor = (dayKey: string, slot: { key: string; type: string; startTime: string; title: string }) =>
    days[dayKey].find((e) => e.startTime === slot.startTime && e.type === slot.type && e.title === slot.title) || null

  const todayRings = useMemo(() => {
    const key = DAY_KEYS[todayDay - 1]
    return (days[key] || []).filter((e) => e.type === 'period_start' || e.type === 'break_start').length
  }, [days, todayDay])

  const selectAndActivate = async (id: string) => {
    const option = data?.timetables.find((t) => String(t._id) === id)
    if (!option) return
    if (option.isActiveBell) {
      setSelectedId(id)
      return
    }
    const ok = await Swal.fire({
      title: `Activate "${option.name}" on the bell?`,
      text: `Published v${option.publishedVersion} will run on the bell, and Device Status & Bell Rules will follow it. Drafts are never executed.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Activate',
    })
    if (!ok.isConfirmed) return
    setBusy(true)
    try {
      await api.setActiveBellSchedule(id, option.publishedVersion)
      setSelectedId(id)
      await load(id)
    } catch (e) {
      Swal.fire({ title: 'Activation failed', text: e instanceof Error ? e.message : String(e), icon: 'error' })
    } finally { setBusy(false) }
  }

  if (loading && !data) {
    return <div className="surface state-box animate-in" role="status"><p style={{ fontWeight: 600 }}>Loading verified bell schedule...</p></div>
  }

  if (error && !data) {
    return <div className="banner banner-error" role="alert"><AlertTriangle size={15} /> {error}</div>
  }

  if (!data || data.timetables.length === 0) {
    return (
      <div className="section state-box animate-in" role="status">
        <div className="state-icon"><BellRing size={26} aria-hidden="true" /></div>
        <h1>No verified timetable for the bell yet</h1>
        <p style={{ color: 'var(--color-text-secondary)', maxWidth: '52ch', lineHeight: 1.6 }}>
          The bell can only run a published (verified) timetable. Create a timetable in the Timetable Builder,
          add your classes, subjects, teachers, rooms and activities, publish it, then activate it on the bell.
        </p>
        <button type="button" className="btn btn-primary" onClick={onGoBuilder}>
          <ExternalLink size={15} aria-hidden="true" /> Go to Timetable Builder
        </button>
      </div>
    )
  }

  const selected = data.selected
  const version = data.version

  return (
    <>
      <div className="page-header animate-in">
        <div>
          <p className="eyebrow">Bell Schedule · Verified Published Timetable · {data.timezone}</p>
          <h1>Weekly Timetable</h1>
          <p className="subtitle">Selecting a verified timetable activates it on the bell; Device Status and Bell Rules follow it. Drafts never run.</p>
        </div>
        <div className="page-header-actions">
          {selected?.isActiveBell
            ? <span className="status-pill" data-tour="active-on-bell"><CheckCircle2 size={14} aria-hidden="true" /> Active on bell</span>
            : <button data-tour="activate-on-bell" type="button" className="btn btn-primary" disabled={busy || !selected} onClick={() => selected && void selectAndActivate(String(selected._id))}><BellRing size={15} aria-hidden="true" /> Activate on bell</button>}
          <button type="button" className="btn" onClick={onGoBuilder}><CalendarDays size={15} aria-hidden="true" /> Open Builder</button>
        </div>
      </div>

      <div className="metrics animate-in" aria-label="Schedule metrics">
        <div className="metric"><span className="metric-label"><Clock size={14} aria-hidden="true" /> TODAY'S BELL EVENTS</span><strong className="metric-value">{todayRings}</strong></div>
        <div className="metric"><span className="metric-label"><CalendarClock size={14} aria-hidden="true" /> VERIFIED TIMETABLES</span><strong className="metric-value">{data.timetables.length}</strong></div>
        <div className="metric"><span className="metric-label"><CheckCircle2 size={14} aria-hidden="true" /> PUBLISHED VERSION</span><strong className="metric-value">{selected ? `v${selected.publishedVersion}` : '—'}</strong></div>
      </div>

      <div className="toolbar animate-in">
        <div className="toolbar-group">
          <label className="row" style={{ gap: 8, fontSize: '0.875rem' }}>
            <span style={{ fontWeight: 600 }}>Select &amp; activate timetable</span>
            <select data-tour="schedule-select" className="input" aria-label="Select and activate verified timetable" disabled={busy} value={selected?.isActiveBell ? String(selected._id) : selectedId} onChange={(e) => void selectAndActivate(e.target.value)}>
              {data.timetables.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} · v{t.publishedVersion}{t.createdAt ? ` · created ${new Date(t.createdAt).toLocaleDateString()}` : ''}{t.isActiveBell ? ' · Active on bell' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {selected && (
        <div className="banner banner-success animate-in" style={{ marginBottom: 16 }}>
          <CheckCircle2 size={15} aria-hidden="true" />
          <div>
            <strong>{selected.name} · published v{selected.publishedVersion}</strong>
            <div>
              {selected.createdAt ? `Created ${new Date(selected.createdAt).toLocaleString()}` : 'Creation date unavailable'}
              {selected.publishedAt ? ` · Published ${new Date(selected.publishedAt).toLocaleString()}` : ''}
              {selected.checksum ? ` · Checksum ${String(selected.checksum).slice(0, 12)}…` : ''}
              {selected.academicPeriod ? ` · ${selected.academicPeriod}` : ''}
            </div>
          </div>
        </div>
      )}

      <section id="schedule-grid" data-tour="schedule-grid" className="section animate-in">
        <div className="day-tabs" role="tablist" aria-label="Choose day">
          {DAYS.map((d, i) => <button key={d} type="button" role="tab" className="day-tab" aria-selected={activeDayTab === i + 1} onClick={() => setDayTab(i + 1)}>{d}{i + 1 === todayDay ? ' · Today' : ''}</button>)}
        </div>
        {rows.length === 0 ? (
          <div className="sched-empty">No bell events found in this published version. Open the Timetable Builder to add activities and publish again.</div>
        ) : (
          <div className="table-wrap">
            <table className="schedule-table tt-table">
              <caption className="sr-only">Verified published bell events, Monday to Sunday</caption>
              <thead><tr><th scope="col" className="sticky-col">Bell Event</th>{DAYS.map((d, i) => <th scope="col" key={d}>{d}{i + 1 === todayDay ? ' - TODAY' : ''}</th>)}</tr></thead>
              <tbody>
                {rows.map((slot) => (
                  <tr key={slot.key}>
                    <th scope="row" className="sticky-col"><div className="tt-time tabular">{labelTime(slot as BellEventLike)}</div><div className="tt-title">{slot.title}</div></th>
                    {DAY_KEYS.map((key, i) => {
                      const e = cellFor(key, slot)
                      return <td key={key} className={i + 1 === todayDay ? 'is-today' : ''}>
                        {e ? <div className="tt-cell"><div className="tt-time tabular">{labelTime(e)}</div><div className="tt-title">{e.title}</div><div className="tt-meta"><span className="chip">{e.type}</span></div></div> : <span style={{ color: 'var(--color-text-secondary)' }}>—</span>}
                      </td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mobile-cards" role="tabpanel" aria-label={`${DAYS[activeDayTab - 1]} bell events`}>
          {(days[DAY_KEYS[activeDayTab - 1]] || []).filter((e) => e.type !== 'period_end' && e.type !== 'break_end').map((e, i) => (
            <div className="mobile-card" key={`${e.eventId || e.startTime}-${i}`}>
              <div><strong>{e.title}</strong><div className="tt-time tabular" style={{ marginBlockStart: 4 }}>{labelTime(e)}</div><div className="tt-title">{e.type}</div></div>
            </div>
          ))}
          {(days[DAY_KEYS[activeDayTab - 1]] || []).length === 0 && <div className="banner banner-warning">No bell events scheduled for {DAYS[activeDayTab - 1]}.</div>}
        </div>
        {version && <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.8rem', marginTop: 12 }}>Source: immutable published snapshot v{version.version} · {version.publishedBy}</p>}
      </section>
    </>
  )
}
