import { useRef, useState } from 'react'
import { Check, PauseCircle, X } from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'

interface Props {
  duration: number
  autoAdjust: boolean
  onSave: (duration: number, autoAdjust: boolean) => void
  onClose: () => void
}

export function BreakPopover({ duration, autoAdjust, onSave, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [mins, setMins] = useState(String(duration))
  const [auto, setAuto] = useState(autoAdjust)
  const [error, setError] = useState('')
  useFocusTrap(ref, onClose)

  const submit = () => {
    const value = mins.trim().replace(/\+$/, '')
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1 || (n > 60 && !mins.trim().endsWith('+'))) {
      setError('Enter 1 to 60, or 60+ minutes')
      return
    }
    onSave(Math.max(1, n), auto)
  }

  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="dialog break-popover" ref={ref} role="dialog" aria-modal="true" aria-labelledby="break-title">
        <div className="dialog-head">
          <div className="row" style={{ gap: 8 }}><PauseCircle size={18} aria-hidden="true" /><h3 id="break-title">Edit Break Duration</h3></div>
          <button type="button" className="btn-icon" aria-label="Close break settings" onClick={onClose}><X size={16} aria-hidden="true" /></button>
        </div>
        <div className="dialog-body">
          <div className="field">
            <label htmlFor="break-mins">Duration (min)</label>
            <input id="break-mins" className="input" value={mins} aria-invalid={!!error} onChange={(e) => { setMins(e.target.value); setError('') }} onKeyDown={(e) => { if (e.key === 'Enter') submit() }} />
            {error && <span className="banner banner-error">{error}</span>}
            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>1 to 60+ min</span>
          </div>
          <label className="row" style={{ gap: 8, fontSize: '0.875rem', marginBlockStart: 12 }}>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            Auto-adjust following periods
          </label>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn btn-primary" onClick={submit}><Check size={15} aria-hidden="true" /> Save break</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
