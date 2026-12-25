import { Clock, Copy, Plus, Trash2, TriangleAlert } from 'lucide-react'
import {
  ACTIVITY_COLORS,
  className,
  orderedPeriods,
  roomName,
  subjectName,
  teacherName,
  type Activity,
  type Conflict,
  type Occurrence,
  type Perspective,
  type RoomMatch,
  type TeacherMatch,
  type Workspace,
} from '../../lib/scheduling'

export type Selection =
  | { kind: 'activity'; id: string }
  | { kind: 'occurrence'; id: string }
  | { kind: 'cell'; dayId: string; periodId: string }
  | null

interface Props {
  ws: Workspace
  selection: Selection
  perspective: Perspective
  resourceId: string
  readOnly: boolean
  conflicts: Conflict[]
  matches: { teachers: TeacherMatch[]; rooms: RoomMatch[] } | null
  onUpdateActivity: (id: string, patch: Partial<Activity>) => void
  onDeleteActivity: (activity: Activity) => void
  onPlaceAuto: (activityId: string) => void
  onUpdateOccurrence: (id: string, patch: Partial<Occurrence>) => void
  onEditOccurrenceTime: (occ: Occurrence) => void
  onDeleteOccurrence: (occ: Occurrence) => void
  onDuplicateOccurrence: (occ: Occurrence) => void
  onPlaceActivity: (activityId: string, dayId: string, periodId: string) => void
  onLoadMatches: (params: { subjectId?: string | null; classId?: string; dayId: string; startPeriodId: string; duration?: number }) => void
}

export function PropertiesPanel({
  ws, selection, perspective, resourceId, readOnly, conflicts, matches,
  onUpdateActivity, onDeleteActivity, onPlaceAuto, onUpdateOccurrence, onEditOccurrenceTime, onDeleteOccurrence,
  onDuplicateOccurrence, onPlaceActivity, onLoadMatches,
}: Props) {
  const activeClasses = ws.classes.filter((c) => c.status !== 'inactive')
  const activeSubjects = ws.subjects.filter((s) => s.isActive)
  const activeTeachers = ws.teachers.filter((t) => t.isActive)
  const activeRooms = ws.rooms.filter((r) => r.isActive)

  if (!selection) {
    return (
      <aside className="sched-panel sched-properties-panel" aria-label="Properties">
        <div className="sched-panel-head"><div><div className="eyebrow">Details</div><h2>Properties</h2></div></div>
        <div className="sched-empty">Select an activity, occurrence, or empty cell to inspect and edit its properties.</div>
      </aside>
    )
  }

  if (selection.kind === 'activity') {
    const a = ws.activities.find((x) => x.id === selection.id)
    if (!a) return null
    const issues = conflicts.filter((c) => c.target?.type === 'activity' && c.target.id === a.id)
    return (
      <aside className="sched-panel sched-properties-panel" aria-label="Activity properties">
        <div className="sched-panel-head"><div><div className="eyebrow">Activity</div><h2>{a.name}</h2></div></div>
        <div className="sched-form">
          <label className="sched-field"><span>Name</span><input className="input" value={a.name} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { name: e.target.value })} /></label>
          <label className="sched-field"><span>Class</span>
            <select className="input" value={a.classId} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { classId: e.target.value })}>
              <option value="">Select class</option>
              {activeClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="sched-field"><span>Subject (optional)</span>
            <select className="input" value={a.subjectId || ''} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { subjectId: e.target.value || null })}>
              <option value="">No subject</option>
              {activeSubjects.map((s) => <option key={s._id} value={s._id}>{s.name}{s.code ? ` (${s.code})` : ''}</option>)}
            </select>
          </label>
          <label className="sched-field"><span>Preferred teacher</span>
            <select className="input" value={a.teacherId || ''} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { teacherId: e.target.value || null })}>
              <option value="">No teacher</option>
              {activeTeachers.map((t) => <option key={t._id} value={t._id}>{t.fullName}</option>)}
            </select>
          </label>
          <label className="sched-field"><span>Preferred room</span>
            <select className="input" value={a.roomId || ''} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { roomId: e.target.value || null })}>
              <option value="">No room</option>
              {activeRooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          <div className="sched-field-row">
            <label className="sched-field"><span>Length (periods)</span><input className="input" type="number" min={1} max={periodCount(ws)} value={a.length} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { length: Math.max(1, Number(e.target.value) || 1) })} /></label>
            <label className="sched-field"><span>Quantity (weekly)</span><input className="input" type="number" min={0} max={50} value={a.quantity} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { quantity: Math.max(0, Number(e.target.value) || 0) })} /></label>
          </div>
          <div className="sched-field"><span>Color</span>
            <div className="sched-color-row">
              {ACTIVITY_COLORS.map((c) => <button key={c} type="button" className={`sched-color-dot ${a.color === c ? 'is-selected' : ''}`} style={{ background: c }} disabled={readOnly} aria-label={`Set color ${c}`} onClick={() => onUpdateActivity(a.id, { color: c })} />)}
            </div>
          </div>
          <label className="sched-check"><input type="checkbox" checked={a.enabled} disabled={readOnly} onChange={(e) => onUpdateActivity(a.id, { enabled: e.target.checked })} /> Enabled</label>
        </div>
        {issues.length > 0 && <ConflictStrip conflicts={issues} />}
        {!readOnly && (
          <div className="sched-panel-actions">
            <button type="button" className="btn btn-primary" onClick={() => onPlaceAuto(a.id)}><Plus size={14} aria-hidden="true" /> Place first free slot</button>
            <button type="button" className="btn" onClick={() => onDeleteActivity(a)}><Trash2 size={14} aria-hidden="true" /> Delete activity</button>
          </div>
        )}
      </aside>
    )
  }

  if (selection.kind === 'occurrence') {
    const occ = ws.occurrences.find((x) => x.id === selection.id)
    if (!occ) return null
    const act = ws.activities.find((a) => a.id === occ.activityId)
    const issues = conflicts.filter((c) => c.target?.type === 'occurrence' && c.target.id === occ.id)
      .concat(conflicts.filter((c) => c.otherOccurrenceId === occ.id))
    const day = ws.days.find((d) => d.id === occ.dayId)
    const period = ws.periods.find((p) => p.id === occ.startPeriodId)
    return (
      <aside className="sched-panel sched-properties-panel" aria-label="Occurrence properties">
        <div className="sched-panel-head"><div><div className="eyebrow">Scheduled occurrence</div><h2>{act?.name || 'Activity'}</h2></div></div>
        <div className="sched-prop-meta">{day?.label} · {period?.name} · {occ.startTime || period?.startTime || '—'}–{occ.endTime || period?.endTime || '—'} · {className(ws, occ.classId)} · {occ.duration} period{occ.duration === 1 ? '' : 's'}</div>
        <div className="sched-form">
          <label className="sched-field"><span>Subject</span>
            <select className="input" value={occ.subjectId || ''} disabled={readOnly} onChange={(e) => onUpdateOccurrence(occ.id, { subjectId: e.target.value || null })}>
              <option value="">No subject</option>
              {activeSubjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </label>
          <label className="sched-field"><span>Teacher</span>
            <select className="input" value={occ.teacherId || ''} disabled={readOnly} onChange={(e) => onUpdateOccurrence(occ.id, { teacherId: e.target.value || null })}>
              <option value="">No teacher</option>
              {activeTeachers.map((t) => <option key={t._id} value={t._id}>{t.fullName}{isQualified(ws, t._id, occ.subjectId) ? ' · qualified' : ''}</option>)}
            </select>
          </label>
          <label className="sched-field"><span>Room</span>
            <select className="input" value={occ.roomId || ''} disabled={readOnly} onChange={(e) => onUpdateOccurrence(occ.id, { roomId: e.target.value || null })}>
              <option value="">No room</option>
              {activeRooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          <label className="sched-check"><input type="checkbox" checked={!!occ.overrides?.qualificationOverride} disabled={readOnly} onChange={(e) => onUpdateOccurrence(occ.id, { overrides: { ...occ.overrides, qualificationOverride: e.target.checked, reason: e.target.checked ? (occ.overrides?.reason || 'Authorized qualification override') : undefined } })} /> Authorized qualification override</label>
          <label className="sched-check"><input type="checkbox" checked={!!occ.overrides?.workloadOverride} disabled={readOnly} onChange={(e) => onUpdateOccurrence(occ.id, { overrides: { ...occ.overrides, workloadOverride: e.target.checked } })} /> Authorized workload override</label>
        </div>
        {occ.overrides?.qualificationOverride && (
          <label className="sched-field"><span>Override reason</span><input className="input" value={occ.overrides.reason || ''} disabled={readOnly} onChange={(e) => onUpdateOccurrence(occ.id, { overrides: { ...occ.overrides, reason: e.target.value } })} /></label>
        )}
        {issues.length > 0 && <ConflictStrip conflicts={issues} />}
        {!readOnly && (
          <div className="sched-panel-actions">
            <button type="button" className="btn" onClick={() => onLoadMatches({ subjectId: occ.subjectId, classId: occ.classId, dayId: occ.dayId, startPeriodId: occ.startPeriodId, duration: occ.duration })}>Find matching teachers & rooms</button>
            {matches && <div className="sched-match-list">
              {matches.teachers.slice(0, 6).map((m) => (
                <div key={m.teacherId} className={`sched-match sched-match-${m.status}`}>
                  <strong>{m.fullName}</strong> <span>{m.status}</span>
                  <div>{m.reason}</div>
                  {m.status !== 'unqualified' && <button type="button" className="btn builder-small-btn" onClick={() => onUpdateOccurrence(occ.id, { teacherId: m.teacherId, overrides: {} })}>Assign</button>}
                </div>
              ))}
              {matches.rooms.map((r) => (
                <div key={r.roomId} className={`sched-match sched-match-${r.status}`}>
                  <strong>{r.name}</strong> <span>{r.status}</span>
                  {r.status === 'available' && <button type="button" className="btn builder-small-btn" onClick={() => onUpdateOccurrence(occ.id, { roomId: r.roomId })}>Assign room</button>}
                </div>
              ))}
            </div>}
            <button type="button" className="btn" onClick={() => onEditOccurrenceTime(occ)}><Clock size={14} aria-hidden="true" /> Edit scheduled time</button>
            <button type="button" className="btn" onClick={() => onDuplicateOccurrence(occ)}><Copy size={14} aria-hidden="true" /> Duplicate occurrence</button>
            <button type="button" className="btn" onClick={() => onDeleteOccurrence(occ)}><Trash2 size={14} aria-hidden="true" /> Remove occurrence</button>
          </div>
        )}
      </aside>
    )
  }

  const day = ws.days.find((d) => d.id === selection.dayId)
  const period = ws.periods.find((p) => p.id === selection.periodId)
  const candidates = ws.activities.filter((a) => a.enabled && (perspective !== 'class' || a.classId === resourceId))
  return (
    <aside className="sched-panel sched-properties-panel" aria-label="Cell properties">
      <div className="sched-panel-head"><div><div className="eyebrow">Empty slot</div><h2>{day?.label} · {period?.name}</h2></div></div>
      <div className="sched-prop-meta">Select an activity to validate and place here.</div>
      {!readOnly && (
        <div className="sched-place-list">
          {candidates.length === 0 ? <div className="sched-empty">No enabled activities for this view. Add an activity first.</div> : candidates.map((a) => (
            <button key={a.id} type="button" className="sched-place-item" style={{ borderInlineStartColor: a.color }} onClick={() => onPlaceActivity(a.id, selection.dayId, selection.periodId)}>
              <strong>{a.name}</strong>
              <span>{subjectName(ws, a.subjectId) || 'No subject'} · {teacherName(ws, a.teacherId) || 'No teacher'} · {roomName(ws, a.roomId) || 'No room'}</span>
            </button>
          ))}
        </div>
      )}
    </aside>
  )
}

function periodCount(ws: Workspace) { return orderedPeriods(ws).length }
function isQualified(ws: Workspace, teacherId: string, subjectId: string | null) {
  if (!subjectId) return true
  return ws.qualifications.some((q) => q.teacherId === teacherId && q.subjectId === subjectId && q.status === 'active')
}
function ConflictStrip({ conflicts }: { conflicts: Conflict[] }) {
  return (
    <div className={`sched-conflict-strip ${conflicts.some((c) => c.severity === 'blocking') ? 'is-blocking' : ''}`}>
      <div className="sched-conflict-head"><TriangleAlert size={14} aria-hidden="true" /> Validation</div>
      <ul>{conflicts.map((c, i) => <li key={i} className={c.severity}><code>{c.code}</code> {c.message}</li>)}</ul>
    </div>
  )
}
