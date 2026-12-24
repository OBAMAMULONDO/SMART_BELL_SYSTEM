import { Activity, Clock, Radio, ShieldCheck } from 'lucide-react'
import { minutesUntil } from '../../hooks/useRwandaClock'

interface Props {
  status: Record<string, unknown> | null
  clock: { time: string; date: string; hhmm: string }
}

export function StatusPage({ status, clock }: Props) {
  const nextBell = typeof status?.nextBell === 'string' ? status.nextBell : null
  const countdown = nextBell ? minutesUntil(nextBell, clock.hhmm) : null
  return (
    <>
      <div className="page-header animate-in">
        <div><p className="eyebrow">Hardware</p><h1>Device status</h1><p className="subtitle">ESP32 + DS3231 RTC relay controller and next scheduled bell.</p></div>
        <span className="chip chip-success"><Radio size={13} aria-hidden="true" /> Africa/Kigali (CAT, UTC+2)</span>
      </div>
      <section className="section animate-in" aria-labelledby="next-bell">
        <div className="row space">
          <div><h2 id="next-bell">Next scheduled bell</h2><p className="subtitle">Computed from today's active, unmuted periods.</p></div>
          <div style={{ textAlign: 'end' }}>
            <div className="stat-value" style={{ marginTop: 0 }}>{nextBell || '—'}</div>
            <div className="muted">{countdown != null ? `in ${countdown} min` : 'No further bells queued'}</div>
          </div>
        </div>
      </section>
      <section className="section animate-in" aria-labelledby="device-meta">
        <h2 id="device-meta" style={{ marginBottom: 16 }}>Controller details</h2>
        <dl className="meta-list">
          <div className="meta-item"><dt><Activity size={13} aria-hidden="true" /> Controller ID</dt><dd>{String(status?.controllerId || 'unknown')}</dd></div>
          <div className="meta-item"><dt>Firmware</dt><dd>{String(status?.firmwareVersion || '-')}</dd></div>
          <div className="meta-item"><dt>Database mode</dt><dd>{String(status?.dbMode || '-')}</dd></div>
          <div className="meta-item"><dt><ShieldCheck size={13} aria-hidden="true" /> RTC sync</dt><dd>{String(status?.rtcSync ?? 'unknown')}</dd></div>
          <div className="meta-item"><dt>Master power</dt><dd>{String(status?.masterEnabled ?? 'unknown')}</dd></div>
          <div className="meta-item"><dt><Clock size={13} aria-hidden="true" /> Rwanda clock</dt><dd className="tabular">{clock.time} · {clock.date}</dd></div>
        </dl>
      </section>
    </>
  )
}
