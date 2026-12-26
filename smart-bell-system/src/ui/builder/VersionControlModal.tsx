import { useCallback, useEffect, useRef, useState } from 'react'
import Swal from 'sweetalert2'
import { AlertTriangle, BellRing, CheckCircle2, Clock, Copy, FileSpreadsheet, History, Plus, RefreshCw, Trash2, X } from 'lucide-react'
import { api, type AuditEvent, type BellStatus, type VersionRecord } from '../../lib/api'
import { useFocusTrap } from '../../hooks/useFocusTrap'

interface Props {
  currentTimetableId: string
  onClose: () => void
  onOpenTimetable: (id: string) => void
  onOpenImport: () => void
  onBellChanged: () => void
}

interface CatalogTimetable {
  _id: string
  name: string
  academicPeriod: string
  status: string
  version: number
  publishedVersion: number | null
  publishedAt: string | null
  archived: boolean
  createdAt: string | null
  updatedAt: string
}

type Tab = 'timetables' | 'versions' | 'bell' | 'audit'

export function VersionControlModal({ currentTimetableId, onClose, onOpenTimetable, onOpenImport, onBellChanged }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, onClose, true)
  const [tab, setTab] = useState<Tab>('timetables')
  const [timetables, setTimetables] = useState<CatalogTimetable[]>([])
  const [versions, setVersions] = useState<VersionRecord[]>([])
  const [bell, setBell] = useState<BellStatus | null>(null)
  const [audit, setAudit] = useState<AuditEvent[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const [catalog, log] = await Promise.all([api.getTimetableCatalog(), api.getAuditEvents(100)])
      setTimetables(catalog.timetables as unknown as CatalogTimetable[])
      setVersions(catalog.versions)
      setBell(catalog.bell)
      setAudit(log.events)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [])

  useEffect(() => {
    const id = window.setTimeout(() => { void load() }, 0)
    return () => window.clearTimeout(id)
  }, [load])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError('')
    try { await action(); await load(); onBellChanged() }
    catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    finally { setBusy(false) }
  }

  const createNew = () => void run(async () => {
    const { value: name } = await Swal.fire({ title: 'New timetable', input: 'text', inputValue: 'New Draft Timetable', showCancelButton: true, confirmButtonText: 'Create' })
    if (!name) return
    const res = await api.createTimetableVersioned({ name: String(name).trim() })
    onOpenTimetable(String(res.timetable._id))
  })

  const rename = (t: CatalogTimetable) => void run(async () => {
    const { value: name } = await Swal.fire({ title: 'Rename timetable', input: 'text', inputValue: t.name, showCancelButton: true, confirmButtonText: 'Rename' })
    if (!name) return
    await api.timetableAction(t._id, 'rename', { name: String(name).trim() })
  })

  const duplicate = (t: CatalogTimetable) => void run(async () => {
    await api.timetableAction(t._id, 'duplicate', {})
  })

  const archive = (t: CatalogTimetable) => void run(async () => {
    const ok = await Swal.fire({ title: `${t.archived ? 'Restore' : 'Archive'} "${t.name}"?`, icon: 'question', showCancelButton: true, confirmButtonText: t.archived ? 'Restore' : 'Archive' })
    if (!ok.isConfirmed) return
    await api.timetableAction(t._id, 'archive', { archived: !t.archived })
  })

  const activate = (timetableId: string, version: number) => void run(async () => {
    const ok = await Swal.fire({ title: `Activate published v${version} on bell?`, text: 'Only the active published version will run on the bell. Drafts are never executed.', icon: 'question', showCancelButton: true, confirmButtonText: 'Activate' })
    if (!ok.isConfirmed) return
    await api.setActiveBellSchedule(timetableId, version)
  })

  const restore = (version: VersionRecord, publish: boolean) => void run(async () => {
    const ok = await Swal.fire({ title: `Restore v${version.version}?`, text: publish ? 'Creates a new published version from this snapshot.' : 'Creates a new working draft from this immutable snapshot; the active bell is unchanged.', icon: 'question', showCancelButton: true, confirmButtonText: 'Restore' })
    if (!ok.isConfirmed) return
    const res = await api.restoreVersion(version._id, publish)
    if (!publish && res.timetable?._id) onOpenTimetable(String(res.timetable._id))
  })

  const syncDevice = () => void run(async () => {
    await api.syncBellDevice({ ok: true, checksum: bell?.schedule?.checksum || '', rtcSync: true })
  })

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Version control and bell configuration">
      <div className="modal-card sched-modal" ref={ref} style={{ maxWidth: '860px', maxHeight: '88vh' }}>
        <div className="modal-head"><div><div className="eyebrow">Version control · Bell</div><h2>Timetables, Published Versions & Bell Sync</h2></div><button type="button" className="btn-icon" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
        <div className="sched-controlbar" style={{ margin: '0 18px' }}>
          {(['timetables', 'versions', 'bell', 'audit'] as Tab[]).map((t) => (
            <button key={t} type="button" className={`pill ${tab === t ? 'is-active' : ''}`} onClick={() => setTab(t)}>
              {t === 'timetables' ? 'Timetables' : t === 'versions' ? 'Published' : t === 'bell' ? 'Bell' : 'Audit'}
            </button>
          ))}
          <div className="sched-controlbar-right"><button type="button" className="btn-icon" title="Refresh" aria-label="Refresh" onClick={() => void load()}><RefreshCw size={15} /></button></div>
        </div>
        <div className="modal-body" style={{ overflowY: 'auto', maxHeight: '58vh' }}>
          {error && <div className="banner banner-error" role="alert"><AlertTriangle size={15} /> {error}</div>}
          {tab === 'timetables' && (
            <>
              <div className="sched-panel-actions" style={{ marginBottom: 12 }}>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={createNew}><Plus size={14} /> New timetable</button>
                <button type="button" className="btn" onClick={onOpenImport}><FileSpreadsheet size={14} /> Import Excel</button>
              </div>
              <div className="sched-place-list">
                {timetables.map((t) => (
                  <div key={t._id} className={`sched-place-item ${t._id === currentTimetableId ? 'is-selected' : ''}`} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <strong>{t.name}</strong>{t.archived && ' · Archived'}
                      <div className="builder-meta">{t.status} · draft v{t.version} · published {t.publishedVersion ? `v${t.publishedVersion}` : 'none'} · created {t.createdAt ? new Date(t.createdAt).toLocaleDateString() : 'unknown'} · {t.academicPeriod || 'No academic period'}</div>
                    </div>
                    <button type="button" className="btn builder-small-btn" disabled={busy} onClick={() => onOpenTimetable(t._id)}>Open</button>
                    <button type="button" className="btn builder-small-btn" disabled={busy} onClick={() => rename(t)}>Rename</button>
                    <button type="button" className="btn builder-small-btn" disabled={busy} onClick={() => duplicate(t)}><Copy size={13} /></button>
                    <button type="button" className="btn builder-small-btn" disabled={busy} onClick={() => archive(t)}><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
            </>
          )}
          {tab === 'versions' && (
            <div className="sched-place-list">
              {versions.length === 0 ? <div className="sched-empty">No published versions yet. Publish a timetable to create an immutable snapshot.</div> : versions.map((v) => (
                <div key={v._id} className="sched-place-item" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <strong>{v.name} · v{v.version}</strong>
                    <div className="builder-meta">{new Date(v.publishedAt).toLocaleString()} · by {v.publishedBy} · checksum {v.checksum.slice(0, 12)}…{v.restorationOf ? ` · restored from v${v.restorationOf}` : ''}</div>
                  </div>
                  <button type="button" className="btn builder-small-btn" disabled={busy || String(bell?.active?.versionId) === v._id} onClick={() => activate(v.timetableId || '', v.version)}>Activate</button>
                  <button type="button" className="btn builder-small-btn" disabled={busy} onClick={() => restore(v, false)}>Restore draft</button>
                  <button type="button" className="btn builder-small-btn" disabled={busy} onClick={() => restore(v, true)}>Republish</button>
                </div>
              ))}
            </div>
          )}
          {tab === 'bell' && bell && (
            <div className="sched-form">
              <div className={`banner ${bell.synchronized ? 'banner-success' : 'banner-error'}`}>
                {bell.synchronized ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                <div><strong>{bell.active.name ? `${bell.active.name} · published v${bell.active.version}` : 'No active published schedule'}</strong>
                  <div>Device {String(bell.device.status)} · last sync {String(bell.device.lastSyncChecksum || 'none').slice(0, 12)} · active checksum {String(bell.schedule?.checksum || 'none').slice(0, 12)} · pending {bell.pending ? String(bell.device.pendingVersion) : 'none'}</div>
                </div>
              </div>
              <label className="sched-field"><span>Active published timetable</span>
                <select className="input" value={bell.active.versionId ? String(bell.active.versionId) : ''} disabled={busy || versions.length === 0} onChange={(e) => { const v = versions.find((x) => x._id === e.target.value); if (v) activate(v.timetableId || '', v.version) }}>
                  <option value="">Select published version</option>
                  {versions.map((v) => <option key={v._id} value={v._id}>{v.name} · v{v.version} ({new Date(v.publishedAt).toLocaleDateString()})</option>)}
                </select>
              </label>
              <button type="button" className="btn" disabled={busy || !bell.schedule} onClick={syncDevice}><BellRing size={14} /> Acknowledge device sync</button>
              <div className="sched-field"><span>Upcoming bell events ({bell.timezone})</span>
                <div className="sched-place-list">
                  {bell.upcoming.length === 0 ? <div className="sched-empty">No scheduled bell events.</div> : bell.upcoming.map((e) => (
                    <div key={e.eventId} className="sched-place-item"><strong>{e.startTime} · {e.title}</strong><span className="builder-meta"><Clock size={12} /> {e.day} · {e.type} · in {e.minutesUntil} min</span></div>
                  ))}
                </div>
              </div>
            </div>
          )}
          {tab === 'audit' && (
            <div className="sched-place-list">
              {audit.map((e) => (
                <div key={e._id} className="sched-place-item"><strong><History size={13} /> {e.action}</strong><span className="builder-meta">{new Date(e.createdAt).toLocaleString()} · {e.actor} · {e.entityType} {e.entityId}</span></div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
