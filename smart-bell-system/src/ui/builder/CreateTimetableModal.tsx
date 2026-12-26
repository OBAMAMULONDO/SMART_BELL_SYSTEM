import { useState, type FormEvent } from 'react'
import { BuilderModal } from './BuilderModal'
import { DAY_NAMES, MODE_LABELS, type TimetableMode } from '../../lib/timetable'

export interface CreateTimetableInput {
  name: string
  description: string
  academicPeriod: string
  mode: TimetableMode
  days: number[]
  startTime: string
  endTime: string
  autoCalculate: boolean
}

interface Props {
  initialMode?: TimetableMode
  onClose: () => void
  onCreate: (input: CreateTimetableInput) => Promise<void>
}

export function CreateTimetableModal({ initialMode = 'no-mode', onClose, onCreate }: Props) {
  // const [name, setName] = useState(MODE_LABELS[initialMode])
  const [name ,setName] = useState('Whole School Timetable');
  const [description, setDescription] = useState('')
  const [academicPeriod, setAcademicPeriod] = useState('')
  const [mode, setMode] = useState<TimetableMode>(initialMode)
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6])
  const [startTime, setStartTime] = useState('07:00')
  const [endTime, setEndTime] = useState('17:00')
  const [autoCalculate, setAutoCalculate] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleDay = (d: number) => setDays((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort())

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) { setError('Enter a timetable name'); return }
    if (!days.length) { setError('Select at least one weekday'); return }
    setBusy(true)
    try {
      await onCreate({ name: name.trim(), description: description.trim(), academicPeriod: academicPeriod.trim(), mode, days, startTime, endTime, autoCalculate })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create timetable')
    } finally { setBusy(false) }
  }

  return (
    <BuilderModal title="Create New Timetable" onClose={onClose} footer={
      <>
        <button type="submit" form="create-tt-form" className="btn btn-primary" disabled={busy}>{busy ? 'Creating...' : 'Create Timetable'}</button>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </>
    }>
      <form id="create-tt-form" className="dialog-body" onSubmit={(e) => void submit(e)}>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <div className="field" id='timetable-name-modal'>
          <label htmlFor="tt-name">Timetable name</label>
          <input id="tt-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Regular Weekly Schedule" required />
        </div>
        <div className="field-row">
          <div className="field" id='modes-year-modal'>
            <label htmlFor="tt-mode">Schedule mode</label>
            <select id="tt-mode" className="input mode-year-class" value={mode} onChange={(e) => setMode(e.target.value as TimetableMode)}>
              {Object.entries(MODE_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          <div className="field id" id='modes-period-modal'>
            <label htmlFor="tt-period">Academic year / period</label>
            <input id="tt-period" className="input" value={academicPeriod} onChange={(e) => setAcademicPeriod(e.target.value)} placeholder="2026 Term 1" />
          </div>
        </div>
        <div className="field" id='modes-description-period'>
          <label htmlFor="tt-desc">Description (optional)</label>
          <input id="tt-desc" className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Weekly bell schedule" />
        </div>
        <div className="field" id='modes-weekdays-period'>
          <label>Applicable weekdays</label>
          <div className="builder-day-picker">
            {DAY_NAMES.map((label, idx) => {
              const d = idx + 1
              return (
                <button key={label} type="button" className={`day-chip ${days.includes(d) ? 'is-selected' : ''}`} aria-pressed={days.includes(d)} onClick={() => toggleDay(d)}>
                  {label.slice(0, 3)}
                </button>
              )
            })}
          </div>
        </div>
        <div className="field-row" id='modes-start-end-period'>
          <div className="field">
            <label htmlFor="tt-start">Default start time</label>
            <input id="tt-start" className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="tt-end">Configured end time</label>
            <input id="tt-end" className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
          </div>
        </div>
        <label className="row builder-switch" id='modes-auto-calc-period'>
          <input type="checkbox" checked={autoCalculate} onChange={(e) => setAutoCalculate(e.target.checked)} />
          Enable automatic time calculation
        </label>
      </form>
    </BuilderModal>
  )
}
