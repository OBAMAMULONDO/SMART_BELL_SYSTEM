import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Bell, BellOff, CheckCircle2, FileSpreadsheet, HelpCircle, Loader2, MoreVertical, Pencil, Plug, Trash2, Upload, X } from 'lucide-react'
import Swal from 'sweetalert2'
import { driver } from 'driver.js'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { api, type DefaultPeriod, type Draft, type Schedule } from './lib/api'
import { DAYS, HOURS, parseLantivExcel, resolveDay } from './lib/schedule'
import 'driver.js/dist/driver.css'

type Route = 'dashboard' | 'status' | 'settings' | 'login' | '404'
type MenuKey = string | null

interface EditState {
  day: number
  periodNumber: number
  startTime: string
  endTime: string
}

function routeFromPath(path: string): Route {
  if (path === '/' || path === '/dashboard') return 'dashboard'
  if (path === '/status') return 'status'
  if (path === '/settings') return 'settings'
  if (path === '/login') return 'login'
  return '404'
}

function App() {
  const [route, setRoute] = useState<Route>(() => routeFromPath(window.location.pathname))
  const [schedule, setSchedule] = useState<Schedule>({ defaultPeriods: [], dayOverrides: [] })
  const [status, setStatus] = useState<Record<string, unknown> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedDay, setSelectedDay] = useState(1)
  const [menu, setMenu] = useState<MenuKey>(null)
  const [edit, setEdit] = useState<EditState | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; text: string; drafts?: Draft[] }[]>([])
  const [prompt, setPrompt] = useState('')
  const [assistBusy, setAssistBusy] = useState(false)
  const [provider, setProvider] = useState('openai')
  const [apiKey, setApiKey] = useState('')
  const [integration, setIntegration] = useState<{ configured: boolean; enabled: boolean; keyHint: string | null }>({ configured: false, enabled: false, keyHint: null })
  const [savingKey, setSavingKey] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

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
      const params = new URLSearchParams(window.location.search)
      const session = params.get('session')
      if (session) {
        window.history.replaceState({}, '', window.location.pathname)
        setRoute('dashboard')
      }
      const [s, st] = await Promise.all([
        api.getSchedule().catch((e) => { throw e }),
        api.getStatus().catch(() => null),
      ])
      setSchedule(s)
      setStatus(st)
      api.getIntegration(provider).then(setIntegration).catch(() => {})
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load schedule')
    } finally {
      setLoading(false)
    }
  }, [provider])

  useEffect(() => { void load() }, [load])

  useGSAP(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    gsap.from('.animate-in', { y: 8, opacity: 0, duration: 0.35, stagger: 0.04, ease: 'power1.out' })
  }, { scope: rootRef, dependencies: [route] })

  const toggleTour = () => {
    driver({
      showProgress: true,
      steps: [
        { element: '#schedule-grid', popover: { title: 'Weekly timetable', description: 'Monday is the default template. Other days inherit unless overridden.' } },
        { element: '#import-btn', popover: { title: 'Import Lantiv Excel', description: 'Upload a .xlsx/.xls timetable to populate the 10 chambers.' } },
        { element: '#ask-help-btn', popover: { title: 'Ask For Help', description: 'Use the scoped assistant to draft schedule changes for approval.' } },
      ],
    }).drive()
  }

  const scopeToggle = async (day: number, periodNumber: number, currentEnabled: boolean, scope: 'day' | 'all') => {
    try {
      if (scope === 'all') await api.updateDefault(periodNumber, { enabled: !currentEnabled })
      else await api.putOverride({ dayOfWeek: day, periodNumber, customStart: null, customEnd: null, isMuted: currentEnabled })
      setSchedule(await api.getSchedule())
    } catch (e) { Swal.fire({ title: 'Update failed', text: String(e), icon: 'error' }) }
  }

  const saveEdit = async (scope: 'day' | 'all') => {
    if (!edit) return
    if (!HOURS.test(edit.startTime) || !HOURS.test(edit.endTime) || edit.startTime >= edit.endTime) {
      setEditError('Enter valid HH:MM times with start before end')
      return
    }
    try {
      if (scope === 'all') await api.updateDefault(edit.periodNumber, { startTime: edit.startTime, endTime: edit.endTime })
      else await api.putOverride({ dayOfWeek: edit.day, periodNumber: edit.periodNumber, customStart: edit.startTime, customEnd: edit.endTime, isMuted: false })
      setSchedule(await api.getSchedule())
      setEdit(null)
      setEditError(null)
      await Swal.fire({ title: 'Schedule saved', icon: 'success', timer: 1200, showConfirmButton: false })
    } catch (e) { setEditError(String(e)) }
  }

  const handleImport = async (file: File) => {
    try {
      Swal.fire({ title: 'Parsing Lantiv Excel timetable...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      const parsed = await parseLantivExcel(file)
      const { isConfirmed, value } = await Swal.fire({
        title: 'Import Review',
        html: `<div style="text-align:left">Parsed <b>10 chambers</b> from ${file.name}.<br/>Period 1: ${parsed.defaultPeriods[0].startTime}–${parsed.defaultPeriods[0].endTime}<br/>Period 10: ${parsed.defaultPeriods[9].startTime}–${parsed.defaultPeriods[9].endTime}<br/><br/>Apply to Monday default (all days)?</div>`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Import as default (all days)',
        input: 'checkbox',
        inputValue: 1,
        inputPlaceholder: 'Also clear day overrides',
      })
      if (!isConfirmed) { Swal.close(); return }
      if (value) parsed.dayOverrides = []
      const saved = await api.importSchedule(parsed)
      setSchedule(saved)
      await Swal.fire({ title: 'Timetable imported', icon: 'success', timer: 1200, showConfirmButton: false })
    } catch (e) {
      Swal.fire({ title: 'Import failed', text: e instanceof Error ? e.message : String(e), icon: 'error' })
    }
  }

  const sendPrompt = async () => {
    if (!prompt.trim()) return
    const text = prompt.trim()
    setMessages((m) => [...m, { role: 'user', text }])
    setPrompt('')
    setAssistBusy(true)
    try {
      const res = await api.assist(text, provider, route)
      setMessages((m) => [...m, { role: 'assistant', text: res.reply, drafts: res.drafts }])
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', text: `Error: ${e instanceof Error ? e.message : String(e)}` }])
    } finally { setAssistBusy(false) }
  }

  const approveDraft = async (draft: Draft, msgIndex: number, approve: boolean) => {
    if (approve) {
      try {
        await api.applyDraft(draft)
        setSchedule(await api.getSchedule())
        setMessages((m) => m.map((item, i) => i === msgIndex ? { ...item, text: `${item.text}\n\nApproved & applied.` } : item))
      } catch (e) {
        Swal.fire({ title: 'Could not apply draft', text: String(e), icon: 'error' })
        return
      }
    } else {
      setMessages((m) => m.map((item, i) => i === msgIndex ? { ...item, text: `${item.text}\n\nRejected.` } : item))
    }
  }

  const saveIntegration = async () => {
    setSavingKey(true)
    try {
      const res = await api.saveIntegration(provider, apiKey, true)
      setIntegration(res)
      setApiKey('')
      await Swal.fire({ title: 'Integration saved', text: `Connected ${res.keyHint}`, icon: 'success', timer: 1500, showConfirmButton: false })
    } catch (e) { Swal.fire({ title: 'Save failed', text: String(e), icon: 'error' }) }
    finally { setSavingKey(false) }
  }

  const renderActions = (day: number, p: DefaultPeriod & { overridden?: boolean }) => {
    const key = `${day}-${p.periodNumber}`
    return (
      <div className="cell">
        <span className="time">{p.startTime}–{p.endTime}</span>
        {p.overridden && <span className="override-dot">Override</span>}
        <div className="row" style={{ gap: 4 }}>
          <button className={`icon-btn ${p.enabled ? 'on' : ''}`} title={p.enabled ? 'Mute bell' : 'Unmute bell'} onClick={() => void scopeToggle(day, p.periodNumber, p.enabled, 'day')}>
            {p.enabled ? <Bell size={14} /> : <BellOff size={14} />}
          </button>
          <button className="icon-btn" title="Edit period" onClick={() => { setEdit({ day, periodNumber: p.periodNumber, startTime: p.startTime, endTime: p.endTime }); setEditError(null) }}>
            <Pencil size={14} />
          </button>
          <div className="menu">
            <button className="icon-btn" title="More options" onClick={() => setMenu(menu === key ? null : key)}><MoreVertical size={14} /></button>
            {menu === key && (
              <div className="menu-pop" onClick={() => setMenu(null)}>
                <button onClick={() => void scopeToggle(day, p.periodNumber, p.enabled, 'all')}>Apply bell to all days</button>
                <button onClick={() => { setEdit({ day, periodNumber: p.periodNumber, startTime: p.startTime, endTime: p.endTime }); setEditError(null) }}>Edit time / scope</button>
                <button onClick={() => void api.deleteOverride(day, p.periodNumber).then(() => api.getSchedule()).then(setSchedule)}>Reset to Monday default</button>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div ref={rootRef}>
      <header>
        <div className="brand"><Bell size={20} /> Smart Bell System</div>
        <nav>
          {(['dashboard', 'status', 'settings'] as Route[]).map((r) => (
            <button key={r} className={route === r ? 'active' : ''} onClick={() => navigate(r)}>
              {r === 'dashboard' && <FileSpreadsheet size={15} />}
              {r === 'status' && <CheckCircle2 size={15} />}
              {r === 'settings' && <Plug size={15} />}
              {r[0].toUpperCase() + r.slice(1)}
            </button>
          ))}
        </nav>
        <button className="btn-ghost" onClick={toggleTour}>Tour</button>
        <button className="btn-ghost" onClick={() => navigate('login')}>Sign in</button>
      </header>
      <main>
        {loading && <div className="card row animate-in"><Loader2 className="animate-spin" size={20} /> Loading schedule and device status...</div>}
        {!loading && error && (
          <div className="card status-error animate-in row">
            <AlertCircle size={18} /> <span>{error}</span>
            <button className="btn-primary" onClick={() => void load()}>Retry</button>
          </div>
        )}
        {!loading && !error && route === 'dashboard' && (
          <>
            <div className="card row space animate-in">
              <div>
                <h2 style={{ margin: '0 0 4px' }}>Weekly Timetable</h2>
                <div className="muted">Rwanda clock (Africa/Kigali) · Monday default + day overrides</div>
              </div>
              <div className="row">
                <label className="btn-primary" id="import-btn" style={{ cursor: 'pointer' }}>
                  <Upload size={15} /> Import Excel
                  <input type="file" accept=".xlsx,.xls" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImport(f); e.target.value = '' }} />
                </label>
              </div>
            </div>
            <div id="schedule-grid" className="animate-in">
              <div className="day-tabs">
                {DAYS.map((d, i) => <button key={d} className={selectedDay === i+1 ? 'active' : ''} onClick={() => setSelectedDay(i+1)}>{d}</button>)}
              </div>
              <div className="table-wrap">
                <table>
                  <thead><tr><th className="sticky-col">Chamber</th>{DAYS.map((d) => <th key={d}>{d}</th>)}</tr></thead>
                  <tbody>
                    {schedule.defaultPeriods.map((p) => (
                      <tr key={p.periodNumber}>
                        <td className="sticky-col">{p.label}</td>
                        {DAYS.map((d, i) => <td key={d}>{renderActions(i+1, { ...p, ...resolveDay(i+1, schedule).find((x)=>x.periodNumber===p.periodNumber) })}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mobile-cards">
                {resolveDay(selectedDay, schedule).map((p) => (
                  <div className="mobile-card" key={p.periodNumber}>
                    <div><b>{p.label}</b><div className="muted">{p.startTime}–{p.endTime}{p.overridden ? ' · Override' : ''}</div></div>
                    {renderActions(selectedDay, p)}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
        {!loading && !error && route === 'status' && (
          <div className="card animate-in">
            <h2>Device Status</h2>
            <div className="row"><b>Controller:</b> {String(status?.controllerId || 'unknown')} · <b>Firmware:</b> {String(status?.firmwareVersion || '-')} · <b>DB:</b> {String(status?.dbMode || '-')}</div>
            <p className="muted">Timezone: {String(status?.timezone || 'Africa/Kigali')} · RTC sync: {String(status?.rtcSync ?? 'unknown')} · Master power: {String(status?.masterEnabled ?? 'unknown')}</p>
            <p><b>Next scheduled bell:</b> {status?.nextBell ? `${status.nextBell} (CAT)` : 'No further bells queued'}</p>
          </div>
        )}
        {!loading && !error && route === 'settings' && (
          <div className="card animate-in">
            <div className="row space"><h2 style={{ margin: 0 }}>Connect external parties / tools</h2><span className="muted">BYOK MCP assistant</span></div>
            <p className="muted">Keys are encrypted with AES-256-GCM on the backend and never returned to the browser. Admin role only; per-tenant rate limit and audit log apply.</p>
            {integration.configured && <div className="status-success row" style={{ marginBottom: 12 }}><CheckCircle2 size={16} /> Connected {integration.keyHint}</div>}
            <div className="row">
              <div className="field"><label htmlFor="provider">Provider</label>
                <select id="provider" value={provider} onChange={(e) => { setProvider(e.target.value); api.getIntegration(e.target.value).then(setIntegration).catch(() => {}) }}>
                  <option value="openai">OpenAI</option><option value="gemini">Gemini</option><option value="anthropic">Anthropic</option>
                </select>
              </div>
              <div className="field" style={{ flex: 1 }}><label htmlFor="apikey">API key</label>
                <input id="apikey" type="password" autoComplete="off" placeholder="Paste provider key (write-only)" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
              </div>
            </div>
            <button className="btn-primary" disabled={savingKey || !apiKey} onClick={() => void saveIntegration()}>{savingKey ? 'Saving...' : 'Save encrypted key'}</button>
          </div>
        )}
        {!loading && !error && route === 'login' && (
          <div className="card animate-in" style={{ maxWidth: 440, margin: '40px auto' }}>
            <h2>Sign in to Smart Bell</h2>
            <p className="muted">OAuth callbacks redirect back to /dashboard with an HttpOnly session cookie.</p>
            <div className="row">
              <a className="btn-primary" href="/api/auth/google/start?next=/dashboard">Continue with Google</a>
              <a className="btn-ghost" href="/api/auth/github/start?next=/dashboard">Continue with GitHub</a>
            </div>
          </div>
        )}
        {!loading && !error && route === '404' && (
          <div className="card animate-in" style={{ maxWidth: 440, margin: '40px auto', textAlign: 'center' }}>
            <h1 style={{ fontSize: 64, margin: 0 }}>404</h1>
            <p>This schedule page doesn't exist.</p>
            <button className="btn-primary" onClick={() => navigate('dashboard')}>Back to Dashboard</button>
          </div>
        )}
      </main>
      <button id="ask-help-btn" className="btn-primary fab" onClick={() => setDrawerOpen(true)}><HelpCircle size={16} /> Ask For Help</button>
      {drawerOpen && (
        <aside className="drawer" aria-label="Ask For Help">
          <div className="drawer-head"><b>Ask For Help</b><button className="icon-btn" onClick={() => setDrawerOpen(false)} aria-label="Close"><X size={16} /></button></div>
          <div className="drawer-body">
            <p className="muted">Scoped to Smart Bell timetables, overrides, device status, and docs. Nothing changes live until you approve a diff.</p>
            {messages.map((m, i) => (
              <div key={i}>
                <div className={`chat-msg ${m.role}`}><b>{m.role === 'user' ? 'You' : 'Assistant'}:</b> {m.text}</div>
                {(m.drafts || []).map((d, j) => (
                  <div className="diff-card" key={j}>
                    <b>Proposed change:</b> {d.action === 'update_default' ? `All days · Chamber ${d.periodNumber}` : `${DAYS[(d.dayOfWeek || 1)-1]} · Chamber ${d.periodNumber}`}
                    <div>{JSON.stringify(d.patch)}</div>
                    <div className="row" style={{ marginTop: 8 }}>
                      <button className="btn-primary" onClick={() => void approveDraft(d, i, true)}>Approve & Apply</button>
                      <button className="btn-ghost" onClick={() => void approveDraft(d, i, false)}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="drawer-body" style={{ borderTop: '1px solid var(--border)', padding: 12 }}>
            <div className="row">
              <input aria-label="Ask a question" style={{ flex: 1, border: '1px solid var(--border)', borderRadius: 6, padding: 9 }} placeholder="e.g. mute period 3 on day 2" value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void sendPrompt() }} />
              <button className="btn-primary" disabled={assistBusy} onClick={() => void sendPrompt()}>{assistBusy ? <Loader2 size={16} className="animate-spin" /> : 'Send'}</button>
            </div>
          </div>
        </aside>
      )}
      {edit && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="row space"><h3>Edit Chamber {edit.periodNumber} · {DAYS[edit.day - 1]}</h3><button className="icon-btn" onClick={() => setEdit(null)}><X size={16} /></button></div>
            <div className="status-warn" style={{ marginBottom: 12 }}>Choose whether this change applies to {DAYS[edit.day - 1]} only or all days (Mon–Sun).</div>
            <div className="field"><label htmlFor="start">Start time</label><input id="start" className={editError ? 'invalid' : ''} value={edit.startTime} onChange={(e) => setEdit({ ...edit, startTime: e.target.value })} /></div>
            <div className="field"><label htmlFor="end">End time</label><input id="end" className={editError ? 'invalid' : ''} value={edit.endTime} onChange={(e) => setEdit({ ...edit, endTime: e.target.value })} /></div>
            {editError && <div className="status-error" style={{ marginBottom: 12 }}>{editError}</div>}
            <div className="row">
              <button className="btn-primary" onClick={() => void saveEdit('day')}>This day only</button>
              <button className="btn-ghost" onClick={() => void saveEdit('all')}>All days</button>
              <button className="btn-ghost" onClick={() => void api.deleteOverride(edit.day, edit.periodNumber).then(() => api.getSchedule()).then(setSchedule)}><Trash2 size={14} /> Reset default</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
