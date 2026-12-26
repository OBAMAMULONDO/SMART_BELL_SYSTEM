import { useEffect, useState, type ReactNode } from 'react'
import {
  Activity,
  Bell,
  CalendarClock,
  CalendarDays,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeft,
  PanelLeftClose,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react'
import type { Route } from './AppShell'
import { ThemeToggle } from './ThemeToggle'

interface Props {
  route: Route
  navigate: (route: Route) => void
  onTour: () => void
  onAskHelp: () => void
  dark: boolean
  onThemeToggle: () => void
  userName?: string
  onSignOut?: () => void
  children: ReactNode
}

const navItems: { id: Route; label: string; icon: typeof Bell }[] = [
  { id: 'builder', label: 'Timetable Builder', icon: CalendarDays },
  { id: 'dashboard', label: 'Bell Schedule', icon: CalendarClock },
  { id: 'status', label: 'Bell Rules & Status', icon: Bell },
  { id: 'settings', label: 'External Tools', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Sliders },
]

const secondaryNav: { id: Route; label: string; icon: typeof Bell }[] = [
  { id: 'dashboard', label: 'Excel Import', icon: FileSpreadsheet },
  { id: 'status', label: 'Device status', icon: Activity },
]

export function SidebarLayout({ route, navigate, onTour, onAskHelp, dark, onThemeToggle, userName, onSignOut, children }: Props) {
  const [isPinned, setIsPinned] = useState(() => localStorage.getItem('sb_sidebar_pinned') === '1')
  const [isHovered, setIsHovered] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const activeId = route

  useEffect(() => {
    localStorage.setItem('sb_sidebar_pinned', isPinned ? '1' : '0')
  }, [isPinned])

  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  const isExpanded = isPinned || isHovered

  const go = (id: Route) => { setMobileOpen(false); navigate(id) }

  const renderNav = (onSelect?: () => void) => (
    <>
      <div className="sidebar-group-label" aria-hidden="true"><span>Manage</span></div>
      <nav className="sidebar-nav" aria-label="Primary navigation" data-tour="nav-primary">
        {navItems.map(({ id, label, icon: Icon }, i) => {
          const active = activeId === id && i === navItems.findIndex((n) => n.id === activeId)
              return (
                <button
                  key={`${id}-${label}`}
                  type="button"
                  data-tour={`nav-${id}-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`}
                  className={`sidebar-link ${active ? 'is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                  title={!isExpanded ? label : undefined}
                  onClick={() => { go(id); onSelect?.() }}
                >
              <Icon className="sidebar-icon" size={19} strokeWidth={2} aria-hidden="true" />
              <span className={`sidebar-label ${isExpanded ? 'is-visible' : ''}`}>{label}</span>
            </button>
          )
        })}
      </nav>
      <div className="sidebar-group-label" aria-hidden="true"><span>System</span></div>
      <nav className="sidebar-nav" aria-label="Secondary navigation" data-tour="nav-secondary">
        {secondaryNav.map(({ id, label, icon: Icon }) => (
          <button
            key={label}
            type="button"
            data-tour={`nav-${id}-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`}
            className={`sidebar-link ${activeId === id ? 'is-active' : ''}`}
            aria-current={activeId === id ? 'page' : undefined}
            title={!isExpanded ? label : undefined}
            onClick={() => { go(id); onSelect?.() }}
          >
            <Icon className="sidebar-icon" size={19} strokeWidth={2} aria-hidden="true" />
            <span className={`sidebar-label ${isExpanded ? 'is-visible' : ''}`}>{label}</span>
          </button>
        ))}
      </nav>
    </>
  )

  return (
    <div className="app-shell sidebar-layout">
      <a className="skip-link" href="#main-content">Skip to content</a>

      {mobileOpen && (
        <div className="sidebar-mobile-backdrop" onMouseDown={() => setMobileOpen(false)}>
          <aside className="sidebar-mobile-panel" role="dialog" aria-modal="true" aria-label="Navigation" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sidebar-head">
              <span className="sidebar-brand"><span className="brand-mark" aria-hidden="true"><Bell size={20} strokeWidth={2} /></span><span className="sidebar-label is-visible">Smart Bell</span></span>
              <button type="button" className="btn-icon" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X size={18} aria-hidden="true" /></button>
            </div>
            {renderNav(() => setMobileOpen(false))}
            <div className="sidebar-foot">
              <button type="button" className="sidebar-link" onClick={() => { setMobileOpen(false); onAskHelp() }}><Sparkles className="sidebar-icon" size={19} aria-hidden="true" /><span className="sidebar-label is-visible">Ask For Help</span></button>
              {userName && onSignOut ? (
                <button type="button" className="sidebar-link" onClick={() => { setMobileOpen(false); onSignOut() }}><LogOut className="sidebar-icon" size={19} aria-hidden="true" /><span className="sidebar-label is-visible">Sign out</span></button>
              ) : (
                <button type="button" className="sidebar-link" onClick={() => go('login')}><LayoutDashboard className="sidebar-icon" size={19} aria-hidden="true" /><span className="sidebar-label is-visible">Sign in</span></button>
              )}
            </div>
          </aside>
        </div>
      )}

      <aside className={`sidebar-spacer ${isPinned ? 'is-pinned' : ''}`} aria-label="Sidebar">
        <div
          className={`sidebar-panel ${isExpanded ? 'is-expanded' : ''} ${!isPinned && isHovered ? 'is-overlay' : ''}`}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <div className="sidebar-head">
            <button
              type="button"
              className={`sidebar-toggle ${isPinned ? 'is-pinned' : ''}`}
              onClick={() => setIsPinned((prev) => !prev)}
              aria-label={isPinned ? 'Collapse sidebar' : 'Keep sidebar open'}
              aria-pressed={isPinned}
              title={isPinned ? 'Collapse sidebar' : 'Keep sidebar open'}
            >
              {isPinned ? <PanelLeftClose size={19} strokeWidth={2} aria-hidden="true" /> : <PanelLeft size={19} strokeWidth={2} aria-hidden="true" />}
            </button>
            <span className={`sidebar-title ${isExpanded ? 'is-visible' : ''}`}>Smart Bell</span>
          </div>

          {renderNav()}

          <div className="sidebar-foot">
            <button id="ask-help-btn" data-tour="ask-help" type="button" className="sidebar-link" title={!isExpanded ? 'Ask For Help' : undefined} onClick={onAskHelp}>
              <Sparkles className="sidebar-icon" size={19} strokeWidth={2} aria-hidden="true" />
              <span className={`sidebar-label ${isExpanded ? 'is-visible' : ''}`}>Ask For Help</span>
            </button>
            <button data-tour="btn-tour" type="button" className="sidebar-link" title={!isExpanded ? 'Guided tour' : undefined} onClick={onTour}>
              <HelpCircle className="sidebar-icon" size={19} strokeWidth={2} aria-hidden="true" />
              <span className={`sidebar-label ${isExpanded ? 'is-visible' : ''}`}>Guided tour</span>
            </button>
            {userName && onSignOut ? (
              <>
                <div className={`sidebar-user ${isExpanded ? 'is-visible' : ''}`} title={userName} aria-label={`Signed in as ${userName}`}>
                  <span className="sidebar-avatar" aria-hidden="true">{userName.slice(0, 1).toUpperCase()}</span>
                  <span className={`sidebar-label ${isExpanded ? 'is-visible' : ''}`}>{userName}</span>
                </div>
                <button type="button" className="sidebar-link" title={!isExpanded ? 'Sign out' : undefined} onClick={onSignOut}>
                  <LogOut className="sidebar-icon" size={19} strokeWidth={2} aria-hidden="true" />
                  <span className={`sidebar-label ${isExpanded ? 'is-visible' : ''}`}>Sign out</span>
                </button>
              </>
            ) : (
              <button type="button" className="sidebar-link" title={!isExpanded ? 'Sign in' : undefined} onClick={() => go('login')}>
                <LayoutDashboard className="sidebar-icon" size={19} strokeWidth={2} aria-hidden="true" />
                <span className={`sidebar-label ${isExpanded ? 'is-visible' : ''}`}>Sign in</span>
              </button>
            )}
            <div className="sidebar-theme"><ThemeToggle dark={dark} onToggle={onThemeToggle} collapsed={!isExpanded} /></div>
          </div>
        </div>
      </aside>

      <div className="sidebar-main">
        <div className="mobile-topbar">
          <button type="button" className="btn-icon" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={20} aria-hidden="true" /></button>
          <span className="brand-name">Smart Bell System</span>
          <button type="button" className="btn btn-primary" onClick={onAskHelp}><Sparkles size={16} aria-hidden="true" /> Ask For Help</button>
        </div>
        <main id="main-content" className="page" tabIndex={-1}>{children}</main>
      </div>
    </div>
  )
}
