import { Bell, CalendarClock, CheckCircle2, DoorOpen, Layers, Lock, LogIn, Repeat2, Users } from 'lucide-react'

interface Props {
  onSignIn: () => void
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const KPIS = [
  { label: 'Total periods', icon: CalendarClock },
  { label: 'Teachers', icon: Users },
  { label: 'Rooms', icon: DoorOpen },
  { label: 'Substitutions', icon: Repeat2 },
  { label: 'Published status', icon: CheckCircle2 },
]
const LEGENDS = [
  { label: 'Lecture', color: '#EAF7EE' },
  { label: 'Lab', color: '#EAF3FC' },
  { label: 'Activity', color: '#F1EAFB' },
  { label: 'Break', color: '#F3F4F6' },
  { label: 'Substitution', color: '#FCEBDD' },
]

export function DemoPage({ onSignIn }: Props) {
  return (
    <div className="animate-in">
      <div className="banner banner-warning demo-banner" role="status">
        <Lock size={18} aria-hidden="true" />
        <div className="demo-banner-copy">
          <strong>Demo preview — no data loaded</strong>
          <span>Sign in to load your timetable, add periods, and manage schedules.</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={onSignIn}>
          <LogIn size={16} aria-hidden="true" /> Sign in
        </button>
      </div>

      <div className="page-header">
        <div>
          <div className="eyebrow">Preview</div>
          <h1>Timetable</h1>
          <p className="subtitle">Sample layout with no schedule data. Any attempt to enter data requires sign-in.</p>
        </div>
      </div>

      <div className="stats demo-stats">
        {KPIS.map(({ label, icon: Icon }) => (
          <div className="stat" key={label}>
            <div className="stat-label"><Icon size={14} aria-hidden="true" /> {label}</div>
            <div className="stat-value">—</div>
            <div className="stat-hint">Sign in to view</div>
          </div>
        ))}
      </div>

      <div className="section">
        <div className="demo-toolbar">
          <div className="demo-tabs" aria-label="View mode">
            <span className="demo-tab is-active"><Layers size={15} aria-hidden="true" /> Timetable</span>
            <button type="button" className="demo-tab" onClick={onSignIn}>Table</button>
          </div>
          <div className="demo-legends">
            {LEGENDS.map(({ label, color }) => (
              <span className="demo-legend" key={label}>
                <span className="demo-legend-dot" style={{ backgroundColor: color }} aria-hidden="true" /> {label}
              </span>
            ))}
          </div>
        </div>

        <div className="table-wrap">
          <table className="schedule-table demo-grid">
            <thead>
              <tr>
                <th scope="col">Time</th>
                {DAYS.map((d) => <th scope="col" key={d}>{d}</th>)}
              </tr>
            </thead>
            <tbody>
              {[0, 1, 2].map((row) => (
                <tr key={row}>
                  <th scope="row" className="sticky-col tabular">—</th>
                  {DAYS.map((d) => (
                    <td key={d}>
                      <button type="button" className="demo-cell" onClick={onSignIn} aria-label={`Sign in to add a period on ${d}`}>
                        <Bell size={13} aria-hidden="true" /> Sign in to add
                      </button>
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="break-row">
                <th scope="row" className="sticky-col">Break</th>
                <td colSpan={DAYS.length}>
                  <button type="button" className="demo-cell demo-break" onClick={onSignIn}>Sign in to configure breaks</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div className="demo-summary">
        {['Teachers available', 'Rooms free', 'Conflicts'].map((label) => (
          <div className="demo-summary-card" key={label}>
            <span>{label}</span>
            <strong>—</strong>
          </div>
        ))}
      </div>
    </div>
  )
}
