import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { BuilderModal } from './BuilderModal'
import { fromMinutes, toMinutes, type TimetableBreak, type TimetablePeriod } from '../../lib/timetable'

interface Props {
  breakItem: TimetableBreak | null
  periods: TimetablePeriod[]
  defaultStart: string
  onClose: () => void
  onSave: (item: TimetableBreak) => void
  onDelete?: (item: TimetableBreak) => void
}

export function BreakModal({ breakItem, periods, defaultStart, onClose, onSave, onDelete }: Props) {
  const [title, setTitle] = useState(breakItem?.title || 'Morning Break')
  const [afterPeriodId, setAfterPeriodId] = useState<string>(breakItem?.afterPeriodId || '')
  const [startTime, setStartTime] = useState(breakItem?.startTime || defaultStart)
  const [duration, setDuration] = useState(String(breakItem?.durationMinutes || 15))
  const [autoAdjust, setAutoAdjust] = useState(breakItem?.autoAdjust !== false)
  const [error, setError] = useState<string | null>(null)

  const mins = Number(duration)
  const end = toMinutes(startTime) !== null && Number.isInteger(mins) && mins > 0
    ? fromMinutes((toMinutes(startTime) as number) + mins)
    : '—'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!title.trim()) { setError('Enter a break title'); return }
    if (!Number.isInteger(mins) || mins < 1) { setError('Duration must be a positive whole number of minutes'); return }
    if (toMinutes(startTime) === null) { setError('Enter a valid start time'); return }
    onSave({
      id: breakItem?.id || `break-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`,
      title: title.trim(),
      afterPeriodId: afterPeriodId || null,
      startTime,
      endTime: end,
      durationMinutes: mins,
      autoAdjust,
    })
  }

  return (
    <BuilderModal title={breakItem ? 'Edit Break' : 'Add Break'} onClose={onClose} footer={
      <>
        <button type="submit" form="break-form" className="btn btn-primary">{breakItem ? 'Save break' : 'Add break'}</button>
        {breakItem && onDelete && <button type="button" className="btn btn-danger" onClick={() => onDelete(breakItem)}><Trash2 size={15} aria-hidden="true" /> Delete</button>}
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </>
    }>
      <form id="break-form" className="dialog-body" onSubmit={submit}>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="break-title">Break title</label>
          <input id="break-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning Break" required />
        </div>
        <div className="field">
          <label htmlFor="break-after">Position</label>
          <select id="break-after" className="input" value={afterPeriodId} onChange={(e) => setAfterPeriodId(e.target.value)}>
            <option value="">Before the first period</option>
            {periods.map((p) => <option key={p.id} value={p.id}>After {p.name}</option>)}
          </select>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="break-duration">Duration (minutes)</label>
            <input id="break-duration" className="input" type="number" min={1} step={1} value={duration} onChange={(e) => setDuration(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="break-start">Start time</label>
            <input id="break-start" className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
          </div>
        </div>
        <div className="builder-calc-line">Calculated end time: <strong>{end}</strong></div>
        <label className="row builder-switch">
          <input type="checkbox" checked={autoAdjust} onChange={(e) => setAutoAdjust(e.target.checked)} />
          Auto-adjust following periods
        </label>
      </form>
    </BuilderModal>
  )
}
