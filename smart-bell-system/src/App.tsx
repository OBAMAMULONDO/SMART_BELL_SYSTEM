import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, Bell, CheckCircle2, Clock, FileSpreadsheet, HelpCircle, Upload } from 'lucide-react'
import Swal from 'sweetalert2'
import { driver } from 'driver.js'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import 'driver.js/dist/driver.css'
import { api, type DefaultPeriod, type Draft, type Schedule } from './lib/api'
import { DAYS, parseLantivExcel } from './lib/schedule'
import { useFocusTrap } from './hooks/useFocusTrap'
import { minutesUntil, useRwandaClock } from './hooks/useRwandaClock'
import { AppShell, type Route } from './components/AppShell'
import { ScheduleGrid } from './components/ScheduleGrid'
import { EditPeriodModal } from './components/EditPeriodModal'
import { HelpDrawer, type ChatMessage } from './components/HelpDrawer'
import { SettingsPage } from './components/SettingsPage'
import { StatusPage } from './components/StatusPage'
import { LoginPage } from './components/LoginPage'
import { EmptyState, ErrorState, LoadingState, NotFoundState } from './components/States'

function routeFromPath(path: string): Route {
  if (path === '/' || path === '/dashboard') return 'dashboard'
  if (path === '/status') return 'status'
  if (path === '/settings') return 'settings'
  if (path === '/login') return 'login'
  return '404'
}

interface EditState { day: number; periodNumber: number; startTime: string; endTime: string }
interface ImportState { parsed: Schedule; fileName: string; clearOverrides: boolean }

function App() {
  const [route, setRoute] = useState<Route>(() => routeFromPath(window.location.pathname))
  const [schedule, setSchedule] = useState<Schedule>({ defaultPeriods: [], dayOverrides: [] })
  const [status, setStatus] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState(1)
  const [edit, setEdit] = useState<EditState | null>(null)
  const [importState, setImportState] = useState<ImportState | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [assistBusy, setAssistBusy] = useState(false)
  const [provider, setProvider] = useState('openai')
  const [apiKey, setApiKey] = useState('')
  const [integration, setIntegration] = useState({ configured: false, enabled: false, keyHint: null as string | null })
  const [savingKey, setSavingKey] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const importRef = useRef<HTMLDivElement>(null)
  const clock = useRwandaClock()
  useFocusTrap(importRef, () => setImportState(null), !!importState)

  const navigate = (next: Route) => {
    window.history.pushState({}, '', next === 'dashboard' ? '/' : `/${next}`)
    setRoute(next)
  }

  useEffect(() => {
    const onPop = () => setRoute(routeFromPath(window.location.pathname))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      if (new URLSearchParams(window.location.search).has('session')) {
        window.history.replaceState({}, '', window.location.pathname)
        setRoute('dashboard')
      }
      const [s, st] = await Promise.all([
        api.getSchedule(),
        api.getStatus().catch(() => null),
      ])
      setSchedule(s)
      setStatus(st)
      api.getIntegration(provider).then(setIntegration).catch(() => {})
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load schedule')
    } finally { setLoading(false) }
  }, [provider])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(id)
  }, [notice])

  useGSAP(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.from('.animate-in', { y: 8, opacity: 0, duration: 0.24, stagger: 0.08, ease: 'power1.out' })
  }, { scope: rootRef, dependencies: [route] })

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
    if (schedule.defaultPeriods.length === 0) { setTodayBells([]); return }
    void api.getToday().then(setTodayBells).catch(() => setTodayBells([]))
  }, [schedule, todayDay])
  const nextBell = todayBells.find((t) => t >= clock.hhmm) || todayBells[0] || null
  const mutedCount = schedule.dayOverrides.filter((o) => o.isMuted).length
  const overrideCount = schedule.dayOverrides.length

  return (
    <div ref={rootRef}>
      <AppShell route={route} navigate={navigate} onTour={startTour}>
        {notice && (
          <div className="banner banner-success animate-in" role="status" aria-live="polite" style={{ marginBottom: 20 }}>
            <CheckCircle2 size={16} aria-hidden="true" /> {notice}
          </div>
        )}
        {loading && <LoadingState label="Syncing timetable and device status..." />}
        {!loading && error && <ErrorState message={error} onRetry={() => void load()} />}
        {!loading && !error && route === '404' && <NotFoundState onHome={() => navigate('dashboard')} />}
        {!loading && !error && route === 'login' && <LoginPage />}
        {!loading && !error && route === 'settings' && (
          <SettingsPage provider={provider} onProvider={(p) => { setProvider(p); api.getIntegration(p).then(setIntegration).catch(() => {}) }} apiKey={apiKey} onApiKey={setApiKey} integration={integration} saving={savingKey} onSave={saveIntegration} />
        )}
        {!loading && !error && route === 'status' && <StatusPage status={status} clock={clock} />}
        {!loading && !error && route === 'dashboard' && (
          <>
            <div className="page-header animate-in">
              <div>
                <p className="eyebrow">Dashboard · Africa/Kigali</p>
                <h1>School bell schedule</h1>
                <p className="subtitle">{clock.date} · <span className="tabular">{clock.time}</span> CAT · Monday is the weekly default template.</p>
              </div>
              <div className="page-header-actions">
                <label id="import-btn" className="btn btn-primary" style={{ cursor: 'pointer' }}>
                  <Upload size={16} strokeWidth={2} aria-hidden="true" /> Import Excel
                  <input type="file" accept=".xlsx,.xls" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pickImport(f); e.target.value = '' }} />
                </label>
              </div>
            </div>
            <div className="stats animate-in">
              <div className="stat stat-accent">
                <div className="stat-label"><Clock size={14} aria-hidden="true" /> Next bell</div>
                <div className="stat-value">{nextBell || '—'}</div>
                <div className="stat-hint">{nextBell ? `in ${minutesUntil(nextBell, clock.hhmm)} min · CAT` : 'No further bells queued'}</div>
              </div>
              <div className="stat">
                <div className="stat-label"><Bell size={14} aria-hidden="true" /> Today's rings</div>
                <div className="stat-value">{todayBells.length}</div>
                <div className="stat-hint">Active start and end times</div>
              </div>
              <div className="stat">
                <div className="stat-label"><FileSpreadsheet size={14} aria-hidden="true" /> Overrides</div>
                <div className="stat-value">{overrideCount}</div>
                <div className="stat-hint">Day-specific changes</div>
              </div>
              <div className="stat">
                <div className="stat-label"><AlertCircle size={14} aria-hidden="true" /> Muted overrides</div>
                <div className="stat-value">{mutedCount}</div>
                <div className="stat-hint">Silenced for specific days</div>
              </div>
            </div>
            {schedule.defaultPeriods.length === 0 ? (
              <EmptyState onImport={() => document.getElementById('import-btn')?.click()} />
            ) : (
              <section className="section animate-in">
                <ScheduleGrid schedule={schedule} selectedDay={selectedDay} onSelectDay={setSelectedDay} todayDay={todayDay} onToggle={(d, p, e) => void toggleBell(d, p, e)} onEdit={(day, periodNumber, startTime, endTime) => setEdit({ day, periodNumber, startTime, endTime })} onReset={(d, p) => void resetPeriod(d, p)} />
              </section>
            )}
          </>
        )}
      </AppShell>

      <button id="ask-help-btn" type="button" className="btn btn-primary fab" onClick={() => setDrawerOpen(true)}>
        <HelpCircle size={18} strokeWidth={2} aria-hidden="true" /> Ask For Help
      </button>
      {drawerOpen && <HelpDrawer messages={messages} busy={assistBusy} onSend={(p) => void sendPrompt(p)} onApprove={(d, a) => void approveDraft(d, a)} onClose={() => setDrawerOpen(false)} />}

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
