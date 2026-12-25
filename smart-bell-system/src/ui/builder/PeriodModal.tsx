import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { BuilderModal } from './BuilderModal'
import { durationBetween, fromMinutes, toMinutes, type TimetablePeriod } from '../../lib/timetable'

interface Props {
  period: TimetablePeriod | null
  defaultStart: string
  onClose: () => void
  onSave: (period: TimetablePeriod) => void
  onDelete?: (period: TimetablePeriod) => void
}

export function PeriodModal({ period, defaultStart, onClose, onSave, onDelete }: Props) {
  const [name, setName] = useState(period?.name || 'Period')
  const [startTime, setStartTime] = useState(period?.startTime || defaultStart)
  const [endTime, setEndTime] = useState(period?.endTime || fromMinutes((toMinutes(defaultStart) ?? 420) + 40))
  const [duration, setDuration] = useState(String(period?.durationMinutes || durationBetween(period?.startTime || defaultStart, period?.endTime || fromMinutes((toMinutes(defaultStart) ?? 420) + 40))))
  const [enabled, setEnabled] = useState(period?.enabled !== false)
  const [error, setError] = useState<string | null>(null)

  const changeStart = (v: string) => {
    setStartTime(v)
    const d = durationBetween(v, endTime)
    if (d > 0) setDuration(String(d))
  }
  const changeEnd = (v: string) => {
    setEndTime(v)
    const d = durationBetween(startTime, v)
    if (d > 0) setDuration(String(d))
  }
  const changeDuration = (v: string) => {
    setDuration(v)
    const mins = Number(v)
    const s = toMinutes(startTime)
    if (Number.isInteger(mins) && mins > 0 && s !== null) setEndTime(fromMinutes(s + mins))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const mins = Number(duration)
    if (!name.trim()) { setError('Enter a period name'); return }
    if (toMinutes(startTime) === null || toMinutes(endTime) === null) { setError('Enter valid start and end times'); return }
    if (!Number.isInteger(mins) || mins < 1) { setError('Duration must be a positive whole number of minutes'); return }
    if (endTime <= startTime) { setError('End time must be after start time'); return }
    onSave({
      id: period?.id || `period-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`,
      name: name.trim(),
      startTime,
      endTime,
      durationMinutes: mins,
      enabled,
      order: period?.order ?? 0,
    })
  }

  return (
    <BuilderModal title={period ? 'Edit Period' : 'Create Period'} onClose={onClose} footer={
      <>
        <button type="submit" form="period-form" className="btn btn-primary">{period ? 'Save period' : 'Add period'}</button>
        {period && onDelete && <button type="button" className="btn btn-danger" onClick={() => onDelete(period)}><Trash2 size={15} aria-hidden="true" /> Delete</button>}
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </>
    }>
      <form id="period-form" className="dialog-body" onSubmit={submit}>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="period-name">Period name</label>
          <input id="period-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Period 1" required />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="period-start">Start time</label>
            <input id="period-start" className="input" type="time" value={startTime} onChange={(e) => changeStart(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="period-end">End time</label>
            <input id="period-end" className="input" type="time" value={endTime} onChange={(e) => changeEnd(e.target.value)} required />
          </div>
        </div>
        <div className="field">
          <label htmlFor="period-duration">Duration (minutes)</label>
          <input id="period-duration" className="input" type="number" min={1} step={1} value={duration} onChange={(e) => changeDuration(e.target.value)} required />
        </div>
        <label className="row builder-switch">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Period enabled
        </label>
      </form>
    </BuilderModal>
  )
}
