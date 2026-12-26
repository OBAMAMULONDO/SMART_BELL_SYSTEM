import { Pencil, Plus, Trash2 } from 'lucide-react'
import { BuilderModal } from './BuilderModal'
import type { TimetablePeriod } from '../../lib/timetable'

interface Props {
  periods: TimetablePeriod[]
  onClose: () => void
  onAdd: () => void
  onEdit: (period: TimetablePeriod) => void
  onToggle: (period: TimetablePeriod) => void
  onDelete: (period: TimetablePeriod) => void
}

export function PeriodsManagerModal({ periods, onClose, onAdd, onEdit, onToggle, onDelete }: Props) {
  return (
    <BuilderModal title="Customize Periods" onClose={onClose} wide footer={
      <>
        <button type="button" className="btn btn-primary" onClick={onAdd}><Plus size={15} aria-hidden="true" /> Create Period</button>
        <button type="button" className="btn" onClick={onClose}>Done</button>
      </>
    }>
      <div className="table-wrap">
        <table className="schedule-table" style={{ minWidth: 0 }}>
          <thead><tr><th scope="col">Period</th><th scope="col">Start</th><th scope="col">End</th><th scope="col">Duration</th><th scope="col">Enabled</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.id}>
                <th scope="row" className="sticky-col">{p.name}</th>
                <td className="tabular">{p.startTime}</td>
                <td className="tabular">{p.endTime}</td>
                <td className="tabular">{p.durationMinutes} min</td>
                <td><input type="checkbox" checked={p.enabled !== false} aria-label={`Enable ${p.name}`} onChange={() => onToggle(p)} /></td>
                <td>
                  <div className="row" style={{ gap: 4 }}>
                    <button type="button" className="btn-icon builder-small-btn" aria-label={`Edit ${p.name}`} onClick={() => onEdit(p)}><Pencil size={13} aria-hidden="true" /></button>
                    <button type="button" className="btn-icon builder-small-btn" aria-label={`Delete ${p.name}`} onClick={() => onDelete(p)}><Trash2 size={13} aria-hidden="true" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!periods.length && <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>No periods configured yet.</p>}
    </BuilderModal>
  )
}
