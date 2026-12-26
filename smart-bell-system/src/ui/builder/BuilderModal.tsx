import { useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}

export function BuilderModal({ title, onClose, children, footer, wide }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, onClose, true)
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`dialog builder-dialog ${wide ? 'is-wide' : ''}`} ref={ref} role="dialog" aria-modal="true" aria-label={title}>
        <div className="dialog-head">
          <h3>{title}</h3>
          <button type="button" className="btn-icon" aria-label="Close dialog" onClick={onClose}><X size={16} aria-hidden="true" /></button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  )
}
