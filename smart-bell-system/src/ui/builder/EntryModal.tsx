import { useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { BuilderModal } from './BuilderModal'
import { CATEGORY_COLORS, type TimetableDay, type TimetableEntry, type TimetablePeriod } from '../../lib/timetable'

interface Props {
  entry: TimetableEntry | null
  days: TimetableDay[]
  periods: TimetablePeriod[]
  defaultDayId: string
  defaultPeriodId: string
  onClose: () => void
  onSave: (entry: TimetableEntry) => void
  onDelete?: (entry: TimetableEntry) => void
}

export function EntryModal({ entry, days, periods, defaultDayId, defaultPeriodId, onClose, onSave, onDelete }: Props) {
  const [title, setTitle] = useState(entry?.title || '')
  const [description, setDescription] = useState(entry?.description || '')
  const [dayId, setDayId] = useState(entry?.dayId || defaultDayId)
  const [periodId, setPeriodId] = useState(entry?.periodId || defaultPeriodId)
  const [category, setCategory] = useState(entry?.category || 'Lecture')
  const [customColor, setCustomColor] = useState(entry?.color || '')
  const [enabled, setEnabled] = useState(entry?.enabled !== false)
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!title.trim()) { setError('Enter an activity title'); return }
    onSave({
      id: entry?.id || `entry-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`,
      title: title.trim(),
      description: description.trim(),
      dayId,
      periodId,
      category,
      color: customColor,
      enabled,
    })
  }

  return (
    <BuilderModal title={entry ? 'Edit Timetable Entry' : 'Add Timetable Entry'} onClose={onClose} footer={
      <>
        <button type="submit" form="entry-form" className="btn btn-primary">{entry ? 'Save entry' : 'Add entry'}</button>
        {entry && onDelete && <button type="button" className="btn btn-danger" onClick={() => onDelete(entry)}><Trash2 size={15} aria-hidden="true" /> Delete</button>}
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </>
    }>
      <form id="entry-form" className="dialog-body" onSubmit={submit}>
        {error && <div className="banner banner-error" role="alert">{error}</div>}
        <div className="field">
          <label htmlFor="entry-title">Activity / period title</label>
          <input id="entry-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning Assembly" required />
        </div>
        <div className="field">
          <label htmlFor="entry-desc">Description (optional)</label>
          <input id="entry-desc" className="input" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Notes or activity details" />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="entry-day">Day</label>
            <select id="entry-day" className="input" value={dayId} onChange={(e) => setDayId(e.target.value)}>
              {days.filter((d) => d.enabled !== false).map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="entry-period">Period</label>
            <select id="entry-period" className="input" value={periodId} onChange={(e) => setPeriodId(e.target.value)}>
              {periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="entry-category">Category</label>
            <select id="entry-category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.keys(CATEGORY_COLORS).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="entry-color">Custom color (optional)</label>
            <input id="entry-color" className="input" type="color" value={customColor || CATEGORY_COLORS[category]?.bg || '#EAF7EE'} onChange={(e) => setCustomColor(e.target.value)} />
          </div>
        </div>
        <label className="row builder-switch">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Entry enabled
        </label>
      </form>
    </BuilderModal>
  )
}
