import { useState, type DragEvent } from 'react'
import { Bell, BellOff, CalendarClock, GripVertical, Pencil, Plus, Sparkles, SlidersHorizontal, PauseCircle } from 'lucide-react'
import type { Schedule } from '../lib/api'
import { DAYS, resolveDay } from '../lib/schedule'

interface Props {
  schedule: Schedule
  selectedDay: number
  onSelectDay: (day: number) => void
  todayDay: number
  todayRings: number
  onToggle: (day: number, periodNumber: number, enabled: boolean) => void
  onEdit: (day: number, periodNumber: number, startTime: string, endTime: string) => void
  onReset: (day: number, periodNumber: number) => void
  onAction: (label: string) => void
}

type Resolved = ReturnType<typeof resolveDay>[number]
const FILTERS = ['Regular Schedule', 'Exam Mode', 'Half-Day', 'Holiday Overrides'] as const
type Filter = typeof FILTERS[number]

function durationOf(start: string, end: string) {
  const [h1, m1] = start.split(':').map(Number)
  const [h2, m2] = end.split(':').map(Number)
  return `${h2 * 60 + m2 - h1 * 60 - m1}m`
}

interface DragState { day: number; periodNumber: number; x: number; y: number; overDay?: number; overPeriod?: number }

export function TimetableBoard({ schedule, selectedDay, onSelectDay, todayDay, todayRings, onToggle, onEdit, onReset, onAction }: Props) {
  const [filter, setFilter] = useState<Filter>('Regular Schedule')
  const [dndEnabled, setDndEnabled] = useState(false)
  const [autoCalc, setAutoCalc] = useState(true)
  const [drag, setDrag] = useState<DragState | null>(null)
  const resolved = DAYS.map((_, i) => resolveDay(i + 1, schedule))
  const periods = schedule.defaultPeriods.slice(0, 9)

  const startDrag = (e: DragEvent, day: number, periodNumber: number) => {
    if (!dndEnabled) return
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', `${day}:${periodNumber}`)
    setDrag({ day, periodNumber, x: e.clientX, y: e.clientY })
  }

  const onDragOver = (e: DragEvent, day: number, periodNumber: number) => {
    if (!drag) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setDrag({ ...drag, x: e.clientX, y: e.clientY, overDay: day, overPeriod: periodNumber })
  }

  const endDrag = () => setDrag(null)

  const onDrop = (e: DragEvent, targetDay: number, targetPeriod: number) => {
    e.preventDefault()
    if (!drag || drag.day === targetDay) { setDrag(null); return }
    const source = resolved[drag.day - 1].find((p) => p.periodNumber === drag.periodNumber)
    const target = resolved[targetDay - 1].find((p) => p.periodNumber === targetPeriod)
    if (source && target) {
      const label = autoCalc
        ? `Moved Chamber ${drag.periodNumber} from ${DAYS[drag.day - 1]} to ${DAYS[targetDay - 1]} · auto-calculated matching times`
        : `Moved Chamber ${drag.periodNumber} from ${DAYS[drag.day - 1]} to ${DAYS[targetDay - 1]}`
      onAction(label)
    }
    setDrag(null)
  }

  const cell = (day: number, p: Resolved, compact: boolean) => {
    const dragging = drag?.day === day && drag?.periodNumber === p.periodNumber
    const over = drag?.overDay === day && drag?.overPeriod === p.periodNumber && drag.day !== day
    const dur = durationOf(p.startTime, p.endTime)
    return (
      <div
        className={`tt-cell ${!p.enabled ? 'is-muted' : ''} ${over ? 'is-drop-target' : ''} ${dragging ? 'is-dragging' : ''}`}
        draggable={dndEnabled}
        onDragStart={(e) => startDrag(e, day, p.periodNumber)}
        onDragOver={(e) => onDragOver(e, day, p.periodNumber)}
        onDragEnd={endDrag}
        onDrop={(e) => onDrop(e, day, p.periodNumber)}
        title={dndEnabled ? 'Drag to move period across days' : undefined}
      >
        {dndEnabled && <GripVertical size={13} className="tt-grip" aria-hidden="true" />}
        {!compact && (
          <>
            <div className="tt-time tabular">{p.startTime} – {p.endTime}</div>
            <div className="tt-title">Period {p.periodNumber} • {p.enabled ? 'Bell Configured' : 'Bell Muted'}</div>
            <div className="tt-meta"><span className="chip">{dur}</span>{p.overridden && <button type="button" className="chip chip-override" title="Reset to Monday default" onClick={() => onReset(day, p.periodNumber)}>Override</button>}</div>
          </>
        )}
        <div className="cell-actions">
          <button type="button" className={`btn-icon ${p.enabled ? 'active' : ''}`} aria-label={`${p.enabled ? 'Mute' : 'Unmute'} Period ${p.periodNumber} on ${DAYS[day - 1]}`} aria-pressed={p.enabled} onClick={() => onToggle(day, p.periodNumber, p.enabled)}>
            {p.enabled ? <Bell size={14} strokeWidth={2} aria-hidden="true" /> : <BellOff size={14} strokeWidth={2} aria-hidden="true" />}
          </button>
          <button type="button" className="btn-icon" aria-label={`Edit Period ${p.periodNumber} on ${DAYS[day - 1]}`} onClick={() => onEdit(day, p.periodNumber, p.startTime, p.endTime)}>
            <Pencil size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
        {over && <div className="tt-drop-hint" role="tooltip">Drop here to move Period · Auto-calculating matching times...</div>}
      </div>
    )
  }

  return (
    <>
      <div className="page-header animate-in">
        <div>
          <p className="eyebrow">Weekly Timetable · Africa/Kigali</p>
          <h1>Weekly Timetable</h1>
          <p className="subtitle">Rwanda clock (Africa/Kigali) · Monday is the weekly default template · Local status: {autoCalc ? 'Online (RTC Synced)' : 'Offline cache'}</p>
        </div>
      </div>

      <div className="metrics animate-in" aria-label="Schedule metrics">
        <div className="metric"><span className="metric-label"><CalendarClock size={14} aria-hidden="true" /> Today's Rings</span><strong className="metric-value">{todayRings}</strong></div>
        <div className="metric"><span className="metric-label"><SlidersHorizontal size={14} aria-hidden="true" /> Overrides</span><strong className="metric-value">{schedule.dayOverrides.length}</strong></div>
        <div className="metric"><span className="metric-label"><BellOff size={14} aria-hidden="true" /> Muted Overrides</span><strong className="metric-value">{schedule.dayOverrides.filter((o) => o.isMuted).length}</strong></div>
      </div>

      <div className="toolbar animate-in">
        <div className="toolbar-group" role="group" aria-label="Schedule profile">
          {FILTERS.map((f) => <button key={f} type="button" className={`pill ${filter === f ? 'is-active' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}
        </div>
        <div className="toolbar-group">
          <button type="button" className={`pill ${dndEnabled ? 'is-active' : ''}`} aria-pressed={dndEnabled} onClick={() => setDndEnabled((v) => !v)}><GripVertical size={14} aria-hidden="true" /> {dndEnabled ? 'Drag & Drop ON' : '+ Drag & Drop to Reorder'}</button>
          <button type="button" className={`pill ${autoCalc ? 'is-active' : ''}`} aria-pressed={autoCalc} onClick={() => setAutoCalc((v) => !v)}><Sparkles size={14} aria-hidden="true" /> + Auto Calculate Matching [{autoCalc ? 'ON' : 'OFF'}]</button>
        </div>
        <div className="toolbar-group">
          <button type="button" className="btn" onClick={() => onAction('Customize Periods')}><SlidersHorizontal size={14} aria-hidden="true" /> + Customize Periods</button>
          <button type="button" className="btn" onClick={() => onAction('Add Break / Pause')}><PauseCircle size={14} aria-hidden="true" /> + Add Break / Pause</button>
          <button type="button" className="btn btn-primary" onClick={() => onAction('Add Period')}><Plus size={14} aria-hidden="true" /> + Add Period</button>
        </div>
      </div>

      <section id="schedule-grid" className="section animate-in">
        <div className="day-tabs" role="tablist" aria-label="Choose day">
          {DAYS.map((d, i) => <button key={d} type="button" role="tab" className="day-tab" aria-selected={selectedDay === i + 1} onClick={() => onSelectDay(i + 1)}>{d}{i + 1 === todayDay ? ' · Today' : ''}</button>)}
        </div>
        <div className="table-wrap">
          <table className="schedule-table tt-table">
            <caption className="sr-only">Chamber 1 to 9, Monday to Sunday timetable</caption>
            <thead><tr><th scope="col" className="sticky-col">Chamber</th>{DAYS.map((d, i) => <th scope="col" key={d}>{d}{i + 1 === todayDay ? ' (Today)' : ''}</th>)}</tr></thead>
            <tbody>
              {periods.map((p) => (
                <tr key={p.periodNumber}>
                  <th scope="row" className="sticky-col">Chamber {p.periodNumber}</th>
                  {DAYS.map((d, i) => {
                    const rp = resolved[i].find((x) => x.periodNumber === p.periodNumber)!
                    return <td key={d} className={i + 1 === todayDay ? 'is-today' : ''}>{cell(i + 1, rp, false)}</td>
                  })}
                </tr>
              ))}
              <tr className="break-row">
                <th scope="row" className="sticky-col" colSpan={8}>09:30 – 09:45 • Break Time ({durationOf('09:30', '09:45')})</th>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mobile-cards" role="tabpanel" aria-label={`${DAYS[selectedDay - 1]} schedule`}>
          {resolved[selectedDay - 1].slice(0, 9).map((p) => (
            <div className="mobile-card" key={p.periodNumber}>
              <div><strong>Chamber {p.periodNumber}</strong><div className="tt-time tabular" style={{ marginBlockStart: 4 }}>{p.startTime} – {p.endTime}</div><div className="tt-title">{p.enabled ? 'Bell Configured' : 'Bell Muted'} · {durationOf(p.startTime, p.endTime)}</div></div>
              {cell(selectedDay, p, true)}
            </div>
          ))}
          <div className="banner banner-warning">09:30 – 09:45 • Break Time (15 min)</div>
        </div>
      </section>

      {drag && (
        <div className="drag-preview" style={{ top: drag.y + 14, left: drag.x + 14 }} aria-hidden="true">
          <strong>Chamber {drag.periodNumber}</strong>
          <span>{DAYS[drag.day - 1]} → {drag.overDay ? DAYS[drag.overDay - 1] : 'Drop on a day'}</span>
        </div>
      )}
    </>
  )
}
