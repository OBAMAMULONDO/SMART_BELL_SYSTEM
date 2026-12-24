import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, HelpCircle } from 'lucide-react'
import Swal from 'sweetalert2'
import { driver } from 'driver.js'
import { useGSAP } from '@gsap/react'
import { animateEntrance } from './design/motion'
import 'driver.js/dist/driver.css'
import { api, refreshSession, type AuthUser, type DefaultPeriod, type Draft, type Schedule } from './lib/api'
import { DAYS, parseLantivExcel } from './lib/schedule'
import { useFocusTrap } from './hooks/useFocusTrap'
import { useTheme } from './design/themes'
import { useRwandaClock } from './hooks/useRwandaClock'
import { TimetableBoard } from './ui/timetable/TimetableBoard'
import { SidebarLayout } from './ui/layout/Sidebar'
import type { Route } from './ui/layout/AppShell'
import { EditPeriodModal } from './ui/overlays/EditPeriodModal'
import { HelpDrawer, type ChatMessage } from './ui/overlays/HelpDrawer'
import { SettingsPage } from './ui/layout/SettingsPage'
import { StatusPage } from './ui/layout/StatusPage'
import { LoginPage } from './ui/layout/LoginPage'
import { DemoPage } from './ui/layout/DemoPage'
import { SchedulingWorkspace } from './ui/builder/SchedulingWorkspace'
import { EmptyState, ErrorState, LoadingState, NotFoundState } from './ui/states/States'

function routeFromPath(path: string): Route {
  if (path === '/' || path === '/dashboard') return 'dashboard'
  if (path === '/builder') return 'builder'
  if (path === '/status') return 'status'
  if (path === '/settings') return 'settings'
  if (path === '/login') return 'login'
  return '404'
}

interface EditState { day: number; periodNumber: number; startTime: string; endTime: string }
interface ImportState { parsed: Schedule; fileName: string; clearOverrides: boolean }

function App() {
  const [route, setRoute] = useState<Route>(() => routeFromPath(window.location.pathname))
  const [auth, setAuth] = useState<AuthUser | null | undefined>(undefined)
  const [schedule, setSchedule] = useState<Schedule>({ defaultPeriods: [], dayOverrides: [] })
  const [status, setStatus] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState(1)
  const [edit, setEdit] = useState<EditState | null>(null)
  const [importState, setImportState] = useState<ImportState | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerMinimized, setDrawerMinimized] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [assistBusy, setAssistBusy] = useState(false)
  const [provider, setProvider] = useState('openai')
  const [apiKey, setApiKey] = useState('')
  const [integration, setIntegration] = useState({ configured: false, enabled: false, keyHint: null as string | null })
  const [savingKey, setSavingKey] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [toast, setToast] = useState<{ title: string; detail: string } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const importRef = useRef<HTMLDivElement>(null)
  const clock = useRwandaClock()
  const theme = useTheme()
  const importInputRef = useRef<HTMLInputElement>(null)
  useFocusTrap(importRef, () => setImportState(null), !!importState)

  const navigate = (next: Route) => {
    window.history.pushState({}, '', next === 'dashboard' || next === 'demo' ? '/' : `/${next}`)
    setRoute(next)
  }

  useEffect(() => {
    let active = true
    refreshSession()
      .then((session) => (session ? session.user : api.getMe()))
      .then((user) => { if (active) setAuth(user) })
      .catch(() => { if (active) setAuth(null) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const onPop = () => setRoute(routeFromPath(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const load = useCallback(async () => {
    if (!auth) return
    setLoading(true)
    setError(null)
    try {
      const [s, st] = await Promise.all([
        api.getSchedule(),
        api.getStatus().catch(() => null),
      ])
      setSchedule(s)
      setStatus(st)
      api.getIntegration(provider).then(setIntegration).catch(() => {})
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not load schedule'
      if (message === 'Authentication required' || message === 'Not authenticated' || message.includes('Session expired')) setAuth(null)
      else setError(message)
    } finally { setLoading(false) }
  }, [auth, provider])

  useEffect(() => { if (auth && route !== 'builder' && route !== 'login' && route !== 'demo') void load() }, [auth, load, route])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(id)
  }, [notice])
  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(id)
  }, [toast])

  const effectiveRoute: Route = auth
    ? (route === 'login' || route === 'demo' ? 'builder' : route)
    : (route === 'login' ? 'login' : 'demo')

  const onAuthSuccess = (user: AuthUser) => {
    setAuth(user)
    navigate('builder')
  }

  const signOut = async () => {
    await api.logout().catch(() => {})
    setAuth(null)
    setSchedule({ defaultPeriods: [], dayOverrides: [] })
    setMessages([])
    setDrawerOpen(false)
    navigate('demo')
  }

  useGSAP(() => {
    animateEntrance('.animate-in', rootRef.current)
  }, { scope: rootRef, dependencies: [effectiveRoute] })

  const startTour = () => driver({
    showProgress: true,
    steps: [
      { element: '#schedule-grid', popover: { title: 'Weekly timetable', description: 'Monday is the default template. Other days inherit unless overridden.' } },
      { element: '#import-btn', popover: { title: 'Import Lantiv Excel', description: 'Upload a .xlsx/.xls timetable to populate the 10 chambers.' } },
      { element: '#ask-help-btn', popover: { title: 'Ask For Help', description: 'Draft schedule changes and approve diffs before they apply.' } },
    ],
  }).drive()

  const refresh = async () => {
    const [s, st] = await Promise.all([api.getSchedule(), api.getStatus().catch(() => null)])
    setSchedule(s); setStatus(st)
  }

  const toggleBell = async (day: number, periodNumber: number, enabled: boolean) => {
    const { isConfirmed, isDenied } = await Swal.fire({
      title: enabled ? `Mute Chamber ${periodNumber}?` : `Unmute Chamber ${periodNumber}?`,
      text: `Scope: ${DAYS[day - 1]} only or all days (Mon–Sun)`,
      icon: 'warning',
      showCancelButton: true,
      showDenyButton: true,
      confirmButtonText: `${DAYS[day - 1]} only`,
      denyButtonText: 'All days',
    })
    try {
      if (isConfirmed) await api.putOverride({ dayOfWeek: day, periodNumber, customStart: null, customEnd: null, isMuted: enabled })
      else if (isDenied) await api.updateDefault(periodNumber, { enabled: !enabled })
      else return
      await refresh()
      setNotice(`Chamber ${periodNumber} updated`)
    } catch (e) { Swal.fire({ title: 'Update failed', text: String(e), icon: 'error' }) }
  }

  const saveEdit = async (start: string, end: string, scope: 'day' | 'all'): Promise<string | null> => {
    if (!edit) return 'No period selected'
    try {
      if (scope === 'all') await api.updateDefault(edit.periodNumber, { startTime: start, endTime: end })
      else await api.putOverride({ dayOfWeek: edit.day, periodNumber: edit.periodNumber, customStart: start, customEnd: end, isMuted: false })
      await refresh()
      setNotice('Schedule saved')
      return null
    } catch (e) { return e instanceof Error ? e.message : String(e) }
  }

  const resetPeriod = async (day: number, periodNumber: number) => {
    await api.deleteOverride(day, periodNumber)
    await refresh()
    setNotice(`Chamber ${periodNumber} reset to Monday default`)
  }

  const pickImport = async (file: File) => {
    try {
      Swal.fire({ title: 'Parsing Lantiv Excel timetable...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      const parsed = await parseLantivExcel(file)
      Swal.close()
      setImportState({ parsed, fileName: file.name, clearOverrides: true })
    } catch (e) {
      Swal.fire({ title: 'Import failed', text: e instanceof Error ? e.message : String(e), icon: 'error' })
    }
  }

  const confirmImport = async () => {
    if (!importState) return
    const payload = importState.clearOverrides ? { ...importState.parsed, dayOverrides: [] } : importState.parsed
    try {
      await api.importSchedule(payload)
      setSchedule(await api.getSchedule())
      setImportState(null)
      setNotice('Timetable imported')
    } catch (e) { Swal.fire({ title: 'Import failed', text: String(e), icon: 'error' }) }
  }

  const sendPrompt = async (text: string) => {
    setMessages((m) => [...m, { role: 'user', text }])
    setAssistBusy(true)
    try {
      const res = await api.assist(text, provider, route)
      setMessages((m) => [...m, { role: 'assistant', text: res.reply, drafts: res.drafts }])
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: `Error: ${e instanceof Error ? e.message : String(e)}` }])
    } finally { setAssistBusy(false) }
  }

  const approveDraft = async (draft: Draft, approve: boolean) => {
    if (!approve) { setMessages((m) => [...m, { role: 'assistant', text: 'Draft rejected. No schedule changes were applied.' }]); return }
    try {
      await api.applyDraft(draft)
      await refresh()
      setMessages((m) => [...m, { role: 'assistant', text: 'Approved & applied to the live schedule.' }])
    } catch (e) { Swal.fire({ title: 'Could not apply draft', text: String(e), icon: 'error' }) }
  }

  const saveIntegration = async (e: FormEvent) => {
    e.preventDefault()
    setSavingKey(true)
    try {
      const res = await api.saveIntegration(provider, apiKey, true)
      setIntegration(res); setApiKey('')
      setNotice(`Connected ${res.keyHint}`)
    } catch (err) { Swal.fire({ title: 'Save failed', text: String(err), icon: 'error' }) }
    finally { setSavingKey(false) }
  }

  const todayDay = clock.now.getDay() === 0 ? 7 : clock.now.getDay()
  const [todayBells, setTodayBells] = useState<string[]>([])
  useEffect(() => {
    if (!auth || schedule.defaultPeriods.length === 0) { setTodayBells([]); return }
    void api.getToday().then(setTodayBells).catch(() => setTodayBells([]))
  }, [auth, schedule, todayDay])
  const boardAction = (label: string) => {
    if (label === 'Import Excel' || label === 'Excel Import') { importInputRef.current?.click(); return }
    if (label === 'Add Period') { setDrawerOpen(true); void sendPrompt('Add a new period to the weekly timetable with auto-calculated times') ; return }
    setNotice(`${label} · ready in Ask For Help`)
    setDrawerOpen(true)
  }

  if (auth === undefined) return <LoadingState label="Checking session..." />

  if (effectiveRoute === 'login') {
    return (
      <LoginPage
        onSuccess={onAuthSuccess}
        onDemo={() => navigate('demo')}
        dark={theme.dark}
        onThemeToggle={theme.toggle}
      />
    )
  }

  const go = auth ? navigate : () => navigate('login')

  return (
    <div ref={rootRef}>
      <SidebarLayout
        route={effectiveRoute}
        navigate={go}
        onTour={auth ? (effectiveRoute === 'dashboard' ? startTour : () => setNotice('Guided tour is available on the Bell Schedule page')) : () => navigate('login')}
        onAskHelp={auth ? () => { setDrawerMinimized(false); setDrawerOpen(true) } : () => navigate('login')}
        dark={theme.dark}
        onThemeToggle={theme.toggle}
        userName={auth?.name}
        onSignOut={auth ? () => void signOut() : undefined}
      >
        {notice && (
          <div className="banner banner-success animate-in" role="status" aria-live="polite" style={{ marginBottom: 20 }}>
            <CheckCircle2 size={16} aria-hidden="true" /> {notice}
          </div>
        )}
        {!auth && <DemoPage onSignIn={() => navigate('login')} />}
        {auth && effectiveRoute === 'builder' && <SchedulingWorkspace />}
        {auth && effectiveRoute !== 'builder' && loading && <LoadingState label="Syncing timetable and device status..." />}
        {auth && effectiveRoute !== 'builder' && error && <ErrorState message={error} onRetry={() => void load()} />}
        {auth && !loading && !error && effectiveRoute === '404' && <NotFoundState onHome={() => navigate('builder')} />}
        {auth && !loading && !error && effectiveRoute === 'settings' && (
          <SettingsPage provider={provider} onProvider={(p) => { setProvider(p); api.getIntegration(p).then(setIntegration).catch(() => {}) }} apiKey={apiKey} onApiKey={setApiKey} integration={integration} saving={savingKey} onSave={saveIntegration} />
        )}
        {auth && !loading && !error && effectiveRoute === 'status' && <StatusPage status={status} clock={clock} />}
        {auth && !loading && !error && effectiveRoute === 'dashboard' && (
          <>
            {schedule.defaultPeriods.length === 0 ? (
              <EmptyState onImport={() => importInputRef.current?.click()} />
            ) : (
              <TimetableBoard
                schedule={schedule}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                todayDay={todayDay}
                todayRings={todayBells.length}
                onToggle={(d, p, e) => void toggleBell(d, p, e)}
                onEdit={(day, periodNumber, startTime, endTime) => setEdit({ day, periodNumber, startTime, endTime })}
                onReset={(d, p) => void resetPeriod(d, p)}
                onAction={boardAction}
                onToast={(title, detail) => setToast({ title, detail })}
                onImport={() => importInputRef.current?.click()}
                onAskHelp={() => { setDrawerMinimized(false); setDrawerOpen(true) }}
              />
            )}
          </>
        )}
      </SidebarLayout>

      <label id="import-btn" className="sr-only" style={{ cursor: 'pointer' }}>
        Import Excel
        <input ref={importInputRef} type="file" accept=".xlsx,.xls" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pickImport(f); e.target.value = '' }} />
      </label>

      {toast && (
        <div className="toast animate-in" role="status" aria-live="polite">
          <CheckCircle2 size={16} aria-hidden="true" />
          <div><strong>{toast.title}</strong><div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>{toast.detail}</div></div>
        </div>
      )}

      {drawerOpen && !drawerMinimized && <HelpDrawer messages={messages} busy={assistBusy} onSend={(p) => void sendPrompt(p)} onApprove={(d, a) => void approveDraft(d, a)} onMinimize={() => setDrawerMinimized(true)} onClose={() => setDrawerOpen(false)} />}
      {drawerOpen && drawerMinimized && (
        <button id="ask-help-btn" type="button" className="btn btn-primary drawer-reopen" onClick={() => setDrawerMinimized(false)}>
          <HelpCircle size={18} aria-hidden="true" /> Ask For Help
        </button>
      )}

      {edit && (
        <EditPeriodModal day={edit.day} periodNumber={edit.periodNumber} startTime={edit.startTime} endTime={edit.endTime} onClose={() => setEdit(null)} onSave={saveEdit} onReset={() => resetPeriod(edit.day, edit.periodNumber)} />
      )}

      {importState && (
        <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setImportState(null) }}>
          <div className="dialog" ref={importRef} role="dialog" aria-modal="true" aria-labelledby="import-title">
            <div className="dialog-head"><h3 id="import-title">Import review</h3></div>
            <div className="dialog-body">
              <p style={{ fontSize: '0.875rem' }}>Parsed 10 chambers from <strong>{importState.fileName}</strong>. Saving replaces the Monday default template.</p>
              <div className="table-wrap">
                <table className="schedule-table" style={{ minWidth: 0 }}>
                  <thead><tr><th scope="col">Chamber</th><th scope="col">Start</th><th scope="col">End</th></tr></thead>
                  <tbody>
                    {importState.parsed.defaultPeriods.map((p: DefaultPeriod) => (
                      <tr key={p.periodNumber}><th scope="row" className="sticky-col">{p.label}</th><td className="tabular">{p.startTime}</td><td className="tabular">{p.endTime}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="row" style={{ gap: 8, fontSize: '0.875rem' }}>
                <input type="checkbox" checked={importState.clearOverrides} onChange={(e) => setImportState({ ...importState, clearOverrides: e.target.checked })} />
                Clear existing day overrides
              </label>
            </div>
            <div className="dialog-foot">
              <button type="button" className="btn btn-primary" onClick={() => void confirmImport()}>Import timetable</button>
              <button type="button" className="btn" onClick={() => setImportState(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
