import { useEffect, useRef, useState } from 'react'
import { Bell, BellOff, MoreVertical, Pencil, RotateCcw } from 'lucide-react'
import type { Schedule } from '../../lib/api'
import { DAYS, resolveDay } from '../../lib/schedule'

interface Props {
  schedule: Schedule
  selectedDay: number
  onSelectDay: (day: number) => void
  todayDay: number
  onToggle: (day: number, periodNumber: number, enabled: boolean) => void
  onEdit: (day: number, periodNumber: number, startTime: string, endTime: string) => void
  onReset: (day: number, periodNumber: number) => void
}

type ResolvedPeriod = ReturnType<typeof resolveDay>[number]

export function ScheduleGrid({ schedule, selectedDay, onSelectDay, todayDay, onToggle, onEdit, onReset }: Props) {
  const [menuKey, setMenuKey] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuKey) return
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenuKey(null) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuKey(null) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey) }
  }, [menuKey])

  const actions = (day: number, p: ResolvedPeriod, compact: boolean) => {
    const key = `${day}-${p.periodNumber}`
    return (
      <div className={compact ? '' : 'cell-stack'}>
        {!compact && (
          <>
            <span className={`cell-times ${p.enabled ? '' : 'is-muted'}`}>{p.startTime}–{p.endTime}</span>
            {p.overridden && <span className="chip chip-override">Override</span>}
            {!p.enabled && <span className="chip chip-muted">Muted</span>}
          </>
        )}
        <div className="cell-actions">
          <button
            type="button"
            className={`btn-icon ${p.enabled ? 'active' : ''}`}
            aria-label={`${p.enabled ? 'Mute' : 'Unmute'} ${p.label} on ${DAYS[day - 1]}`}
            aria-pressed={p.enabled}
            onClick={() => onToggle(day, p.periodNumber, p.enabled)}
          >
            {p.enabled ? <Bell size={15} strokeWidth={2} aria-hidden="true" /> : <BellOff size={15} strokeWidth={2} aria-hidden="true" />}
          </button>
          <button
            type="button"
            className="btn-icon"
            aria-label={`Edit ${p.label} on ${DAYS[day - 1]}`}
            onClick={() => onEdit(day, p.periodNumber, p.startTime, p.endTime)}
          >
            <Pencil size={15} strokeWidth={2} aria-hidden="true" />
          </button>
          <div className="menu-wrap" ref={menuKey === key ? menuRef : undefined}>
            <button
              type="button"
              className="btn-icon"
              aria-label={`More options for ${p.label} on ${DAYS[day - 1]}`}
              aria-expanded={menuKey === key}
              aria-haspopup="menu"
              onClick={() => setMenuKey(menuKey === key ? null : key)}
            >
              <MoreVertical size={15} strokeWidth={2} aria-hidden="true" />
            </button>
            {menuKey === key && (
              <div className="menu-pop" role="menu">
                <button type="button" role="menuitem" className="menu-item" onClick={() => { setMenuKey(null); onEdit(day, p.periodNumber, p.startTime, p.endTime) }}>
                  <Pencil size={14} aria-hidden="true" /> Edit time / scope
                </button>
                {p.overridden && (
                  <button type="button" role="menuitem" className="menu-item danger" onClick={() => { setMenuKey(null); onReset(day, p.periodNumber) }}>
                    <RotateCcw size={14} aria-hidden="true" /> Reset to Monday default
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  const resolved = DAYS.map((_, i) => resolveDay(i + 1, schedule))

  return (
    <div id="schedule-grid">
      <div className="section-head">
        <div>
          <h2>Weekly timetable</h2>
          <p className="subtitle">Monday sets the default. Changes prompt for this day only or all days.</p>
        </div>
        <div className="legend" aria-label="Schedule legend">
          <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--color-accent-solid)' }} /> Default</span>
          <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--color-warning-border)' }} /> Override</span>
          <span className="legend-item"><span className="legend-dot" style={{ background: 'var(--color-border)' }} /> Muted</span>
        </div>
      </div>

      <div className="table-wrap">
        <table className="schedule-table">
          <caption className="sr-only">Monday to Sunday, 10 chambers schedule</caption>
          <thead>
            <tr>
              <th scope="col" className="sticky-col">Chamber</th>
              {DAYS.map((d, i) => <th scope="col" key={d}>{d}{i + 1 === todayDay ? ' · Today' : ''}</th>)}
            </tr>
          </thead>
          <tbody>
            {schedule.defaultPeriods.map((p) => (
              <tr key={p.periodNumber}>
                <th scope="row" className="sticky-col">{p.label}</th>
                {DAYS.map((d, i) => {
                  const rp = resolved[i].find((x) => x.periodNumber === p.periodNumber)!
                  const cls = [rp.overridden ? 'is-override' : '', !rp.enabled ? 'is-muted' : '', i + 1 === todayDay ? 'is-today' : ''].join(' ')
                  return <td key={d} className={cls}>{actions(i + 1, rp, false)}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="day-tabs" role="tablist" aria-label="Choose day">
        {DAYS.map((d, i) => (
          <button
            key={d}
            type="button"
            role="tab"
            className="day-tab"
            aria-selected={selectedDay === i + 1}
            onClick={() => onSelectDay(i + 1)}
          >
            {d}{i + 1 === todayDay ? ' · Today' : ''}
          </button>
        ))}
      </div>
      <div className="mobile-cards" role="tabpanel" aria-label={`${DAYS[selectedDay - 1]} schedule`}>
        {resolved[selectedDay - 1].map((p) => (
          <div className="mobile-card" key={p.periodNumber}>
            <div>
              <strong>{p.label}</strong>
              <div className={`cell-times ${p.enabled ? '' : 'is-muted'}`} style={{ marginBlockStart: 4 }}>{p.startTime}–{p.endTime}</div>
              <div className="row" style={{ gap: 6, marginBlockStart: 6 }}>
                {p.overridden && <span className="chip chip-override">Override</span>}
                {!p.enabled && <span className="chip chip-muted">Muted</span>}
              </div>
            </div>
            {actions(selectedDay, p, true)}
          </div>
        ))}
      </div>
    </div>
  )
}
