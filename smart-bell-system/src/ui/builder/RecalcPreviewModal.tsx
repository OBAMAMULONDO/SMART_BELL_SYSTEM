import { BuilderModal } from './BuilderModal'
import type { CalculationChange } from '../../lib/timetable'

interface Props {
  changes: CalculationChange[]
  onApply: () => void
  onCancel: () => void
}

export function RecalcPreviewModal({ changes, onApply, onCancel }: Props) {
  return (
    <BuilderModal title="Preview Recalculated Times" onClose={onCancel} wide footer={
      <>
        <button type="button" className="btn btn-primary" onClick={onApply}>Apply recalculated times</button>
        <button type="button" className="btn" onClick={onCancel}>Keep previous times</button>
      </>
    }>
      <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>Automatic calculation will update the following times while preserving configured durations:</p>
      <div className="table-wrap">
        <table className="schedule-table" style={{ minWidth: 0 }}>
          <thead><tr><th scope="col">Item</th><th scope="col">Before</th><th scope="col">After</th></tr></thead>
          <tbody>
            {changes.map((c) => (
              <tr key={`${c.type}:${c.id}`}>
                <th scope="row" className="sticky-col">{c.name}</th>
                <td className="tabular">{c.before || '—'}</td>
                <td className="tabular">{c.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </BuilderModal>
  )
}
