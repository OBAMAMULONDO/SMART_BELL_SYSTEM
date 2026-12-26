import { useState } from 'react'
import { BuilderModal } from './BuilderModal'
import { DAY_NAMES, type TimetableDay } from '../../lib/timetable'

interface Props {
  days: TimetableDay[]
  onClose: () => void
  onSave: (days: TimetableDay[]) => void
}

export function DaysModal({ days, onClose, onSave }: Props) {
  const [selected, setSelected] = useState<number[]>(days.map((d) => d.dayOfWeek))
  const toggle = (d: number) => setSelected((prev) => prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort())

  return (
    <BuilderModal title="Customize Days" onClose={onClose} footer={
      <>
        <button type="button" className="btn btn-primary" disabled={!selected.length} onClick={() => onSave(selected.map((d) => ({ ...(days.find((x) => x.dayOfWeek === d) || { id: `day-${d}` }), dayOfWeek: d, label: DAY_NAMES[d - 1], enabled: true })))}>Save days</button>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </>
    }>
      <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>Choose which weekdays appear in this timetable.</p>
      <div className="builder-day-list">
        {DAY_NAMES.map((label, idx) => {
          const d = idx + 1
          return (
            <label className="builder-day-option" key={label}>
              <input type="checkbox" checked={selected.includes(d)} onChange={() => toggle(d)} />
              <span>{label}</span>
            </label>
          )
        })}
      </div>
      {!selected.length && <div className="banner banner-error">Select at least one weekday.</div>}
    </BuilderModal>
  )
}
