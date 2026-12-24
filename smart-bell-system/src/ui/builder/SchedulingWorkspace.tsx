import { useCallback, useEffect, useMemo, useState } from 'react'
import { DragDropContext, type DropResult, type DragStart } from '@hello-pangea/dnd'
import Swal from 'sweetalert2'
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  Layers,
  Loader2,
  Plus,
  Redo2,
  Save,
  Send,
  SlidersHorizontal,
  Undo2,
  UserPlus,
  Users,
} from 'lucide-react'
import { api } from '../../lib/api'
import {
  activeDays,
  orderedPeriods,
  uid,
  type Activity,
  type AvailabilityRow,
  type ClassItem,
  type Conflict,
  type Occurrence,
  type Perspective,
  type Progress,
  type RoomItem,
  type RoomMatch,
  type SlotEvaluation,
  type Subject,
  type Teacher,
  type TeacherMatch,
  type Workspace,
} from '../../lib/scheduling'
import { ActivityPanel } from './ActivityPanel'
import { WorkspaceGrid } from './WorkspaceGrid'
import { PropertiesPanel, type Selection } from './PropertiesPanel'
import { BottomInfo } from './BottomInfo'
import { ActivityModal, ClassModal, CurriculumModal, RoomModal, SubjectModal, TeacherModal } from './ResourceModals'
import { DaysModal } from './DaysModal'
import { BreakModal } from './BreakModal'
import { PeriodModal } from './PeriodModal'
import { PeriodsManagerModal } from './PeriodsManagerModal'
import { ReorderPeriodsModal } from './ReorderPeriodsModal'

const emptyProgress: Progress = { activities: [], totalRequired: 0, totalScheduled: 0, totalRemaining: 0, percent: 0, requirements: [], teacherWorkload: [] }

function fields(ws: Workspace) {
  return {
    name: ws.name, description: ws.description, academicPeriod: ws.academicPeriod, mode: ws.mode,
    startTime: ws.startTime, endTime: ws.endTime, autoCalculate: ws.autoCalculate,
    curricula: ws.curricula, days: ws.days, periods: ws.periods, breaks: ws.breaks,
    classes: ws.classes, rooms: ws.rooms, activities: ws.activities, occurrences: ws.occurrences,
  }
}

export function SchedulingWorkspace() {
  const [ws, setWs] = useState<Workspace | null>(null)
  const [baseVersion, setBaseVersion] = useState(1)
  const [dirty, setDirty] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [conflicts, setConflicts] = useState<Conflict[]>([])
  const [progress, setProgress] = useState<Progress>(emptyProgress)
  const [slotMap, setSlotMap] = useState<Record<string, SlotEvaluation>>({})
  const [dragInfo, setDragInfo] = useState<{ label: string; color: string } | null>(null)
  const [matches, setMatches] = useState<{ teachers: TeacherMatch[]; rooms: RoomMatch[] } | null>(null)
  const [availability, setAvailability] = useState<AvailabilityRow[] | null>(null)
  const [history, setHistory] = useState<Workspace[]>([])
  const [future, setFuture] = useState<Workspace[]>([])

  const [perspective, setPerspective] = useState<Perspective>('class')
  const [resourceId, setResourceId] = useState('')
  const [selection, setSelection] = useState<Selection>(null)

  const [subjectEdit, setSubjectEdit] = useState<Subject | null | undefined>(undefined)
  const [teacherEdit, setTeacherEdit] = useState<Teacher | null | undefined>(undefined)
  const [classEdit, setClassEdit] = useState<ClassItem | null | undefined>(undefined)
  const [roomEdit, setRoomEdit] = useState<RoomItem | null | undefined>(undefined)
  const [activityEdit, setActivityEdit] = useState<Activity | null | undefined>(undefined)
  const [showCurriculum, setShowCurriculum] = useState(false)
  const [showDays, setShowDays] = useState(false)
  const [showPeriodsManager, setShowPeriodsManager] = useState(false)
  const [showReorder, setShowReorder] = useState(false)
  const [periodEditId, setPeriodEditId] = useState<string | null | undefined>(undefined)
  const [breakEditId, setBreakEditId] = useState<string | null | undefined>(undefined)

  const reload = useCallback(async () => {
    setError(null)
    try {
      const res = await api.getWorkspace()
      setWs(res.workspace)
      setBaseVersion(res.workspace.version)
      setConflicts(res.conflicts)
      setProgress(res.progress)
      setDirty(false)
      setHistory([])
      setFuture([])
      setResourceId((prev) => prev && (res.workspace.classes.some((c) => c.id === prev) || res.workspace.teachers.some((t) => t._id === prev) || res.workspace.rooms.some((r) => r.id === prev))
        ? prev
        : (res.workspace.classes[0]?.id || res.workspace.teachers[0]?._id || res.workspace.rooms[0]?.id || ''))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load scheduling workspace')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void Promise.resolve().then(reload) }, [reload])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(id)
  }, [notice])

  useEffect(() => {
    if (!ws || !dirty) return
    let cancelled = false
    const id = window.setTimeout(() => {
      api.validateWorkspace(fields(ws)).then((res) => {
        if (cancelled) return
        if (Array.isArray(res)) setConflicts(res)
        else {
          setConflicts(res.conflicts || [])
          if ('progress' in res && res.progress) setProgress(res.progress)
        }
      }).catch(() => {})
    }, 220)
    return () => { cancelled = true; window.clearTimeout(id) }
  }, [ws, dirty])

  const progressKey = `${ws?._id || ''}:${ws?.version || 0}`
  useEffect(() => {
    if (!progressKey) return
    api.getProgress().then(setProgress).catch(() => {})
  }, [progressKey])

  const availabilityKey = `${progressKey}:${perspective}:${resourceId}`
  useEffect(() => {
    if (perspective !== 'teacher' || !resourceId) return
    api.getAvailability(resourceId).then((r) => setAvailability(r.matrix)).catch(() => {})
  }, [availabilityKey, perspective, resourceId])

  const readOnly = ws?.status === 'published'
  const currentResources = useMemo(() => {
    if (!ws) return []
    if (perspective === 'class') return ws.classes.filter((c) => c.status !== 'inactive').map((c) => ({ id: c.id, label: c.name }))
    if (perspective === 'teacher') return ws.teachers.filter((t) => t.isActive).map((t) => ({ id: t._id, label: t.fullName }))
    return ws.rooms.filter((r) => r.isActive).map((r) => ({ id: r.id, label: r.name }))
  }, [ws, perspective])

  const changePerspective = (next: Perspective) => {
    setPerspective(next)
    setSelection(null)
    setMatches(null)
    if (!ws) return
    const list = next === 'class' ? ws.classes.filter((c) => c.status !== 'inactive').map((c) => c.id)
      : next === 'teacher' ? ws.teachers.filter((t) => t.isActive).map((t) => t._id)
        : ws.rooms.filter((r) => r.isActive).map((r) => r.id)
    setResourceId(list[0] || '')
  }

  const applyLocal = (next: Workspace, message?: string) => {
    setHistory((h) => [...h.slice(-29), structuredClone(ws!)])
    setFuture([])
    setWs(next)
    setDirty(true)
    if (message) setNotice(message)
  }

  const undo = () => {
    if (!history.length || !ws) return
    const prev = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    setFuture((f) => [structuredClone(ws), ...f])
    setWs(prev)
    setDirty(true)
  }
  const redo = () => {
    if (!future.length || !ws) return
    const next = future[0]
    setFuture((f) => f.slice(1))
    setHistory((h) => [...h, structuredClone(ws)])
    setWs(next)
    setDirty(true)
  }

  const persist = async (silent = false): Promise<Workspace | null> => {
    if (!ws || readOnly || saving) return null
    setSaving(true)
    try {
      const res = await api.saveWorkspace({ ...fields(ws), expectedVersion: baseVersion })
      setWs(res.workspace)
      setBaseVersion(res.workspace.version)
      setConflicts(res.conflicts)
      setProgress(res.progress)
      setDirty(false)
      setHistory([])
      setFuture([])
      if (!silent) setNotice(`Saved · version ${res.workspace.version}`)
      return res.workspace
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      if (message.includes('updated by another session')) {
        const { isConfirmed } = await Swal.fire({ title: 'Concurrent edit detected', text: 'Another session updated this timetable. Reload the latest version?', icon: 'warning', showCancelButton: true, confirmButtonText: 'Reload' })
        if (isConfirmed) await reload()
      } else if (!silent) {
        Swal.fire({ title: 'Could not save', text: message, icon: 'error' })
      }
      return null
    } finally { setSaving(false) }
  }

  const publish = async () => {
    if (!ws || readOnly) return
    if (dirty) { const saved = await persist(true); if (!saved) return }
    try {
      const res = await api.publishWorkspace(baseVersion)
      setWs(res.workspace)
      setBaseVersion(res.workspace.version)
      setNotice('Timetable published')
    } catch (e) { Swal.fire({ title: 'Cannot publish', text: e instanceof Error ? e.message : String(e), icon: 'error' }) }
  }

  const createDraft = async () => {
    try {
      const res = await api.draftWorkspace(baseVersion)
      setWs(res.workspace)
      setBaseVersion(res.workspace.version)
      setDirty(false)
      setNotice('Draft copy created')
    } catch (e) { Swal.fire({ title: 'Could not create draft', text: e instanceof Error ? e.message : String(e), icon: 'error' }) }
  }

  const placeCandidate = async (candidate: Omit<Occurrence, 'id'> & { id?: string }, options?: { excludeId?: string; message?: string }) => {
    if (!ws || readOnly) return false
    try {
      const res = await api.validateWorkspace({ candidate, excludeId: options?.excludeId, workspace: fields(ws) }) as { allowed: boolean; severity: string; conflicts: Conflict[] }
      if (!res.allowed) {
        const blocking = res.conflicts.find((c) => c.severity === 'blocking')
        setNotice(blocking?.message || 'Placement rejected by validation')
        return false
      }
      const occ: Occurrence = { ...candidate, id: options?.excludeId || candidate.id || uid('occ') }
      const occurrences = options?.excludeId
        ? ws.occurrences.map((o) => o.id === options.excludeId ? occ : o)
        : [...ws.occurrences, occ]
      applyLocal({ ...ws, occurrences }, options?.message || (res.severity === 'warning' ? res.conflicts[0]?.message : 'Occurrence placed'))
      setSelection({ kind: 'occurrence', id: occ.id })
      return true
    } catch (e) { setNotice(e instanceof Error ? e.message : String(e)); return false }
  }

  const onDragStart = (start: DragStart) => {
    if (!ws || readOnly) return
    let activityId = ''
    let occurrenceId: string | undefined
    if (start.draggableId.startsWith('activity:')) activityId = start.draggableId.slice(9)
    else if (start.draggableId.startsWith('occ:')) {
      occurrenceId = start.draggableId.slice(4)
      activityId = ws.occurrences.find((o) => o.id === occurrenceId)?.activityId || ''
    }
    const act = ws.activities.find((a) => a.id === activityId)
    if (!act) return
    setDragInfo({ label: act.name, color: act.color })
    setSelection({ kind: 'activity', id: act.id })
    api.evaluateSlots({ activityId, occurrenceId, workspace: fields(ws) }).then((r) => setSlotMap(r.slots)).catch(() => {})
  }

  const onDragEnd = async (result: DropResult) => {
    setDragInfo(null)
    setSlotMap({})
    if (!ws || readOnly || !result.destination) return
    const dest = result.destination.droppableId
    if (!dest.startsWith('slot:')) return
    const [, dayId, periodId] = dest.split(':')
    const sourceId = result.draggableId
    if (sourceId.startsWith('activity:')) {
      const activityId = sourceId.slice(9)
      const act = ws.activities.find((a) => a.id === activityId)
      if (!act) return
      if (perspective === 'class' && act.classId !== resourceId) {
        setNotice(`${act.name} belongs to a different class`)
        return
      }
      await placeCandidate({
        activityId,
        classId: perspective === 'class' ? resourceId : act.classId,
        subjectId: act.subjectId,
        teacherId: perspective === 'teacher' ? resourceId : act.teacherId,
        roomId: perspective === 'room' ? resourceId : act.roomId,
        dayId, startPeriodId: periodId, duration: act.length, overrides: {},
      })
    } else if (sourceId.startsWith('occ:')) {
      const occId = sourceId.slice(4)
      const occ = ws.occurrences.find((o) => o.id === occId)
      if (!occ) return
      await placeCandidate({ ...occ, dayId, startPeriodId: periodId }, { excludeId: occId, message: 'Occurrence moved' })
    }
  }

  const updateActivity = (id: string, patch: Partial<Activity>) => {
    if (!ws || readOnly) return
    applyLocal({ ...ws, activities: ws.activities.map((a) => a.id === id ? { ...a, ...patch } : a) })
  }
  const addActivity = (data: Omit<Activity, 'id'>) => {
    if (!ws || readOnly) return
    const activity: Activity = { ...data, id: uid('act') }
    applyLocal({ ...ws, activities: [...ws.activities, activity] }, `Added ${activity.name}`)
    setSelection({ kind: 'activity', id: activity.id })
  }
  const updateExistingActivity = (data: Omit<Activity, 'id'>) => {
    if (!ws || readOnly || !activityEdit) return
    applyLocal({ ...ws, activities: ws.activities.map((a) => a.id === activityEdit.id ? { ...a, ...data } : a) }, 'Activity updated')
  }
  const deleteActivity = (a: Activity) => {
    if (!ws || readOnly) return
    void Swal.fire({ title: `Delete "${a.name}"?`, text: 'Scheduled occurrences for this activity will also be removed.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete' }).then((r) => {
      if (!r.isConfirmed) return
      applyLocal({ ...ws, activities: ws.activities.filter((x) => x.id !== a.id), occurrences: ws.occurrences.filter((o) => o.activityId !== a.id) }, 'Activity removed')
      setSelection(null)
    })
  }

  const updateOccurrence = (id: string, patch: Partial<Occurrence>) => {
    if (!ws || readOnly) return
    const occ = ws.occurrences.find((o) => o.id === id)
    if (!occ) return
    void placeCandidate({ ...occ, ...patch }, { excludeId: id, message: 'Occurrence updated' })
  }
  const deleteOccurrence = (occ: Occurrence) => {
    if (!ws || readOnly) return
    applyLocal({ ...ws, occurrences: ws.occurrences.filter((o) => o.id !== occ.id) }, 'Occurrence removed')
    setSelection(null)
  }
  const duplicateOccurrence = async (occ: Occurrence) => {
    if (!ws || readOnly) return
    const days = activeDays(ws)
    const periods = orderedPeriods(ws)
    const startIdx = days.findIndex((d) => d.id === occ.dayId)
    const periodIdx = periods.findIndex((p) => p.id === occ.startPeriodId)
    const evaluated = await api.evaluateSlots({ activityId: occ.activityId, workspace: fields(ws) }).catch(() => null)
    for (let d = Math.max(0, startIdx); d < days.length; d++) {
      for (let p = d === startIdx ? Math.max(0, periodIdx + 1) : 0; p < periods.length; p++) {
        const key = `${days[d].id}:${periods[p].id}`
        if (evaluated?.slots[key]?.severity === 'blocked') continue
        const ok = await placeCandidate({ ...occ, id: uid('occ'), dayId: days[d].id, startPeriodId: periods[p].id, overrides: {} }, { message: 'Occurrence duplicated' })
        if (ok) return
      }
    }
    setNotice('No valid slot available to duplicate this occurrence')
  }

  const placeAuto = async (activityId: string) => {
    if (!ws || readOnly) return
    const act = ws.activities.find((a) => a.id === activityId)
    if (!act) return
    const evaluated = await api.evaluateSlots({ activityId, workspace: fields(ws) }).catch(() => null)
    if (!evaluated) return
    for (const day of activeDays(ws)) {
      for (const period of orderedPeriods(ws)) {
        const key = `${day.id}:${period.id}`
        if (evaluated.slots[key]?.severity === 'blocked') continue
        const ok = await placeCandidate({
          activityId, classId: perspective === 'class' ? resourceId : act.classId,
          subjectId: act.subjectId,
          teacherId: perspective === 'teacher' ? resourceId : act.teacherId,
          roomId: perspective === 'room' ? resourceId : act.roomId,
          dayId: day.id, startPeriodId: period.id, duration: act.length, overrides: {},
        })
        if (ok) return
      }
    }
    setNotice('No valid slot found for this activity')
  }

  const applyCalculated = async (next: Workspace, significant = false) => {
    const res = await api.calculateWorkspace(next)
    if (significant && res.changes.length) {
      const { isConfirmed } = await Swal.fire({
        title: `Recalculate ${res.changes.length} time${res.changes.length === 1 ? '' : 's'}?`,
        html: res.changes.slice(0, 8).map((c) => `${c.name}: ${c.before || '—'} → ${c.after}`).join('<br>'),
        icon: 'question', showCancelButton: true, confirmButtonText: 'Recalculate',
      })
      if (!isConfirmed) return
    }
    applyLocal(res.workspace, res.changes.length ? `Recalculated ${res.changes.length} time${res.changes.length === 1 ? '' : 's'}` : undefined)
  }

  const saveSubject = async (data: Record<string, unknown>) => {
    await api.saveSubject(data as Partial<Subject>)
    await reload()
    setNotice('Subject saved')
  }
  const saveTeacher = async (data: Record<string, unknown>, quals: string[]) => {
    await api.saveTeacher({ ...(data as Partial<Teacher>), qualifications: quals })
    await reload()
    setNotice('Teacher saved')
  }
  const saveClass = async (data: Record<string, unknown>, reqs: { subjectId: string; requiredPeriodsPerWeek: number }[]) => {
    const current = dirty ? await persist(true) : ws
    if (!current) return
    const id = String(data.id || uid('cls'))
    const classes: ClassItem[] = data.id ? current.classes.map((c) => c.id === id ? { ...c, ...data } as ClassItem : c)
      : [...current.classes, { id, name: String(data.name), code: String(data.code || ''), curriculumId: data.curriculumId || null, status: data.status || 'active' } as ClassItem]
    await api.saveWorkspace({ ...fields(current), classes, expectedVersion: baseVersion })
    await api.saveRequirements(id, reqs)
    await reload()
    if (!resourceId) setResourceId(id)
    setNotice('Class saved')
  }
  const saveRoom = (data: Record<string, unknown>) => {
    if (!ws) return
    const id = String(data.id || uid('room'))
    const rooms: RoomItem[] = data.id
      ? ws.rooms.map((r) => r.id === id ? { ...r, ...data } as RoomItem : r)
      : [...ws.rooms, { id, name: String(data.name), capacity: data.capacity as number | null, type: String(data.type || ''), isActive: data.isActive !== false }]
    applyLocal({ ...ws, rooms }, 'Room saved')
  }
  const deleteSubject = async (s: Subject) => {
    const res = await api.deleteSubject(s._id)
    await reload()
    setNotice(res.deactivated ? `Subject "${s.name}" deactivated (in use)` : `Subject "${s.name}" deleted`)
  }

  if (loading && !ws) return <div className="state-box"><div className="state-icon"><Loader2 size={24} className="spinner" aria-hidden="true" /></div><p>Loading scheduling workspace...</p></div>
  if (error && !ws) return <div className="banner banner-error" role="alert">{error}</div>
  if (!ws) return null

  const blocking = conflicts.filter((c) => c.severity === 'blocking')
  const teacherQualifications = (t: Teacher) => ws.qualifications.filter((q) => q.teacherId === t._id && q.status === 'active').map((q) => q.subjectId)

  return (
    <div className="sched-workspace animate-in">
      <div className="sched-topbar">
        <div className="sched-topbar-title">
          <div className="eyebrow">Smart Bell · Timetable Builder</div>
          <h1>{ws.name}</h1>
          <span className={`builder-status status-pill ${ws.status}`}>{ws.status}</span>
          {dirty && <span className="sched-dirty">Unsaved changes</span>}
        </div>
        <div className="sched-topbar-actions">
          <button type="button" className="btn-icon" title="Undo" aria-label="Undo" disabled={!history.length || !!readOnly} onClick={undo}><Undo2 size={16} aria-hidden="true" /></button>
          <button type="button" className="btn-icon" title="Redo" aria-label="Redo" disabled={!future.length || !!readOnly} onClick={redo}><Redo2 size={16} aria-hidden="true" /></button>
          <button type="button" className="btn" disabled={!!readOnly || saving || !dirty} onClick={() => void persist()}><Save size={15} aria-hidden="true" /> Save</button>
          <button type="button" className="btn btn-primary" disabled={!!readOnly || saving || blocking.length > 0} onClick={() => void publish()}><Send size={15} aria-hidden="true" /> Publish</button>
          {readOnly && <button type="button" className="btn" onClick={() => void createDraft()}><Copy size={15} aria-hidden="true" /> Create Draft</button>}
          <button type="button" className="btn" disabled title="Automatic scheduling is a future enhancement"><Layers size={15} aria-hidden="true" /> Automatic (Future)</button>
        </div>
      </div>

      {notice && <div className={`banner ${blocking.length ? 'banner-error' : 'banner-success'} builder-notice`} role="status"><CheckCircle2 size={16} aria-hidden="true" /> {notice}</div>}
      {blocking.length > 0 && <div className="banner banner-error builder-notice" role="alert"><AlertTriangle size={16} aria-hidden="true" /> {blocking.length} blocking conflict{blocking.length === 1 ? '' : 's'} must be resolved before saving or publishing.</div>}

      <div className="sched-controlbar">
        <div className="sched-perspective" role="group" aria-label="Resource perspective">
          {(['class', 'teacher', 'room'] as Perspective[]).map((p) => (
            <button key={p} type="button" className={`pill ${perspective === p ? 'is-active' : ''}`} onClick={() => changePerspective(p)}>
              {p === 'class' ? <Users size={14} aria-hidden="true" /> : p === 'teacher' ? <UserPlus size={14} aria-hidden="true" /> : <Building2 size={14} aria-hidden="true" />}
              {p[0].toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
        <select className="input builder-select" aria-label="Select resource" value={resourceId} onChange={(e) => { setResourceId(e.target.value); setSelection(null); setMatches(null) }}>
          {currentResources.length === 0 ? <option value="">No {perspective}s yet</option> : currentResources.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <select className="input sched-mode-select" aria-label="Timetable mode" value={ws.mode} disabled={!!readOnly} onChange={(e) => applyLocal({ ...ws, mode: e.target.value })}>
          <option value="regular">Regular</option><option value="exam">Exam</option><option value="half-day">Half day</option><option value="holiday">Holiday</option>
        </select>
        <div className="sched-controlbar-right">
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setSubjectEdit(null)}><BookOpen size={14} aria-hidden="true" /> Subject</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setTeacherEdit(null)}><UserPlus size={14} aria-hidden="true" /> Teacher</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setClassEdit(null)}><Users size={14} aria-hidden="true" /> Class</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setRoomEdit(null)}><Building2 size={14} aria-hidden="true" /> Room</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setShowCurriculum(true)}><Layers size={14} aria-hidden="true" /> Curriculum</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setShowDays(true)}><CalendarDays size={14} aria-hidden="true" /> Days</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setShowPeriodsManager(true)}><SlidersHorizontal size={14} aria-hidden="true" /> Periods</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setBreakEditId(null)}><Clock size={14} aria-hidden="true" /> Break</button>
          <button type="button" className="pill" disabled={!!readOnly} onClick={() => setShowReorder(true)}>Reorder</button>
        </div>
      </div>

      <DragDropContext onDragStart={onDragStart} onDragEnd={(r) => void onDragEnd(r)}>
        <div className="sched-main">
          <ActivityPanel
            ws={ws} progress={progress.activities} readOnly={!!readOnly}
            selectedActivityId={selection?.kind === 'activity' ? selection.id : null}
            onSelect={(a) => { setSelection({ kind: 'activity', id: a.id }); setMatches(null) }}
            onAdd={() => setActivityEdit(null)}
            onEdit={(a) => setActivityEdit(a)}
            onDelete={deleteActivity}
          />
          <section className="sched-center">
            <div className="sched-center-head">
              <strong>{currentResources.find((r) => r.id === resourceId)?.label || 'No resource selected'}</strong>
              <span className="builder-meta">{ws.startTime}–{ws.endTime} · {activeDays(ws).length} days · {orderedPeriods(ws).length} periods · Drag activities or occurrences between cells</span>
            </div>
            <WorkspaceGrid
              ws={ws} perspective={perspective} resourceId={resourceId} readOnly={!!readOnly}
              slotMap={slotMap} conflicts={conflicts}
              selectedOccurrenceId={selection?.kind === 'occurrence' ? selection.id : null}
              onSelectOccurrence={(o) => { setSelection({ kind: 'occurrence', id: o.id }); setMatches(null) }}
              onSelectCell={(dayId, periodId) => { setSelection({ kind: 'cell', dayId, periodId }); setMatches(null) }}
              onEditBreak={(id) => setBreakEditId(id)}
              onEditPeriod={(id) => setPeriodEditId(id)}
            />
            <BottomInfo
              progress={progress} conflicts={conflicts} availability={perspective === 'teacher' ? availability : null}
              teacherLabel={perspective === 'teacher' ? ws.teachers.find((t) => t._id === resourceId)?.fullName || '' : ''}
            />
          </section>
          <PropertiesPanel
            ws={ws} selection={selection} perspective={perspective} resourceId={resourceId}
            readOnly={!!readOnly} conflicts={conflicts} matches={matches}
            onUpdateActivity={updateActivity} onDeleteActivity={deleteActivity} onPlaceAuto={(id) => void placeAuto(id)}
            onUpdateOccurrence={updateOccurrence} onDeleteOccurrence={deleteOccurrence}
            onDuplicateOccurrence={(o) => void duplicateOccurrence(o)}
            onPlaceActivity={(activityId, dayId, periodId) => {
              const act = ws.activities.find((a) => a.id === activityId)
              if (!act) return
              void placeCandidate({
                activityId, classId: perspective === 'class' ? resourceId : act.classId,
                subjectId: act.subjectId,
                teacherId: perspective === 'teacher' ? resourceId : act.teacherId,
                roomId: perspective === 'room' ? resourceId : act.roomId,
                dayId, startPeriodId: periodId, duration: act.length, overrides: {},
              })
            }}
            onLoadMatches={(params) => api.getMatches({ ...params, workspace: fields(ws) }).then(setMatches).catch(() => {})}
          />
        </div>
      </DragDropContext>

      {dragInfo && (
        <div className="builder-drag-preview" style={{ background: dragInfo.color }}>
          <Plus size={14} aria-hidden="true" /> {dragInfo.label}
        </div>
      )}

      {subjectEdit !== undefined && <SubjectModal initial={subjectEdit} curricula={ws.curricula} onClose={() => setSubjectEdit(undefined)} onSave={saveSubject} onDelete={(s) => void deleteSubject(s)} />}
      {teacherEdit !== undefined && <TeacherModal initial={teacherEdit} initialQualifications={teacherEdit ? teacherQualifications(teacherEdit) : []} subjects={ws.subjects} days={ws.days} periods={orderedPeriods(ws)} onClose={() => setTeacherEdit(undefined)} onSave={saveTeacher} />}
      {classEdit !== undefined && <ClassModal initial={classEdit} curricula={ws.curricula} subjects={ws.subjects} requirements={classEdit ? ws.requirements.filter((r) => r.classId === classEdit.id) : []} onClose={() => setClassEdit(undefined)} onSave={saveClass} />}
      {roomEdit !== undefined && <RoomModal initial={roomEdit} onClose={() => setRoomEdit(undefined)} onSave={saveRoom} />}
      {activityEdit !== undefined && <ActivityModal initial={activityEdit} ws={ws} onClose={() => setActivityEdit(undefined)} onSave={activityEdit ? updateExistingActivity : addActivity} />}
      {showCurriculum && <CurriculumModal onClose={() => setShowCurriculum(false)} onSave={({ name, type }) => applyLocal({ ...ws, curricula: [...ws.curricula, { id: uid('curr'), name, type, isActive: true }] }, 'Curriculum added')} />}
      {showDays && <DaysModal days={ws.days} onClose={() => setShowDays(false)} onSave={(days) => { setShowDays(false); void applyCalculated({ ...ws, days, occurrences: ws.occurrences.filter((o) => days.some((d) => d.id === o.dayId)) }) }} />}
      {showPeriodsManager && <PeriodsManagerModal periods={orderedPeriods(ws)} onClose={() => setShowPeriodsManager(false)} onAdd={() => { setShowPeriodsManager(false); setPeriodEditId(null) }} onEdit={(p) => { setShowPeriodsManager(false); setPeriodEditId(p.id) }} onToggle={(p) => { setShowPeriodsManager(false); void applyCalculated({ ...ws, periods: ws.periods.map((x) => x.id === p.id ? { ...x, enabled: x.enabled === false } : x) }) }} onDelete={(p) => { void Swal.fire({ title: `Delete ${p.name}?`, text: 'Occurrences starting in this period will be removed.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete' }).then((r) => { if (r.isConfirmed) { setShowPeriodsManager(false); void applyCalculated({ ...ws, periods: ws.periods.filter((x) => x.id !== p.id), breaks: ws.breaks.map((b) => b.afterPeriodId === p.id ? { ...b, afterPeriodId: null } : b), occurrences: ws.occurrences.filter((o) => o.startPeriodId !== p.id) }, true) } }) }} />}
      {showReorder && <ReorderPeriodsModal periods={orderedPeriods(ws)} onClose={() => setShowReorder(false)} onReorder={(periods) => { setShowReorder(false); void applyCalculated({ ...ws, periods }, true) }} />}
      {periodEditId !== undefined && <PeriodModal period={ws.periods.find((p) => p.id === periodEditId) || null} defaultStart={orderedPeriods(ws).length ? orderedPeriods(ws)[orderedPeriods(ws).length - 1].endTime : ws.startTime} onClose={() => setPeriodEditId(undefined)} onSave={(p) => { const exists = ws.periods.some((x) => x.id === p.id); setPeriodEditId(undefined); void applyCalculated({ ...ws, periods: exists ? ws.periods.map((x) => x.id === p.id ? p : x) : [...ws.periods, { ...p, order: ws.periods.length }] }, true)     }} />}
      {breakEditId !== undefined && <BreakModal breakItem={ws.breaks.find((b) => b.id === breakEditId) || null} periods={orderedPeriods(ws)} defaultStart={orderedPeriods(ws).length ? orderedPeriods(ws)[orderedPeriods(ws).length - 1].endTime : ws.startTime} onClose={() => setBreakEditId(undefined)} onSave={(b) => { const exists = ws.breaks.some((x) => x.id === b.id); setBreakEditId(undefined); void applyCalculated({ ...ws, breaks: exists ? ws.breaks.map((x) => x.id === b.id ? b : x) : [...ws.breaks, b] }, true) }} onDelete={breakEditId ? (b) => { setBreakEditId(undefined); void applyCalculated({ ...ws, breaks: ws.breaks.filter((x) => x.id !== b.id) }, true) } : undefined} />}
    </div>
  )
}
