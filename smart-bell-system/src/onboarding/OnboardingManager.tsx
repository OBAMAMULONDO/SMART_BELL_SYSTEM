import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { driver, type Driver } from 'driver.js'
import 'driver.js/dist/driver.css'
import { CheckCircle2, ChevronLeft, ChevronRight, CircleHelp, Loader2, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react'
import { api, type AuthUser, type OnboardingContext, type OnboardingProgress } from '../lib/api'
import type { Route } from '../ui/layout/AppShell'
import { TOUR_VERSION, buildOnboardingSteps, type OnboardingStepDef } from './definitions'

type Props = {
  auth: AuthUser
  route: Route
  navigate: (route: Route) => void
  openHelp: (prompt?: string) => void
  notice: (msg: string) => void
  refreshKey: number
  startSignal: number
}

const emptyProgress = (auth: AuthUser): OnboardingProgress => ({
  tenantId: '', userId: auth.id, version: TOUR_VERSION, status: 'welcome', section: '', stepKey: '',
  completedSteps: [], skippedSteps: [], verification: {}, createdRecords: { timetableIds: [], classIds: [], subjectIds: [], teacherIds: [], roomIds: [] },
  welcomeAccepted: false, welcomeDismissed: false, startedAt: null, lastActivityAt: null, completedAt: null, skippedAt: null,
})

function mergeProgress(local: OnboardingProgress, patch: Partial<OnboardingProgress>): OnboardingProgress {
  return { ...local, ...patch, completedSteps: patch.completedSteps ?? local.completedSteps, skippedSteps: patch.skippedSteps ?? local.skippedSteps, verification: (patch.verification as OnboardingProgress['verification']) ?? local.verification, createdRecords: { ...local.createdRecords, ...(patch.createdRecords || {}) } }
}

export function OnboardingManager({ auth, route, navigate, openHelp, notice, refreshKey, startSignal }: Props) {
  const [progress, setProgress] = useState<OnboardingProgress>(() => emptyProgress(auth))
  const [context, setContext] = useState<OnboardingContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const [showWelcome, setShowWelcome] = useState(false)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const driverRef = useRef<Driver | null>(null)
  const progressRef = useRef(progress)
  const routeRef = useRef(route)
  const navigateRef = useRef(navigate)
  useEffect(() => { progressRef.current = progress }, [progress])
  useEffect(() => { routeRef.current = route }, [route])
  useEffect(() => { navigateRef.current = navigate }, [navigate])

  const steps = useMemo(() => buildOnboardingSteps(progress, context), [progress, context])
  const step = steps[Math.min(index, steps.length - 1)]

  const loadContext = useCallback(async () => {
    try { setContext(await api.getOnboardingContext()) } catch { /* keep stale context */ }
  }, [])

  const persist = useCallback(async (patch: Partial<OnboardingProgress>) => {
    const next = mergeProgress(progressRef.current, patch)
    setProgress(next)
    try {
      const res = await api.saveOnboardingProgress(patch)
      setProgress(res.progress)
      return res.progress
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save onboarding progress')
      return next
    }
  }, [])

  const syncIndexFromProgress = useCallback((p: OnboardingProgress, defs: OnboardingStepDef[]) => {
    if (!defs.length) return 0
    if (p.stepKey) {
      const idx = defs.findIndex((s) => s.key === p.stepKey)
      if (idx >= 0) return idx
    }
    const firstIncomplete = defs.findIndex((s) => !p.completedSteps.includes(s.key) && !p.skippedSteps.includes(s.key))
    return firstIncomplete >= 0 ? firstIncomplete : Math.max(0, defs.length - 1)
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      try {
        const [pRes, cRes] = await Promise.all([api.getOnboardingProgress(), api.getOnboardingContext()])
        if (!active) return
        setProgress(pRes.progress)
        setContext(cRes)
        const defs = buildOnboardingSteps(pRes.progress, cRes)
        const idx = syncIndexFromProgress(pRes.progress, defs)
        setIndex(idx)
        const shouldWelcome = !pRes.progress.welcomeAccepted && !pRes.progress.welcomeDismissed && pRes.progress.status !== 'completed'
        setShowWelcome(shouldWelcome)
        setPanelOpen(!shouldWelcome && pRes.progress.status === 'in_progress')
        setPaused(pRes.progress.status === 'paused')
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not load onboarding')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [auth.id, syncIndexFromProgress])

  useEffect(() => {
    if (refreshKey > 0) { void api.getOnboardingContext().then(setContext).catch(() => {}) }
  }, [refreshKey])

  useEffect(() => {
    if (startSignal <= 0) return
    let active = true
    ;(async () => {
      try {
        const [pRes, cRes] = await Promise.all([api.getOnboardingProgress(), api.getOnboardingContext()])
        if (!active) return
        setProgress(pRes.progress)
        setContext(cRes)
        const defs = buildOnboardingSteps(pRes.progress, cRes)
        setIndex(syncIndexFromProgress(pRes.progress, defs))
        setShowWelcome(false)
        setPanelOpen(true)
        setPaused(false)
        setError(null)
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Could not start guided setup')
      }
    })()
    return () => { active = false }
  }, [startSignal, syncIndexFromProgress])

  const destroyDriver = () => { driverRef.current?.destroy(); driverRef.current = null }

  const highlight = useCallback((s: OnboardingStepDef | undefined) => {
    destroyDriver()
    if (!s?.selector || paused || !panelOpen) return
    const el = document.querySelector(s.selector)
    if (!el) {
      if (s.route && s.route !== routeRef.current) navigateRef.current(s.route)
      return
    }
    const d = driver({ showProgress: false, allowClose: false, allowKeyboardControl: false, overlayClickBehavior: 'none', allowedElements: '.onboarding-panel', stagePadding: 6, steps: [{ element: s.selector, popover: { title: s.title, description: '', showButtons: [], popoverClass: 'onboarding-spotlight' } }] })
    driverRef.current = d
    d.drive()
  }, [paused, panelOpen])

  useEffect(() => { highlight(step); return destroyDriver }, [step, route, panelOpen, paused, highlight])

  useEffect(() => () => destroyDriver(), [])

  const jumpToRoute = (s: OnboardingStepDef) => { if (s.route && s.route !== route) navigate(s.route) }

  const mark = async (kind: 'completed' | 'skipped') => {
    if (!step) return
    setBusy(true); setError(null)
    await loadContext()
    const ctxNow = await api.getOnboardingContext().catch(() => context)
    if (ctxNow) setContext(ctxNow)
    const p = progressRef.current
    const verification = { ...p.verification }
    const completedSteps = Array.from(new Set([...p.completedSteps, ...(kind === 'completed' ? [step.key] : [])]))
    const skippedSteps = Array.from(new Set([...p.skippedSteps, ...(kind === 'skipped' ? [step.key] : [])]))
    verification[step.key] = { status: kind, at: new Date().toISOString(), route }
    const nextIndex = Math.min(index + 1, steps.length - 1)
    const nextStep = steps[nextIndex]
    const isLast = index >= steps.length - 1
    const patch: Partial<OnboardingProgress> = {
      version: TOUR_VERSION,
      status: isLast ? 'completed' : 'in_progress',
      section: nextStep?.section || step.section,
      stepKey: isLast ? step.key : nextStep?.key || step.key,
      completedSteps,
      skippedSteps,
      verification,
      welcomeAccepted: true,
      lastActivityAt: new Date().toISOString(),
      completedAt: isLast ? new Date().toISOString() : null,
    }
    const saved = await persist(patch)
    if (isLast) {
      setPanelOpen(false)
      setPaused(false)
      destroyDriver()
      notice('Onboarding completed. You can restart it anytime from Guided tour.')
    } else {
      setIndex(nextIndex)
      const target = steps[nextIndex]
      if (target?.route) jumpToRoute(target)
      setProgress(saved)
    }
    setBusy(false)
  }

  const verifyAndContinue = async () => {
    if (!step) return
    setBusy(true); setError(null)
    const ctxNow = await api.getOnboardingContext().catch(() => null)
    if (ctxNow) setContext(ctxNow)
    const result = step.verify({ progress: progressRef.current, context: ctxNow || context, route, auth })
    if (!result.ok) {
      setError(result.message || 'Complete this step in the real interface, then click Continue. I only advance after verification.')
      setBusy(false)
      return
    }
    setBusy(false)
    await mark('completed')
  }

  const startGuided = async () => {
    setShowWelcome(false); setPanelOpen(true); setPaused(false); setError(null)
    const first = steps[0]
    const patch: Partial<OnboardingProgress> = { version: TOUR_VERSION, status: 'in_progress', welcomeAccepted: true, welcomeDismissed: false, startedAt: progress.startedAt || new Date().toISOString(), section: first.section, stepKey: first.key }
    await persist(patch)
    if (first.route) jumpToRoute(first)
  }

  const resume = async () => {
    setShowWelcome(false); setPanelOpen(true); setPaused(false)
    await persist({ status: 'in_progress', welcomeAccepted: true, welcomeDismissed: false })
  }

  const pause = async () => { setPaused(true); destroyDriver(); await persist({ status: 'paused' }) }
  const unpause = async () => { setPaused(false); await persist({ status: 'in_progress' }) }
  const skipOnboarding = async () => { setShowWelcome(false); setPanelOpen(false); destroyDriver(); await persist({ status: 'skipped', welcomeDismissed: true, skippedAt: new Date().toISOString() }) }
  const skipStep = async () => { if (!step?.optional) { setError('This step is required. Complete it or use Ask AI for help.'); return } await mark('skipped') }
  const back = async () => { const next = Math.max(0, index - 1); setIndex(next); const s = steps[next]; await persist({ stepKey: s.key, section: s.section, status: 'in_progress' }); if (s.route) jumpToRoute(s) }
  const restart = async () => { setBusy(true); destroyDriver(); await api.resetOnboardingProgress().catch(() => {}); const [pRes, cRes] = await Promise.all([api.getOnboardingProgress(), api.getOnboardingContext().catch(() => null)]); setProgress(pRes.progress); if (cRes) setContext(cRes); setIndex(0); setShowWelcome(true); setPanelOpen(false); setPaused(false); setBusy(false) }
  const exit = async () => { setPanelOpen(false); destroyDriver(); await persist({ status: 'paused' }) }

  const askAi = () => {
    const prompt = step ? `Onboarding help (step: ${step.title}). ${step.explain} What I need to do: ${step.action}. Current route: ${route}.` : 'Help me with Smart Bell onboarding.'
    openHelp(prompt)
  }

  if (loading || !step) return null

  const total = steps.length
  const doneCount = steps.filter((s) => progress.completedSteps.includes(s.key)).length
  const pct = Math.round((doneCount / total) * 100)

  return (
    <>
      {showWelcome && (
        <div className="onboarding-welcome-backdrop" role="dialog" aria-modal="true" aria-label="Welcome to Smart Bell">
          <div className="onboarding-welcome-card">
            <p className="eyebrow">Smart Bell · First-time setup</p>
            <h2>Welcome to Smart Bell Management System</h2>
            <p>Let’s configure your school and learn by doing. I’ll explain each feature, show where it is, then wait while you perform the real action. I only continue after verifying the real result.</p>
            <div className="onboarding-welcome-points">
              <div><strong>Creates real records</strong><span>Timetables, classes, subjects, teachers, rooms and placements you save are real data.</span></div>
              <div><strong>No fake auto-actions</strong><span>I never auto-fill or auto-submit production forms, never auto-publish, and never trigger real bell ringing.</span></div>
              <div><strong>Resume anytime</strong><span>Progress is saved per user and survives refresh, browser restart, and login.</span></div>
            </div>
            {context && (context.counts.timetables > 0 || context.counts.subjects > 0 || context.counts.teachers > 0) && (
              <div className="banner banner-success" role="status">Existing data detected ({context.counts.timetables} timetables, {context.counts.classes} classes, {context.counts.teachers} teachers). The tour will adapt and won’t duplicate records.</div>
            )}
            <div className="onboarding-welcome-actions">
              <button type="button" className="btn btn-primary" onClick={() => void startGuided()} disabled={busy}><Play size={15} aria-hidden="true" /> Start guided setup</button>
              <button type="button" className="btn" onClick={() => void resume()} disabled={busy || !progress.welcomeAccepted}>Resume previous tour</button>
              <button type="button" className="btn" onClick={() => { setShowWelcome(false); setPanelOpen(false); void persist({ welcomeDismissed: true, status: progress.status === 'welcome' ? 'welcome' : progress.status }) }}>Explore the system</button>
              <button type="button" className="btn" onClick={() => void skipOnboarding()} disabled={busy}>Skip onboarding</button>
            </div>
          </div>
        </div>
      )}

      {panelOpen && !showWelcome && (
        <section className="onboarding-panel" aria-label="Guided setup" aria-live="polite" data-step-key={step.key} data-step-route={step.route || ''}>
          <div className="onboarding-panel-head">
            <div>
              <p className="eyebrow">Guided setup · {step.section} · Step {index + 1}/{total}</p>
              <h3>{step.title}</h3>
            </div>
            <div className="onboarding-panel-head-actions">
              <span className="chip">{pct}%</span>
              <button type="button" className="btn-icon" aria-label={paused ? 'Resume tour' : 'Pause tour'} onClick={() => void (paused ? unpause() : pause())}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>
              <button type="button" className="btn-icon" aria-label="Exit onboarding" onClick={() => void exit()}><X size={16} /></button>
            </div>
          </div>
          <div className="onboarding-progress"><span style={{ width: `${pct}%` }} /></div>
          <div className="onboarding-panel-body">
            <p><strong>What this does:</strong> {step.explain}</p>
            <p><strong>Example:</strong> {step.example}</p>
            <p><strong>Your action:</strong> {step.action}</p>
            {step.demoOnly && <p className="onboarding-note">Demonstration only — no real record will be saved by this step.</p>}
            {error && <div className="banner banner-error" role="alert">{error}</div>}
            {paused && <div className="banner" role="status">Tour paused. Resume when you’re ready.</div>}
          </div>
          <div className="onboarding-panel-actions">
            <button type="button" className="btn" onClick={() => void back()} disabled={busy || index === 0}><ChevronLeft size={15} /> Back</button>
            <button type="button" className="btn" onClick={() => void restart()} disabled={busy}><RotateCcw size={15} /> Restart</button>
            <button type="button" className="btn" onClick={() => void skipStep()} disabled={busy || !step.optional}><SkipForward size={15} /> Skip step</button>
            <button type="button" className="btn" onClick={askAi}><CircleHelp size={15} /> Ask AI</button>
            {step.kind === 'confirm' ? (
              <button type="button" className="btn btn-primary" onClick={() => void verifyAndContinue()} disabled={busy || paused}>{busy ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />} {index === total - 1 ? 'Finish' : 'I did this / Continue'}</button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => void verifyAndContinue()} disabled={busy || paused}>{busy ? <Loader2 size={15} className="spin" /> : <ChevronRight size={15} />} Verify & continue</button>
            )}
          </div>
        </section>
      )}
    </>
  )
}
