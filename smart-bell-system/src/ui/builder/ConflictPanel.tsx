import { AlertTriangle, ShieldCheck } from 'lucide-react'
import type { Conflict } from '../../lib/timetable'

interface Props {
  conflicts: Conflict[]
}

export function ConflictPanel({ conflicts }: Props) {
  const blocking = conflicts.filter((c) => c.severity === 'blocking')
  if (!conflicts.length) {
    return (
      <div className="banner banner-success builder-conflict-banner" role="status">
        <ShieldCheck size={16} aria-hidden="true" /> No scheduling conflicts detected.
      </div>
    )
  }
  return (
    <div className={`builder-conflicts ${blocking.length ? 'has-blocking' : ''}`} role="status">
      <div className="builder-conflicts-head">
        <AlertTriangle size={16} aria-hidden="true" />
        <strong>{blocking.length} blocking</strong> · {conflicts.length - blocking.length} warning{conflicts.length - blocking.length === 1 ? '' : 's'}
      </div>
      <ul>
        {conflicts.map((c, i) => (
          <li key={`${c.code}-${c.target.id || i}`} className={c.severity}>
            <span className="builder-conflict-code">{c.code.replaceAll('_', ' ')}</span>
            <span>{c.message}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
