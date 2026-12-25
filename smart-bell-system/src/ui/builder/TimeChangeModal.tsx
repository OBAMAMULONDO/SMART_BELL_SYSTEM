import { useRef, useState } from 'react'
import Swal from 'sweetalert2'
import { AlertTriangle, CheckCircle2, Clock, X } from 'lucide-react'
import { api } from '../../lib/api'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import type { Conflict, Occurrence, Workspace } from '../../lib/scheduling'

interface Props {
  timetableId: string
  baseVersion: number
  ws: Workspace
  occurrence: Occurrence
  onClose: () => void
  onApplied: () => void
}

export function TimeChangeModal({ timetableId, baseVersion, ws, occurrence, onClose, onApplied }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, onClose, true)
  const [startTime, setStartTime] = useState(occurrence.startTime || ws.periods.find((p) => p.id === occurrence.startPeriodId)?.startTime || '')
  const [endTime, setEndTime] = useState(occurrence.endTime || ws.periods.find((p) => p.id === occurrence.startPeriodId)?.endTime || '')
  const [preview, setPreview] = useState<{ conflicts: Conflict[]; blocking: Conflict[]; changes: { before?: { startTime?: string; endTime?: string }; after?: { startTime?: string; endTime?: string } }[] } | null>(null)
  const [error, setError] = useState('')

  const previewChange = async () => {
    setError('')
    try {
      const res = await api.previewTimeChange(timetableId, { occurrenceId: occurrence.id, newStartTime: startTime, newEndTime: endTime, expectedVersion: baseVersion })
      setPreview((res.preview || {}) as typeof preview)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  const applyChange = async () => {
    const ok = await Swal.fire({ title: 'Apply explicit time change?', text: 'This updates the occurrence’s actual bell time and all affected placements.', icon: 'question', showCancelButton: true, confirmButtonText: 'Apply' })
    if (!ok.isConfirmed) return
    try {
      await api.previewTimeChange(timetableId, { occurrenceId: occurrence.id, newStartTime: startTime, newEndTime: endTime, expectedVersion: baseVersion, confirm: true })
      onApplied()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit scheduled time">
      <div className="modal-card sched-modal" ref={ref}>
        <div className="modal-head"><div><div className="eyebrow">Explicit time change</div><h2>Edit scheduled bell time</h2></div><button type="button" className="btn-icon" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
        <div className="modal-body">
          <p className="builder-meta"><Clock size={14} aria-hidden="true" /> Current: {occurrence.startTime || '—'}–{occurrence.endTime || '—'}. Drag-and-drop never changes actual times; use this editor to preview and confirm an intentional time change.</p>
          <div className="sched-field-row">
            <label className="sched-field"><span>New start (HH:MM)</span><input className="input" value={startTime} onChange={(e) => setStartTime(e.target.value)} /></label>
            <label className="sched-field"><span>New end (HH:MM)</span><input className="input" value={endTime} onChange={(e) => setEndTime(e.target.value)} /></label>
          </div>
          {error && <div className="banner banner-error" role="alert"><AlertTriangle size={15} /> {error}</div>}
          {preview && (
            <div className={`banner ${preview.blocking?.length ? 'banner-error' : 'banner-success'}`} role="status">
              {preview.blocking?.length ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />}
              <div>
                <strong>{preview.blocking?.length ? `${preview.blocking.length} blocking conflict(s)` : 'No blocking conflicts'}</strong>
                <ul>{(preview.conflicts || []).map((c, i) => <li key={i}><code>{c.code}</code> {c.message}</li>)}</ul>
                <div>{(preview.changes || []).map((c, i) => <div key={i}>{String(c.before?.startTime)}–{String(c.before?.endTime)} → {String(c.after?.startTime)}–{String(c.after?.endTime)}</div>)}</div>
              </div>
            </div>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => void previewChange()}>Preview impact</button>
          <button type="button" className="btn btn-primary" disabled={!preview || !!preview.blocking?.length} onClick={() => void applyChange()}>Confirm time change</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
