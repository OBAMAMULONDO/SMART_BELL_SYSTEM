import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, HelpCircle } from 'lucide-react'
import Swal from 'sweetalert2'
import { useGSAP } from '@gsap/react'
import { animateEntrance } from './design/motion'
import { api, refreshSession, type AuthUser, type DeviceStatus, type Draft } from './lib/api'
import { OnboardingManager } from './onboarding/OnboardingManager'
import { useTheme } from './design/themes'
import { useRwandaClock } from './hooks/useRwandaClock'
import { WeeklyBellSchedule } from './ui/timetable/WeeklyBellSchedule'
import { SidebarLayout } from './ui/layout/Sidebar'
import type { Route } from './ui/layout/AppShell'
import { HelpDrawer, type ChatMessage } from './ui/overlays/HelpDrawer'
import { SettingsPage } from './ui/layout/SettingsPage'
import { StatusPage } from './ui/layout/StatusPage'
import { LoginPage } from './ui/layout/LoginPage'
import { SchedulingWorkspace } from './ui/builder/SchedulingWorkspace'
import { ErrorState, LoadingState, NotFoundState } from './ui/states/States'

function routeFromPath(path: string): Route {
  if (path === '/' || path === '/dashboard') return 'dashboard'
  if (path === '/builder') return 'builder'
  if (path === '/status') return 'status'
  if (path === '/settings') return 'settings'
  if (path === '/login') return 'login'
  return '404'
}

function App() {
  const [route, setRoute] = useState<Route>(() => routeFromPath(window.location.pathname))
  const [auth, setAuth] = useState<AuthUser | null | undefined>(undefined)
  const [status, setStatus] = useState<Record<string, unknown> | null>(null)
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [weeklyRefreshKey, setWeeklyRefreshKey] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerMinimized, setDrawerMinimized] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [assistBusy, setAssistBusy] = useState(false)
  const [provider, setProvider] = useState('openai')
  const [apiKey, setApiKey] = useState('')
  const [integration, setIntegration] = useState({ configured: false, enabled: false, keyHint: null as string | null })
  const [savingKey, setSavingKey] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [onboardingTick, setOnboardingTick] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const clock = useRwandaClock()
  const theme = useTheme()

  const navigate = (next: Route) => {
    window.history.pushState({}, '', next === 'dashboard' ? '/' : `/${next}`)
    setRoute(next)
    if (next === 'dashboard') setWeeklyRefreshKey((k) => k + 1)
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
      const [st, dev] = await Promise.all([
        api.getStatus().catch(() => null),
        api.getDeviceStatus().catch(() => null),
      ])
      setStatus(st)
      setDeviceStatus(dev)
      api.getIntegration(provider).then(setIntegration).catch(() => {})
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not load schedule'
      if (message === 'Authentication required' || message === 'Not authenticated' || message.includes('Session expired')) setAuth(null)
      else setError(message)
    } finally { setLoading(false) }
  }, [auth, provider])

  useEffect(() => { if (auth && route !== 'builder' && route !== 'login') void load() }, [auth, load, route])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(id)
  }, [notice])

  const effectiveRoute: Route = auth
    ? (route === 'login' ? 'builder' : route)
    : 'login'

  const onAuthSuccess = (user: AuthUser) => {
    setAuth(user)
    navigate('builder')
  }

  const signOut = async () => {
    await api.logout().catch(() => {})
    setAuth(null)
    setMessages([])
    setDrawerOpen(false)
    navigate('login')
  }

  useGSAP(() => {
    animateEntrance('.animate-in', rootRef.current)
  }, { scope: rootRef, dependencies: [effectiveRoute] })

  const startTour = () => {
    setOnboardingTick((k) => k + 1)
    void api.saveOnboardingProgress({ status: 'in_progress', welcomeAccepted: true, welcomeDismissed: false }).catch(() => {})
    setNotice('Guided setup is ready. Follow the on-screen guide and I’ll verify each real action.')
  }

  const refresh = async () => {
    const st = await api.getStatus().catch(() => null)
    setStatus(st)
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

  const openHelp = (prompt?: string) => {
    setDrawerMinimized(false)
    setDrawerOpen(true)
    if (prompt) void sendPrompt(prompt)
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

  if (auth === undefined) return <LoadingState label="Checking session..." />

  if (effectiveRoute === 'login') {
    return (
      <LoginPage
        onSuccess={onAuthSuccess}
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
        onTour={auth ? startTour : () => navigate('login')}
        onAskHelp={auth ? () => openHelp() : () => navigate('login')}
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
        {auth && effectiveRoute === 'builder' && <SchedulingWorkspace />}
        {auth && effectiveRoute !== 'builder' && loading && <LoadingState label="Syncing timetable and device status..." />}
        {auth && effectiveRoute !== 'builder' && error && <ErrorState message={error} onRetry={() => void load()} />}
        {auth && !loading && !error && effectiveRoute === '404' && <NotFoundState onHome={() => navigate('builder')} />}
        {auth && !loading && !error && effectiveRoute === 'settings' && (
          <SettingsPage provider={provider} onProvider={(p) => { setProvider(p); api.getIntegration(p).then(setIntegration).catch(() => {}) }} apiKey={apiKey} onApiKey={setApiKey} integration={integration} saving={savingKey} onSave={saveIntegration} />
        )}
        {auth && !loading && !error && effectiveRoute === 'status' && (
          <StatusPage status={status} deviceStatus={deviceStatus} clock={clock} onDeviceStatusChange={setDeviceStatus} onGoSchedule={() => navigate('dashboard')} />
        )}
        {auth && !loading && !error && effectiveRoute === 'dashboard' && (
          <WeeklyBellSchedule todayDay={todayDay} onGoBuilder={() => navigate('builder')} refreshKey={weeklyRefreshKey} />
        )}
      </SidebarLayout>

      {drawerOpen && !drawerMinimized && <HelpDrawer messages={messages} busy={assistBusy} onSend={(p) => void sendPrompt(p)} onApprove={(d, a) => void approveDraft(d, a)} onMinimize={() => setDrawerMinimized(true)} onClose={() => setDrawerOpen(false)} />}
      {drawerOpen && drawerMinimized && (
        <button id="ask-help-btn" data-tour="ask-help" type="button" className="btn btn-primary drawer-reopen" onClick={() => setDrawerMinimized(false)}>
          <HelpCircle size={18} aria-hidden="true" /> Ask For Help
        </button>
      )}
      {auth && (
        <OnboardingManager
          auth={auth}
          route={effectiveRoute}
          navigate={go}
          openHelp={openHelp}
          notice={setNotice}
          refreshKey={onboardingTick + weeklyRefreshKey}
          startSignal={onboardingTick}
        />
      )}
    </div>
  )
}

export default App
