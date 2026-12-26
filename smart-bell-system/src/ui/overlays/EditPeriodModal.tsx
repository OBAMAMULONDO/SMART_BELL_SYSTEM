import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { DAYS, HOURS } from '../../lib/schedule'

interface Props {
  day: number
  periodNumber: number
  startTime: string
  endTime: string
  onClose: () => void
  onSave: (start: string, end: string, scope: 'day' | 'all') => Promise<string | null>
  onReset: () => Promise<void>
}

export function EditPeriodModal({ day, periodNumber, startTime, endTime, onClose, onSave, onReset }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState(startTime)
  const [end, setEnd] = useState(endTime)
  const [scope, setScope] = useState<'day' | 'all'>('day')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useFocusTrap(ref, onClose)

  const submit = async () => {
    if (!HOURS.test(start) || !HOURS.test(end) || start >= end) {
      setError('Enter valid HH:MM times with start before end')
      return
    }
    setBusy(true)
    setError(null)
    const err = await onSave(start, end, scope)
    setBusy(false)
    if (err) setError(err)
  }

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog" ref={ref} role="dialog" aria-modal="true" aria-labelledby="edit-title">
        <div className="dialog-head">
          <div>
            <h3 id="edit-title">Edit Chamber {periodNumber}</h3>
            <p className="subtitle" style={{ color: 'var(--color-text-secondary)', fontSize: '0.8125rem', marginBlockStart: 4 }}>{DAYS[day - 1]} · scope of change</p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close dialog" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="dialog-body">
          <div className="banner banner-warning" role="note">Choose whether this change applies to {DAYS[day - 1]} only or to all days (Mon–Sun).</div>
          <div className="scope-options" role="group" aria-label="Apply scope">
            <button type="button" className="scope-option" aria-pressed={scope === 'day'} onClick={() => setScope('day')}>
              <strong>This day only</strong><span>Creates a {DAYS[day - 1]} override</span>
            </button>
            <button type="button" className="scope-option" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
              <strong>All days</strong><span>Updates Monday default template</span>
            </button>
          </div>
          <div className="field-row">
            <div className="field">
              <label htmlFor="edit-start">Start time</label>
              <input id="edit-start" className="input tabular" inputMode="numeric" value={start} aria-invalid={!!error} aria-describedby={error ? 'edit-error' : undefined} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="edit-end">End time</label>
              <input id="edit-end" className="input tabular" inputMode="numeric" value={end} aria-invalid={!!error} aria-describedby={error ? 'edit-error' : undefined} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          {error && <div id="edit-error" className="banner banner-error" role="alert">{error}</div>}
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>{busy ? 'Saving...' : 'Save change'}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => void onReset().then(onClose)}>Reset to default</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
