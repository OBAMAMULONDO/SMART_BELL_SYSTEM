import type { ReactNode } from 'react'
import { Bell, CalendarClock, Compass, LayoutDashboard, LogIn, Plug, Activity } from 'lucide-react'

export type Route = 'demo' | 'dashboard' | 'builder' | 'status' | 'settings' | 'login' | '404'

interface Props {
  route: Route
  navigate: (route: Route) => void
  onTour: () => void
  children: ReactNode
}

const NAV: { route: Route; label: string; icon: typeof Bell }[] = [
  { route: 'builder', label: 'Timetable Builder', icon: CalendarClock },
  { route: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: 'status', label: 'Device status', icon: Activity },
  { route: 'settings', label: 'Settings', icon: Plug },
]

export function AppShell({ route, navigate, onTour, children }: Props) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate('dashboard') }}>
            <span className="brand-mark" aria-hidden="true"><Bell size={20} strokeWidth={2} /></span>
            <span>
              <span className="brand-name">Smart Bell System</span>
              <span className="brand-sub">Rwanda school timetable &amp; relay control</span>
            </span>
          </a>
          <nav className="nav" aria-label="Primary navigation">
            {NAV.map(({ route: r, label, icon: Icon }) => (
              <button
                key={r}
                type="button"
                className="nav-link"
                aria-current={route === r ? 'page' : undefined}
                onClick={() => navigate(r)}
              >
                <Icon size={16} strokeWidth={2} aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>
          <div className="topbar-actions">
            <button type="button" className="btn" onClick={onTour}>
              <Compass size={16} strokeWidth={2} aria-hidden="true" /> Guided tour
            </button>
            <button type="button" className="btn btn-primary" onClick={() => navigate('login')}>
              <LogIn size={16} strokeWidth={2} aria-hidden="true" /> Sign in
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" className="page" tabIndex={-1}>{children}</main>
    </div>
  )
}
