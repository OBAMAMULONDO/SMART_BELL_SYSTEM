import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import type { AvailabilityRow, Conflict, Progress } from '../../lib/scheduling'

interface Props {
  progress: Progress
  conflicts: Conflict[]
  availability: AvailabilityRow[] | null
  teacherLabel: string
}

export function BottomInfo({ progress, conflicts, availability, teacherLabel }: Props) {
  const [tab, setTab] = useState<'progress' | 'conflicts' | 'availability'>('progress')
  const blocking = conflicts.filter((c) => c.severity === 'blocking')
  return (
    <section className="sched-bottom" aria-label="Timetable information" data-tour="validation-panel">
      <div className="sched-bottom-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'progress'} className={`pill ${tab === 'progress' ? 'is-active' : ''}`} onClick={() => setTab('progress')}>Progress · {progress.totalScheduled}/{progress.totalRequired}</button>
        <button data-tour="validation-tab" type="button" role="tab" aria-selected={tab === 'conflicts'} className={`pill ${tab === 'conflicts' ? 'is-active' : ''}`} onClick={() => setTab('conflicts')}>Validation · {conflicts.length}{blocking.length ? ` (${blocking.length} blocking)` : ''}</button>
        <button type="button" role="tab" aria-selected={tab === 'availability'} className={`pill ${tab === 'availability' ? 'is-active' : ''}`} onClick={() => setTab('availability')}>Availability{teacherLabel ? ` · ${teacherLabel}` : ''}</button>
      </div>
      <div className="sched-bottom-body">
        {tab === 'progress' && (
          <div className="sched-progress-grid">
            <div className="sched-progress-total">
              <strong>{progress.percent}%</strong>
              <span>{progress.totalScheduled} of {progress.totalRequired} required periods scheduled</span>
              <div className="sched-progress-track"><div className="sched-progress-fill" style={{ width: `${progress.percent}%`, background: '#059669' }} /></div>
            </div>
            <div className="sched-progress-rows">
              {progress.activities.slice(0, 8).map((a) => (
                <div key={a.id} className="sched-progress-item">
                  <span className="sched-progress-name" style={{ borderInlineStartColor: a.color }}>{a.name}</span>
                  <span className="tabular">{a.scheduled}/{a.required}</span>
                  <div className="sched-progress-track"><div className="sched-progress-fill" style={{ width: `${a.percent}%`, background: a.color }} /></div>
                </div>
              ))}
              {progress.activities.length === 0 && <div className="sched-empty">No activities configured yet.</div>}
            </div>
          </div>
        )}
        {tab === 'conflicts' && (
          conflicts.length === 0 ? <div className="sched-empty">No conflicts detected. All saved occurrences satisfy fundamental constraints.</div> :
            <ul className="sched-bottom-conflicts">
              {conflicts.map((c, i) => (
                <li key={i} className={c.severity}><TriangleAlert size={14} aria-hidden="true" /><code>{c.code}</code><span>{c.message}</span></li>
              ))}
            </ul>
        )}
        {tab === 'availability' && (
          availability ? (
            <div className="sched-availability">
              <div className="eyebrow">Weekly availability · {teacherLabel}</div>
              <div className="sched-availability-grid">
                {availability.map((row) => (
                  <div key={row.dayId} className="sched-availability-row">
                    <strong>{row.label}</strong>
                    <div className="sched-availability-slots">
                      {row.slots.map((s) => (
                        <div key={s.periodId} className={`sched-availability-cell is-${s.status}`} title={s.activityName ? `${s.activityName}` : s.status}>
                          <span>{s.periodName}</span>
                          <small>{s.activityName || s.status}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : <div className="sched-empty">Select a teacher perspective in the toolbar to view a weekly availability matrix.</div>
        )}
      </div>
    </section>
  )
}
