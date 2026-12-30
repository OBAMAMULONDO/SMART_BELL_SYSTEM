import { useCallback, useEffect, useState } from 'react'
import { Activity, Bell, BellOff, CheckCircle2, Clock, Copy, ExternalLink, Radio, Send, ShieldCheck, Volume2, Zap } from 'lucide-react'
import { api, type BellRuleEvent, type DeviceStatus } from '../../lib/api'
import { minutesUntil } from '../../hooks/useRwandaClock'

interface Props {
  status: Record<string, unknown> | null
  deviceStatus: DeviceStatus | null
  clock: { time: string; date: string; hhmm: string }
  onDeviceStatusChange: (value: DeviceStatus) => void
  onGoSchedule: () => void
}

function fmt(value: unknown) {
  if (!value) return '—'
  const d = new Date(String(value))
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString()
}

function isSelfEndpointUrl(input: string, selfOrigins: string[]): boolean {
  const value = input.trim().replace(/\/+$/, '').toLowerCase()
  if (!value) return false
  const origins = [...selfOrigins, window.location.origin]
    .map((origin) => origin.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean)
  if (origins.includes(value)) return true
  try {
    const parsed = new URL(value)
    return origins.some((origin) => {
      try { return new URL(origin).hostname === parsed.hostname } catch { return false }
    })
  } catch {
    return false
  }
}

export function StatusPage({ status, deviceStatus, clock, onDeviceStatusChange, onGoSchedule }: Props) {
  const [endpointDraft, setEndpointDraft] = useState<string | null>(null)
  const [enabledDraft, setEnabledDraft] = useState<boolean | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [selfOrigins, setSelfOrigins] = useState<string[]>([])

  useEffect(() => {
    api.getServerInfo().then((info) => setSelfOrigins(info.selfOrigins || [])).catch(() => {})
  }, [])

  const refresh = useCallback(async () => {
    const res = await api.getDeviceStatus()
    onDeviceStatusChange(res)
    return res
  }, [onDeviceStatusChange])

  useEffect(() => {
    if (!deviceStatus) {
      void refresh().catch((e) => setError(e instanceof Error ? e.message : String(e)))
    }
  }, [deviceStatus, refresh])

  useEffect(() => {
    const id = window.setInterval(() => {
      void refresh().catch(() => {})
    }, 15000)
    return () => window.clearInterval(id)
  }, [refresh])

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label)
    setError('')
    setFeedback('')
    try { await fn() } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setBusy('') }
  }

  const data = deviceStatus
  const endpointUrl = endpointDraft ?? data?.endpointUrl ?? ''
  const endpointEnabled = enabledDraft ?? !!data?.endpointEnabled
  const endpointSelfMatch = isSelfEndpointUrl(endpointUrl, selfOrigins)
  const selfEndpointError = 'That address is this Smart Bell server itself. Enter a separate public ESP32 endpoint URL.'

  const saveEndpoint = () => void run('save', async () => {
    if (endpointSelfMatch) { setError(selfEndpointError); return }
    const res = await api.saveDeviceEndpoint(endpointUrl.trim(), endpointEnabled)
    onDeviceStatusChange(res.device)
    setEndpointDraft(null)
    setEnabledDraft(null)
    setFeedback(endpointEnabled ? 'ESP32 endpoint saved.' : 'ESP32 endpoint saved and push disabled.')
  })

  const testEndpoint = () => void run('test', async () => {
    if (endpointSelfMatch) { setError(selfEndpointError); return }
    const res = await api.testDeviceEndpoint()
    onDeviceStatusChange(res.device)
    setFeedback(res.push.ok ? `ESP32 endpoint reachable (${res.push.latencyMs ?? 0} ms).` : `ESP32 endpoint unreachable: ${res.push.error || res.push.reason || res.push.status || 'failed'}`)
  })

  const command = (action: 'ring' | 'on' | 'off' | 'stop') => void run(action, async () => {
    const res = await api.sendDeviceCommand(action, action === 'ring' ? 3000 : 0)
    onDeviceStatusChange(res.device)
    setFeedback(res.push.ok ? `${action.toUpperCase()} command sent to ESP32.` : `${action.toUpperCase()} command queued for ESP32 poll (push unavailable).`)
  })

  const toggleMaster = () => void run('master', async () => {
    if (!data) return
    const res = await api.setMasterEnabled(!data.masterEnabled)
    onDeviceStatusChange(res.device)
    setFeedback(res.device.masterEnabled ? 'Master bell power enabled.' : 'Master bell power disabled; scheduled rings are silenced.')
  })

  const toggleMuted = (event: BellRuleEvent) => void run(`mute:${event.key}`, async () => {
    const res = await api.setBellEventMuted(event.key, !event.muted)
    onDeviceStatusChange(res.device)
    setFeedback(`${event.day} ${event.startTime} ${event.title}: ${!event.muted ? 'muted' : 'sound enabled'}.`)
  })

  const copyKey = async () => {
    if (!data?.deviceKey) return
    try { await navigator.clipboard.writeText(data.deviceKey); setFeedback('Device key copied.') } catch { setError('Could not copy device key.') }
  }

  const hasActiveSchedule = !!data?.active?.timetableId && !!data?.schedule
  const upcoming = (data?.upcoming || []) as Array<BellRuleEvent & { dayOffset?: number }>
  const nextFromUpcoming = hasActiveSchedule && data?.masterEnabled
    ? (upcoming.find((e) => !e.muted && (e.type === 'period_start' || e.type === 'break_start') && (e.dayOffset ?? 0) === 0 && e.startTime >= clock.hhmm)
      || upcoming.find((e) => !e.muted && (e.type === 'period_start' || e.type === 'break_start') && (e.dayOffset ?? 0) > 0)
      || upcoming.find((e) => !e.muted && (e.type === 'period_start' || e.type === 'break_start'))
      || null)
    : null
  const nextRing = nextFromUpcoming || (hasActiveSchedule ? data?.nextRing || null : null)
  const fallbackNext = !nextRing && hasActiveSchedule && data?.masterEnabled && Array.isArray(status?.todayTimes)
    ? ((status.todayTimes as string[]).find((t) => t >= clock.hhmm) || (status.todayTimes as string[])[0] || null)
    : null
  const nextTime = hasActiveSchedule ? (nextRing?.startTime || fallbackNext || (typeof status?.nextBell === 'string' ? status.nextBell : null)) : null
  const countdown = nextTime ? minutesUntil(nextTime, clock.hhmm) : null

  return (
    <>
      <div className="page-header animate-in">
        <div>
          <p className="eyebrow">Device Status · Bell Rules · Unified ESP32 Endpoint</p>
          <h1>ESP32 Device &amp; Bell Rules</h1>
          <p className="subtitle">One active published timetable drives the ESP32 relay and these bell rules.</p>
        </div>
        <div className="page-header-actions">
          <span className={`status-pill ${data?.online ? '' : 'chip chip-warning'}`}><Radio size={14} aria-hidden="true" /> {data?.online ? 'ESP32 online' : 'ESP32 offline'}</span>
          <button type="button" className="btn" disabled={!!busy} onClick={() => void run('refresh', async () => { await refresh(); setFeedback('Device status refreshed.') })}>Refresh</button>
        </div>
      </div>

      {error && <div className="banner banner-error animate-in" role="alert">{error}</div>}
      {feedback && <div className="banner banner-success animate-in" role="status"><CheckCircle2 size={15} aria-hidden="true" /> {feedback}</div>}

      <div className="metrics animate-in" aria-label="Device metrics" data-tour="device-metrics">
        <div className="metric"><span className="metric-label"><Activity size={14} aria-hidden="true" /> CONNECTION</span><strong className="metric-value">{data?.online ? 'Online' : 'Offline'}</strong></div>
        <div className="metric"><span className="metric-label"><Bell size={14} aria-hidden="true" /> ACTIVE TIMETABLE</span><strong className="metric-value">{data?.active?.timetableId ? `${data.active.name || 'Published'} v${data.active.version ?? '—'}` : 'None'}</strong></div>
        <div className="metric"><span className="metric-label"><Clock size={14} aria-hidden="true" /> NEXT RING</span><strong className="metric-value">{nextTime ? `${nextTime}${countdown != null ? ` (${countdown}m)` : ''}` : 'No schedule'}</strong>{!hasActiveSchedule && <div style={{ marginTop: 6, fontSize: '0.72rem', color: 'var(--color-text-secondary)', display:'grid', gap:6 }}><span>Create a timetable to make the bell ring on your schedule.</span><button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: '0.72rem', width: 'fit-content' }} onClick={() => { window.location.hash = '#/builder?create=1' }}>Create timetable</button></div>}</div>
        <div className="metric"><span className="metric-label"><ShieldCheck size={14} aria-hidden="true" /> SYNC</span><strong className="metric-value">{data?.synchronized ? 'In sync' : data?.pending ? 'Pending' : 'Awaiting'}</strong></div>
      </div>

      <section className="section animate-in" aria-labelledby="active-published" data-tour="active-published">
        <div className="row space">
          <div>
            <h2 id="active-published">Active published timetable &amp; master power</h2>
            <p className="subtitle">Select a verified timetable on Bell Schedule to activate it here and on the ESP32.</p>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className={`btn ${data?.masterEnabled ? 'btn-danger' : 'btn-primary'}`} disabled={!!busy || !data} onClick={toggleMaster}>
              <Zap size={15} aria-hidden="true" /> {data?.masterEnabled ? 'Mute all bells' : 'Enable bells'}
            </button>
            <button type="button" className="btn" onClick={onGoSchedule}><ExternalLink size={15} aria-hidden="true" /> Bell Schedule</button>
          </div>
        </div>
        {data?.active?.timetableId ? (
          <div className="banner banner-success" style={{ marginBlockStart: 14 }}>
            <CheckCircle2 size={15} aria-hidden="true" />
            <div>
              <strong>{data.active.name} · v{data.active.version}</strong>
              <div>
                Checksum {String(data.active.checksum || '').slice(0, 12) || '—'}…
                {data.synchronized ? ' · ESP32 synchronized' : data.pending ? ' · newer version pending ESP32 sync' : ' · awaiting ESP32 sync'}
                {' · '}Master power {data.masterEnabled ? 'on' : 'off'}
              </div>
            </div>
          </div>
        ) : (
          <div className="banner banner-warning" style={{ marginBlockStart: 14, display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            <div>
              <strong>No published timetable is active on the bell yet.</strong>
              <div style={{ marginTop: 4 }}>Create and publish a timetable to make the bell ring on your schedule.</div>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => { window.location.hash = '#/builder?create=1' }}>
              Create timetable
            </button>
          </div>
        )}
      </section>

      <section className="section animate-in" aria-labelledby="esp32-commands" data-tour="esp32-commands">
        <h2 id="esp32-commands" style={{ marginBottom: 6 }}>Send ESP32 commands</h2>
        <p className="subtitle" style={{ marginBottom: 14 }}>Commands are pushed to the saved endpoint and also delivered when the ESP32 polls for its next command. Scheduled bells auto-POST to this endpoint 30s before each active timetable time to cover network delay (server/cron must be running).</p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" disabled={!!busy || !data} onClick={() => command('ring')}><Bell size={15} aria-hidden="true" /> Ring bell (3s)</button>
          <button type="button" className="btn" disabled={!!busy || !data} onClick={() => command('on')}><Volume2 size={15} aria-hidden="true" /> Turn ON</button>
          <button type="button" className="btn" disabled={!!busy || !data} onClick={() => command('off')}><BellOff size={15} aria-hidden="true" /> Turn OFF</button>
          <button type="button" className="btn" disabled={!!busy || !data} onClick={() => command('stop')}>Stop</button>
        </div>
        <dl className="meta-list" style={{ marginBlockStart: 16 }}>
          <div className="meta-item"><dt>Last command</dt><dd>{data?.command && data.command.status !== 'none' ? `${data.command.action} · ${data.command.status}${data.command.ackAt ? ` · ack ${fmt(data.command.ackAt)}` : ''}` : '—'}</dd></div>
          <div className="meta-item"><dt>Last error</dt><dd>{data?.command?.lastError || '—'}</dd></div>
        </dl>
      </section>

      <section className="section animate-in" aria-labelledby="endpoint" data-tour="endpoint">
        <h2 id="endpoint" style={{ marginBottom: 6 }}>Saved ESP32 API endpoint</h2>
        <p className="subtitle" style={{ marginBottom: 14 }}>Loaded on login from the saved backend setting; commands POST here with the device key header.</p>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'end' }}>
          <label className="col" style={{ flex: '1 1 320px', gap: 6 }}>
            <span style={{ fontWeight: 600, fontSize: '0.875rem' }}>Endpoint URL (http:// or https://)</span>
            <input className="input" type="url" aria-label="ESP32 endpoint URL" placeholder="https://bell.example.com/command" value={endpointUrl} onChange={(e) => setEndpointDraft(e.target.value)} />
            <small style={{ color: endpointSelfMatch ? 'var(--danger, #dc2626)' : 'var(--text-muted, #6b7280)', fontSize: '0.78rem' }}>
              {endpointSelfMatch ? selfEndpointError : <>Use a public http(s) URL with no username/password, query, fragment, or custom port — for example <code>https://bell.example.com/command</code>. Private, loopback, and this server&apos;s own address are blocked for security.</>}
            </small>
          </label>
          <label className="row" style={{ gap: 8, alignItems: 'center', paddingBottom: 10 }}>
            <input type="checkbox" checked={endpointEnabled} onChange={(e) => setEnabledDraft(e.target.checked)} aria-label="Enable push endpoint" />
            <span style={{ fontSize: '0.875rem' }}>Push enabled</span>
          </label>
          <button type="button" className="btn btn-primary" disabled={!!busy || !data} onClick={saveEndpoint}>Save endpoint</button>
          <button data-tour="test-endpoint" type="button" className="btn" disabled={!!busy || !endpointUrl.trim() || !data} onClick={testEndpoint}><Send size={15} aria-hidden="true" /> Test connection</button>
        </div>
        <dl className="meta-list" style={{ marginBlockStart: 16 }}>
          <div className="meta-item"><dt>Controller ID</dt><dd>{String(data?.device?.deviceId || status?.controllerId || 'SIM-ESP32-01')}</dd></div>
          <div className="meta-item"><dt>Firmware</dt><dd>{String(data?.device?.firmwareVersion || status?.firmwareVersion || '—')}</dd></div>
          <div className="meta-item"><dt>Wi-Fi / Relay</dt><dd>{String(data?.device?.wifi || 'unknown')} · {String(data?.device?.relayState || 'unknown')}</dd></div>
          <div className="meta-item"><dt>Last ESP32 poll</dt><dd>{fmt(data?.device?.lastPollAt)}</dd></div>
          <div className="meta-item"><dt>Last push</dt><dd>{fmt(data?.device?.lastPushAt)} · {String(data?.device?.lastPushStatus || '—')}</dd></div>
          <div className="meta-item"><dt>Timezone</dt><dd>{data?.timezone || 'Africa/Kigali'}</dd></div>
          <div className="meta-item">
            <dt>Device key</dt>
            <dd className="row" style={{ gap: 8 }}>
              <code>{data?.deviceKey || '—'}</code>
              {data?.deviceKey && <button type="button" className="btn-icon" aria-label="Copy device key" title="Copy device key" onClick={() => void copyKey()}><Copy size={14} aria-hidden="true" /></button>}
            </dd>
          </div>
        </dl>
      </section>

      <section id="bell-rules" data-tour="bell-rules" className="section animate-in" aria-labelledby="rules">
        <div className="row space">
          <div>
            <h2 id="rules">Bell rules · when the bell rings</h2>
            <p className="subtitle">Events come from the active published timetable. Mute or re-enable individual bells below.</p>
          </div>
          <span className="chip">{data?.events?.length || 0} events</span>
        </div>
        {!data?.events?.length ? (
          <div className="sched-empty" style={{ marginBlockStart: 14 }}>No ring events from an active published timetable yet. Activate one on Bell Schedule to see and mute specific bells.</div>
        ) : (
          <div className="table-wrap" style={{ marginBlockStart: 14 }}>
            <table className="schedule-table">
              <caption className="sr-only">Active timetable bell events with mute controls</caption>
              <thead><tr><th scope="col">Day</th><th scope="col">Time</th><th scope="col">Bell event</th><th scope="col">Type</th><th scope="col">Rule</th></tr></thead>
              <tbody>
                {data.events.map((e) => (
                  <tr key={e.key} className={e.muted ? 'is-muted' : ''}>
                    <td>{e.day}</td>
                    <td className="tabular">{e.startTime}{e.endTime ? `–${e.endTime}` : ''}</td>
                    <td>{e.title}</td>
                    <td><span className="chip">{e.type}</span></td>
                    <td>
                      <button type="button" className={`btn ${e.muted ? 'btn-danger' : ''}`} disabled={!!busy} onClick={() => toggleMuted(e)}>
                        {e.muted ? <><Volume2 size={14} aria-hidden="true" /> Sound</> : <><BellOff size={14} aria-hidden="true" /> Mute</>}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
