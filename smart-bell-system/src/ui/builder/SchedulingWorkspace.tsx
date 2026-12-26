import { useCallback, useEffect, useMemo, useState } from 'react'
import { DragDropContext, type DropResult, type DragStart } from '@hello-pangea/dnd'
import Swal from 'sweetalert2'
import {
  AlertTriangle,
  BellRing,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Copy,
  FileSpreadsheet,
  FileText,
  Layers,
  Loader2,
  Plus,
  Redo2,
  Save,
  Send,
  SlidersHorizontal,
  Trash2,
  Undo2,
  UserPlus,
  Users,
  X,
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
import { VersionControlModal } from './VersionControlModal'
import { ExcelImportModal } from './ExcelImportModal'
import { ReportsModal } from './ReportsModal'
import { TimeChangeModal } from './TimeChangeModal'
import { BuilderEmptyState } from './BuilderEmptyState'
import type { CreateTimetableInput } from './CreateTimetableModal'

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
  const [timetableId, setTimetableId] = useState('')
  const [baseVersion, setBaseVersion] = useState(1)
  const [timingWarning, setTimingWarning] = useState<string | null>(null)
  const [showVersionControl, setShowVersionControl] = useState(false)
  const [showExcelImport, setShowExcelImport] = useState(false)
  const [showReports, setShowReports] = useState(false)
  const [showSetupGuide, setShowSetupGuide] = useState(true)
  const [timeEditOccurrence, setTimeEditOccurrence] = useState<Occurrence | null>(null)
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

  const loadTimetable = useCallback(async (id: string) => {
    setError(null)
    try {
      const res = await api.loadTimetableVersioned(id)
      const next = res.workspace
      setWs(next)
      setTimetableId(id)
      setBaseVersion(Number(res.timetable.version || next.version || 1))
      setConflicts(res.validation.conflicts)
      setProgress(res.validation.progress || emptyProgress)
      setDirty(false)
      setHistory([])
      setFuture([])
      setSelection(null)
      setResourceId((prev) => prev && (next.classes.some((c) => c.id === prev) || next.teachers.some((t) => t._id === prev) || next.rooms.some((r) => r.id === prev))
        ? prev
        : (next.classes[0]?.id || next.teachers[0]?._id || next.rooms[0]?.id || ''))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load timetable')
    } finally { setLoading(false) }
  }, [])

  const reload = useCallback(async () => {
    try {
      const catalog = await api.getTimetableCatalog()
      const active = catalog.timetables.find((t) => String(t._id) === timetableId && !t.archived)
        || catalog.timetables.find((t) => !t.archived)
        || catalog.timetables[0]
      if (active) await loadTimetable(String(active._id))
      else { setWs(null); setLoading(false) }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load timetable catalog')
      setLoading(false)
    }
  }, [timetableId, loadTimetable])

  useEffect(() => {
    let cancelled = false
    api.getTimetableCatalog().then((catalog) => {
      if (cancelled) return
      const active = catalog.timetables.find((t) => !t.archived) || catalog.timetables[0]
      if (active) void loadTimetable(String(active._id))
      else setLoading(false)
    }).catch((e) => { if (!cancelled) { setError(e instanceof Error ? e.message : 'Could not load timetable catalog'); setLoading(false) } })
    return () => { cancelled = true }
  }, [loadTimetable])
  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(id)
  }, [notice])

  useEffect(() => {
    if (!ws || !dirty) return
    let cancelled = false
    const id = window.setTimeout(() => {
      if (!timetableId) return
      api.validateMove(timetableId, { workspace: fields(ws) }).then((res) => {
        if (cancelled) return
        setConflicts(res.conflicts || [])
        if (res.progress) setProgress(res.progress)
      }).catch(() => {})
    }, 220)
    return () => { cancelled = true; window.clearTimeout(id) }
  }, [ws, dirty, timetableId])

  const progressKey = `${ws?._id || ''}:${ws?.version || 0}`
  useEffect(() => {
    if (!progressKey) return
    if (timetableId) api.getTimetableProgress(timetableId).then(setProgress).catch(() => {})
  }, [progressKey, timetableId])

  const availabilityKey = `${progressKey}:${perspective}:${resourceId}`
  useEffect(() => {
    if (perspective !== 'teacher' || !resourceId) return
    if (timetableId) api.getTimetableAvailability(timetableId, resourceId).then((r) => setAvailability(r.matrix)).catch(() => {})
  }, [availabilityKey, perspective, resourceId, timetableId])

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
    if (!ws || readOnly || saving || !timetableId) return null
    setSaving(true)
    try {
      const res = await api.saveTimetableVersioned(timetableId, { ...fields(ws), expectedVersion: baseVersion })
      setWs(res.workspace)
      setBaseVersion(Number(res.timetable.version || res.workspace.version || baseVersion + 1))
      setConflicts(res.conflicts)
      setDirty(false)
      setHistory([])
      setFuture([])
      if (!silent) setNotice(`Saved · draft version ${baseVersion + 1}`)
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
    if (!ws || readOnly || !timetableId) return
    if (dirty) { const saved = await persist(true); if (!saved) return }
    const ok = await Swal.fire({ title: 'Publish timetable?', text: 'Creates an immutable published version. The active bell schedule will not change until you explicitly activate this version.', icon: 'question', showCancelButton: true, confirmButtonText: 'Publish' })
    if (!ok.isConfirmed) return
    try {
      const res = await api.publishTimetableVersioned(timetableId, baseVersion)
      setNotice(`Published v${res.version.version} (${res.checksum.slice(0, 10)}…)`)
      await loadTimetable(timetableId)
    } catch (e) { Swal.fire({ title: 'Cannot publish', text: e instanceof Error ? e.message : String(e), icon: 'error' }) }
  }

  const createFromEmpty = async (input: CreateTimetableInput) => {
    const days = input.days.map((dayOfWeek, index) => ({ id: `day-${dayOfWeek}`, dayOfWeek, label: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dayOfWeek], enabled: true, order: index }))
    const res = await api.createTimetableVersioned({ ...input, days })
    setNotice('Timetable created')
    await loadTimetable(String(res.timetable._id))
  }

  const deleteCurrentTimetable = async () => {
    if (!timetableId) return
    const published = ws?.status === 'published'
    const confirm = await Swal.fire({
      title: `Delete "${ws?.name || 'this timetable'}"?`,
      html: `This permanently removes the ${published ? 'published timetable, its published versions' : 'draft timetable'} from the database.${dirty ? ' Unsaved changes will be discarded.' : ''} The active bell schedule, if set to this timetable, will be cleared and the device will keep its last synchronized schedule.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete timetable',
      confirmButtonColor: '#dc2626',
    })
    if (!confirm.isConfirmed) return
    try {
      await api.deleteTimetableVersioned(timetableId)
      setTimetableId('')
      setWs(null)
      setDirty(false)
      setHistory([])
      setFuture([])
      setSelection(null)
      setShowSetupGuide(true)
      setNotice('Timetable deleted')
    } catch (e) {
      Swal.fire({ title: 'Could not delete timetable', text: e instanceof Error ? e.message : String(e), icon: 'error' })
    }
  }

  const createDraft = async () => {
    if (!timetableId) return
    try {
      const res = await api.timetableAction(timetableId, 'duplicate', {})
      await loadTimetable(String(res.timetable._id))
      setNotice('Editable draft copy created; active bell unchanged')
    } catch (e) { Swal.fire({ title: 'Could not create draft', text: e instanceof Error ? e.message : String(e), icon: 'error' }) }
  }

  const placeCandidate = async (candidate: Omit<Occurrence, 'id'> & { id?: string }, options?: { excludeId?: string; message?: string }) => {
    if (!ws || readOnly || !timetableId) return false
    setTimingWarning(null)
    try {
      const res = await api.validateMove(timetableId, { candidate, excludeId: options?.excludeId, workspace: fields(ws) })
      if (!res.allowed) {
        const impossible = res.conflicts.find((c) => c.code === 'IMPOSSIBLE_TIMING')
        const blocking = res.conflicts.find((c) => c.severity === 'blocking')
        if (impossible) setTimingWarning(impossible.message)
        else setNotice(blocking?.message || 'Placement rejected by validation')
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
    if (!ws || readOnly || !timetableId) return
    if (dirty && !(await persist(true))) return
    const body = { periods: next.periods, breaks: next.breaks, startTime: next.startTime, endTime: next.endTime, occurrences: next.occurrences, expectedVersion: baseVersion }
    if (significant) {
      const preview = await api.previewPeriodChange(timetableId, { ...body, confirm: false })
      const changes = preview.preview?.changes || []
      const affected = preview.preview?.affected || []
      const { isConfirmed } = await Swal.fire({
        title: `Apply shared time change (${changes.length} change${changes.length === 1 ? '' : 's'}, ${affected.length} occurrence${affected.length === 1 ? '' : 's'} affected)?`,
        html: changes.slice(0, 8).map((c) => `${c.name}: ${c.before || '—'} → ${c.after}`).join('<br>'),
        icon: 'question', showCancelButton: true, confirmButtonText: 'Apply',
      })
      if (!isConfirmed) return
      if (preview.preview?.blocking?.length) {
        setNotice(preview.preview.blocking[0].message || 'Blocking timing conflict')
        return
      }
      const applied = await api.previewPeriodChange(timetableId, { ...body, confirm: true })
      setWs(applied.workspace)
      setBaseVersion(Number(applied.timetable?.version || applied.workspace.version || baseVersion + 1))
      setConflicts(applied.conflicts || [])
      setDirty(false)
      setHistory([])
      setFuture([])
      setNotice(`Shared time change applied · ${affected.length} occurrence${affected.length === 1 ? '' : 's'} updated`)
      return
    }
    const res = await api.calculateTimetableVersioned(timetableId, next)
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
    const saved = await api.saveTimetableVersioned(timetableId, { ...fields(current), classes, expectedVersion: baseVersion })
    setWs(saved.workspace)
    setBaseVersion(Number(saved.timetable.version || saved.workspace.version || baseVersion + 1))
    setConflicts(saved.conflicts)
    setDirty(false)
    setHistory([])
    setFuture([])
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
  if (!ws) return (
    <>
      <BuilderEmptyState onCreate={createFromEmpty} onImport={() => setShowExcelImport(true)} />
      {showExcelImport && <ExcelImportModal onClose={() => setShowExcelImport(false)} onImported={(id) => { setShowExcelImport(false); if (id) void loadTimetable(id); else void reload() }} />}
    </>
  )

  const blocking = conflicts.filter((c) => c.severity === 'blocking')
  const teacherQualifications = (t: Teacher) => ws.qualifications.filter((q) => q.teacherId === t._id && q.status === 'active').map((q) => q.subjectId)

  return (
    <div className="sched-workspace animate-in" data-tour="builder-workspace">
      <div className="sched-topbar">
        <div className="sched-topbar-title">
          <div className="eyebrow">Smart Bell · Timetable Builder</div>
          <h1>{ws.name}</h1>
          <span className={`builder-status status-pill ${ws.status}`}>{ws.status}</span>
          {dirty && <span className="sched-dirty">Unsaved changes</span>}
        </div>
        <div className="sched-topbar-actions">
          <button type="button" className="btn" onClick={() => setShowExcelImport(true)}><FileSpreadsheet size={15} aria-hidden="true" /> Import Excel</button>
          <button data-tour="reports-btn" type="button" className="btn" onClick={() => setShowReports(true)}><FileText size={15} aria-hidden="true" /> Reports & Export</button>
          <button data-tour="versions-btn" type="button" className="btn" onClick={() => setShowVersionControl(true)}><BellRing size={15} aria-hidden="true" /> Versions & Bell</button>
          <button type="button" className="btn-icon" title="Undo" aria-label="Undo" disabled={!history.length || !!readOnly} onClick={undo}><Undo2 size={16} aria-hidden="true" /></button>
          <button type="button" className="btn-icon" title="Redo" aria-label="Redo" disabled={!future.length || !!readOnly} onClick={redo}><Redo2 size={16} aria-hidden="true" /></button>
          <button data-tour="save-btn" type="button" className="btn" disabled={!!readOnly || saving || !dirty} onClick={() => void persist()}><Save size={15} aria-hidden="true" /> Save</button>
          <button data-tour="publish-btn" type="button" className="btn btn-primary" disabled={!!readOnly || saving || blocking.length > 0} onClick={() => void publish()}><Send size={15} aria-hidden="true" /> Publish</button>
          {readOnly && <button type="button" className="btn" onClick={() => void createDraft()}><Copy size={15} aria-hidden="true" /> Create Draft</button>}
          <button type="button" className="btn" disabled title="Automatic scheduling is a future enhancement"><Layers size={15} aria-hidden="true" /> Automatic (Future)</button>
          <button type="button" className="btn btn-danger" onClick={() => void deleteCurrentTimetable()}><Trash2 size={15} aria-hidden="true" /> Delete Timetable</button>
        </div>
      </div>

      {showSetupGuide && ws.teachers.length === 0 && ws.subjects.length === 0 && ws.activities.length === 0 && ws.occurrences.length === 0 && (
        <div className="builder-setup-guide surface" role="region" aria-label="Getting started">
          <div className="builder-setup-guide-head">
            <div className="eyebrow">Getting started</div>
            <h2>Your timetable is empty — add your resources to begin</h2>
            <p>Follow these steps in order. Nothing is published to the bell until you explicitly activate a version.</p>
            <button type="button" className="btn-icon" aria-label="Dismiss setup guide" onClick={() => setShowSetupGuide(false)}><X size={15} /></button>
          </div>
          <div className="builder-setup-guide-actions">
            <button data-tour="setup-add-class" type="button" className="btn" disabled={!!readOnly} onClick={() => setClassEdit(null)}><Users size={15} aria-hidden="true" /> 1. Add a class</button>
            <button data-tour="setup-add-subject" type="button" className="btn" disabled={!!readOnly} onClick={() => setSubjectEdit(null)}><BookOpen size={15} aria-hidden="true" /> 2. Add a subject</button>
            <button data-tour="setup-add-teacher" type="button" className="btn" disabled={!!readOnly} onClick={() => setTeacherEdit(null)}><UserPlus size={15} aria-hidden="true" /> 3. Add a teacher</button>
            <button data-tour="setup-add-room" type="button" className="btn" disabled={!!readOnly} onClick={() => setRoomEdit(null)}><Building2 size={15} aria-hidden="true" /> 4. Add a room</button>
            <button data-tour="setup-add-activity" type="button" className="btn" disabled={!!readOnly} onClick={() => setActivityEdit(null)}><Layers size={15} aria-hidden="true" /> 5. Add an activity</button>
            <button type="button" className="btn" onClick={() => setShowExcelImport(true)}><FileSpreadsheet size={15} aria-hidden="true" /> Or import Excel</button>
          </div>
        </div>
      )}
      {notice && <div className={`banner ${blocking.length ? 'banner-error' : 'banner-success'} builder-notice`} role="status"><CheckCircle2 size={16} aria-hidden="true" /> {notice}</div>}
      {blocking.length > 0 && <div className="banner banner-error builder-notice" role="alert"><AlertTriangle size={16} aria-hidden="true" /> {blocking.length} blocking conflict{blocking.length === 1 ? '' : 's'} must be resolved before saving or publishing.</div>}
      {timingWarning && <div className="banner banner-error builder-notice" role="alert"><AlertTriangle size={16} aria-hidden="true" /> {timingWarning}<button type="button" className="btn-icon" aria-label="Dismiss warning" style={{ marginLeft: 'auto' }} onClick={() => setTimingWarning(null)}><X size={14} /></button></div>}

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
          {currentResources.length === 0 ? <option value="">No {perspective === 'class' ? 'classes' : `${perspective}s`} yet</option> : currentResources.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <select className="input sched-mode-select" aria-label="Timetable mode" value={ws.mode} disabled={!!readOnly} onChange={(e) => applyLocal({ ...ws, mode: e.target.value })}>
          <option value="regular">Regular</option><option value="exam">Exam</option><option value="half-day">Half day</option><option value="holiday">Holiday</option>
        </select>
        <div className="sched-controlbar-right">
          <button data-tour="btn-subject" type="button" className="pill" disabled={!!readOnly} onClick={() => setSubjectEdit(null)}><BookOpen size={14} aria-hidden="true" /> Subject</button>
          <button data-tour="btn-teacher" type="button" className="pill" disabled={!!readOnly} onClick={() => setTeacherEdit(null)}><UserPlus size={14} aria-hidden="true" /> Teacher</button>
          <button data-tour="btn-class" type="button" className="pill" disabled={!!readOnly} onClick={() => setClassEdit(null)}><Users size={14} aria-hidden="true" /> Class</button>
          <button data-tour="btn-room" type="button" className="pill" disabled={!!readOnly} onClick={() => setRoomEdit(null)}><Building2 size={14} aria-hidden="true" /> Room</button>
          <button data-tour="btn-curriculum" type="button" className="pill" disabled={!!readOnly} onClick={() => setShowCurriculum(true)}><Layers size={14} aria-hidden="true" /> Curriculum</button>
          <button data-tour="btn-days" type="button" className="pill" disabled={!!readOnly} onClick={() => setShowDays(true)}><CalendarDays size={14} aria-hidden="true" /> Days</button>
          <button data-tour="btn-periods" type="button" className="pill" disabled={!!readOnly} onClick={() => setShowPeriodsManager(true)}><SlidersHorizontal size={14} aria-hidden="true" /> Periods</button>
          <button data-tour="btn-break" type="button" className="pill" disabled={!!readOnly} onClick={() => setBreakEditId(null)}><Clock size={14} aria-hidden="true" /> Break</button>
          <button data-tour="btn-reorder" type="button" className="pill" disabled={!!readOnly} onClick={() => setShowReorder(true)}>Reorder</button>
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
            <div data-tour="workspace-grid">
            <WorkspaceGrid
              ws={ws} perspective={perspective} resourceId={resourceId} readOnly={!!readOnly}
              slotMap={slotMap} conflicts={conflicts}
              selectedOccurrenceId={selection?.kind === 'occurrence' ? selection.id : null}
              onSelectOccurrence={(o) => { setSelection({ kind: 'occurrence', id: o.id }); setMatches(null) }}
              onSelectCell={(dayId, periodId) => { setSelection({ kind: 'cell', dayId, periodId }); setMatches(null) }}
              onEditBreak={(id) => setBreakEditId(id)}
              onEditPeriod={(id) => setPeriodEditId(id)}
            />
            </div>
            <BottomInfo
              progress={progress} conflicts={conflicts} availability={perspective === 'teacher' ? availability : null}
              teacherLabel={perspective === 'teacher' ? ws.teachers.find((t) => t._id === resourceId)?.fullName || '' : ''}
            />
          </section>
          <PropertiesPanel
            ws={ws} selection={selection} perspective={perspective} resourceId={resourceId}
            readOnly={!!readOnly} conflicts={conflicts} matches={matches}
            onUpdateActivity={updateActivity} onDeleteActivity={deleteActivity} onPlaceAuto={(id) => void placeAuto(id)}
            onUpdateOccurrence={updateOccurrence} onEditOccurrenceTime={(occ) => setTimeEditOccurrence(occ)} onDeleteOccurrence={deleteOccurrence}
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
      {timeEditOccurrence && <TimeChangeModal timetableId={timetableId} baseVersion={baseVersion} ws={ws} occurrence={timeEditOccurrence} onClose={() => setTimeEditOccurrence(null)} onApplied={() => { setTimeEditOccurrence(null); void loadTimetable(timetableId) }} />}
      {showExcelImport && <ExcelImportModal onClose={() => setShowExcelImport(false)} onImported={(id) => { setShowExcelImport(false); if (id) void loadTimetable(id); else void reload() }} />}
      {showVersionControl && <VersionControlModal currentTimetableId={timetableId} onClose={() => setShowVersionControl(false)} onOpenTimetable={(id) => { setShowVersionControl(false); void loadTimetable(id) }} onOpenImport={() => { setShowVersionControl(false); setShowExcelImport(true) }} onBellChanged={() => void reload()} />}
      {showReports && <ReportsModal workspace={ws} timetableId={timetableId} onClose={() => setShowReports(false)} />}
    </div>
  )
}
