import { useEffect, useState } from 'react'
import Swal from 'sweetalert2'
import {
  CalendarDays,
  Calculator,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  FilePlus2,
  GripVertical,
  Loader2,
  Layers,
  Plus,
  Save,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { api } from '../../lib/api'
import {
  MODE_LABELS,
  type CalculationChange,
  type Conflict,
  type PreviewResult,
  type Timetable,
  type TimetableBreak,
  type TimetableEntry,
  type TimetableMode,
  type TimetablePeriod,
} from '../../lib/timetable'
import { TimetableGrid } from './TimetableGrid'
import { ConflictPanel } from './ConflictPanel'
import { CreateTimetableModal, type CreateTimetableInput } from './CreateTimetableModal'
import { DaysModal } from './DaysModal'
import { PeriodModal } from './PeriodModal'
import { PeriodsManagerModal } from './PeriodsManagerModal'
import { BreakModal } from './BreakModal'
import { EntryModal } from './EntryModal'
import { ReorderPeriodsModal } from './ReorderPeriodsModal'
import { RecalcPreviewModal } from './RecalcPreviewModal'
import { PreviewModal } from './PreviewModal'

export function TimetableBuilder() {
  const [list, setList] = useState<Timetable[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Timetable | null>(null)
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState<PreviewResult | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const [showCreate, setShowCreate] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('create') === '1')
  const [createMode, setCreateMode] = useState<TimetableMode>('regular')
  const [showDays, setShowDays] = useState(false)
  const [showPeriodsManager, setShowPeriodsManager] = useState(false)
  const [showReorder, setShowReorder] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [periodEdit, setPeriodEdit] = useState<TimetablePeriod | null | undefined>(undefined)
  const [breakEdit, setBreakEdit] = useState<TimetableBreak | null | undefined>(undefined)
  const [entryEdit, setEntryEdit] = useState<TimetableEntry | null | undefined>(undefined)
  const [entryCell, setEntryCell] = useState<{ dayId: string; periodId: string } | null>(null)
  const [recalc, setRecalc] = useState<{ next: Timetable; changes: CalculationChange[] } | null>(null)

  useEffect(() => {
    let active = true
    api.listTimetables()
      .then((items) => {
        if (!active) return
        setList(items)
        const savedId = window.localStorage.getItem('sb_selected_timetable')
        const target = items.find((t) => t._id === savedId) || items[0] || null
        setDraft(target ? structuredClone(target) : null)
        if (target) window.localStorage.setItem('sb_selected_timetable', target._id)
      })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Could not load timetables') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(id)
  }, [notice])



  useEffect(() => {
    if (!draft) return
    let cancelled = false
    const id = window.setTimeout(() => {
      api.previewTimetable(draft).then((r) => { if (!cancelled) setPreview(r) }).catch(() => {})
    }, 180)
    return () => { cancelled = true; window.clearTimeout(id) }
  }, [draft])

  const conflicts: Conflict[] = preview?.conflicts || []
  const blocking = conflicts.filter((c) => c.severity === 'blocking')
  const readOnly = draft?.status === 'published'

  const selectTimetable = async (target: Timetable | null) => {
    if (dirty && draft) {
      const { isConfirmed } = await Swal.fire({ title: 'Discard unsaved changes?', text: 'Your edits to this timetable have not been saved.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Discard changes' })
      if (!isConfirmed) return
    }
    setDraft(target ? structuredClone(target) : null)
    setDirty(false)
    setPreview(null)
    if (target) window.localStorage.setItem('sb_selected_timetable', target._id)
    else window.localStorage.removeItem('sb_selected_timetable')
  }

  const applyProposed = async (next: Timetable, significant = false) => {
    try {
      const result = await api.previewTimetable(next)
      if (significant && next.autoCalculate && result.changes.length) {
        setRecalc({ next, changes: result.changes })
        return
      }
      setDraft(result.timetable)
      setPreview(result)
      setDirty(true)
      if (result.changes.length) setNotice(`Recalculated ${result.changes.length} time${result.changes.length === 1 ? '' : 's'}`)
    } catch (e) {
      Swal.fire({ title: 'Could not calculate schedule', text: e instanceof Error ? e.message : String(e), icon: 'error' })
    }
  }

  const applyRecalc = async () => {
    if (!recalc) return
    try {
      const result = await api.previewTimetable(recalc.next)
      setDraft(result.timetable)
      setPreview(result)
      setDirty(true)
      setNotice('Recalculated times applied')
    } catch (e) {
      Swal.fire({ title: 'Could not apply times', text: String(e), icon: 'error' })
    } finally { setRecalc(null) }
  }

  const refreshList = async (updated: Timetable) => {
    const items = await api.listTimetables()
    setList(items)
    setDraft(structuredClone(updated))
    setDirty(false)
    window.localStorage.setItem('sb_selected_timetable', updated._id)
  }

  const saveDraft = async (silent = false): Promise<Timetable | null> => {
    if (!draft || readOnly) return null
    setSaving(true)
    try {
      const { timetable, conflicts: resultConflicts } = await api.saveTimetable(draft)
      await refreshList(timetable)
      setPreview({ timetable, changes: [], conflicts: resultConflicts })
      if (!silent) setNotice('Draft saved')
      return timetable
    } catch (e) {
      if (!silent) Swal.fire({ title: 'Save failed', text: e instanceof Error ? e.message : String(e), icon: 'error' })
      return null
    } finally { setSaving(false) }
  }

  const publish = async () => {
    if (!draft) return
    if (dirty) {
      const saved = await saveDraft(true)
      if (!saved) return
    }
    try {
      const { timetable, conflicts: resultConflicts } = await api.publishTimetable(draft._id)
      await refreshList(timetable)
      setPreview({ timetable, changes: [], conflicts: resultConflicts })
      setShowPreview(false)
      setNotice(`Published · version ${timetable.version}`)
    } catch (e) {
      Swal.fire({ title: 'Cannot publish', text: e instanceof Error ? e.message : String(e), icon: 'error' })
      setShowPreview(false)
    }
  }

  const createTimetable = async (input: CreateTimetableInput) => {
    const { timetable } = await api.createTimetable(input)
    await refreshList(timetable)
    setShowCreate(false)
    setNotice(`Created ${timetable.name}`)
  }

  const createDraftCopy = async () => {
    if (!draft) return
    try {
      const { timetable } = await api.draftFromPublished(draft._id)
      await refreshList(timetable)
      setNotice('Draft copy created')
    } catch (e) {
      Swal.fire({ title: 'Could not create draft', text: String(e), icon: 'error' })
    }
  }

  const removeTimetable = async (target: Timetable) => {
    const { isConfirmed } = await Swal.fire({ title: `Delete "${target.name}"?`, text: 'This permanently removes the timetable.', icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete' })
    if (!isConfirmed) return
    await api.deleteTimetable(target._id)
    const remaining = list.filter((t) => t._id !== target._id)
    setList(remaining)
    if (draft?._id === target._id) await selectTimetable(remaining[0] || null)
    setNotice('Timetable deleted')
  }

  const savePeriod = (p: TimetablePeriod) => {
    if (!draft) return
    const exists = draft.periods.some((x) => x.id === p.id)
    const periods = exists ? draft.periods.map((x) => (x.id === p.id ? p : x)) : [...draft.periods, { ...p, order: draft.periods.length }]
    setPeriodEdit(undefined)
    void applyProposed({ ...draft, periods }, exists)
  }

  const deletePeriod = async (p: TimetablePeriod) => {
    if (!draft) return
    const affected = draft.entries.filter((e) => e.periodId === p.id)
    const { isConfirmed } = await Swal.fire({
      title: `Delete ${p.name}?`,
      text: affected.length
        ? `${affected.length} timetable entr${affected.length === 1 ? 'y' : 'ies'} assigned to this period will be removed. Breaks after it will move to the previous slot.`
        : 'This period will be removed from the timetable.',
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete period',
    })
    if (!isConfirmed) return
    const idx = draft.periods.findIndex((x) => x.id === p.id)
    const prevId = idx > 0 ? draft.periods[idx - 1].id : null
    const periods = draft.periods.filter((x) => x.id !== p.id).map((x, i) => ({ ...x, order: i }))
    const breaks = draft.breaks.map((b) => b.afterPeriodId === p.id ? { ...b, afterPeriodId: prevId } : b)
    const entries = draft.entries.filter((e) => e.periodId !== p.id)
    setPeriodEdit(undefined)
    setShowPeriodsManager(false)
    await applyProposed({ ...draft, periods, breaks, entries }, true)
  }

  const saveBreak = (b: TimetableBreak) => {
    if (!draft) return
    const exists = draft.breaks.some((x) => x.id === b.id)
    const breaks = exists ? draft.breaks.map((x) => (x.id === b.id ? b : x)) : [...draft.breaks, b]
    setBreakEdit(undefined)
    void applyProposed({ ...draft, breaks }, true)
  }

  const deleteBreak = async (b: TimetableBreak) => {
    if (!draft) return
    const { isConfirmed } = await Swal.fire({ title: `Delete "${b.title}"?`, icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete break' })
    if (!isConfirmed) return
    setBreakEdit(undefined)
    await applyProposed({ ...draft, breaks: draft.breaks.filter((x) => x.id !== b.id) }, true)
  }

  const saveEntry = (entry: TimetableEntry) => {
    if (!draft) return
    const entries = [...draft.entries.filter((e) => !(e.dayId === entry.dayId && e.periodId === entry.periodId && e.id !== entry.id)), entry]
    setEntryEdit(undefined)
    setEntryCell(null)
    void applyProposed({ ...draft, entries }, false)
  }

  const deleteEntry = async (entry: TimetableEntry) => {
    if (!draft) return
    const { isConfirmed } = await Swal.fire({ title: `Delete "${entry.title}"?`, icon: 'warning', showCancelButton: true, confirmButtonText: 'Delete entry' })
    if (!isConfirmed) return
    setEntryEdit(undefined)
    await applyProposed({ ...draft, entries: draft.entries.filter((e) => e.id !== entry.id) }, false)
  }

  const moveEntry = (entryId: string, dayId: string, periodId: string) => {
    if (!draft || readOnly) return
    if (draft.entries.some((e) => e.dayId === dayId && e.periodId === periodId)) {
      setNotice('Destination cell is already occupied')
      return
    }
    void applyProposed({ ...draft, entries: draft.entries.map((e) => e.id === entryId ? { ...e, dayId, periodId } : e) }, false)
  }

  const moveBreak = (breakId: string, afterPeriodId: string | null) => {
    if (!draft || readOnly) return
    void applyProposed({ ...draft, breaks: draft.breaks.map((b) => b.id === breakId ? { ...b, afterPeriodId } : b) }, true)
  }

  const openCreate = (mode: TimetableMode = 'regular') => { setCreateMode(mode); setShowCreate(true) }
  const switchMode = async (mode: TimetableMode) => {
    const match = list.find((t) => t.mode === mode)
    if (match) await selectTimetable(match)
    else openCreate(mode)
  }

  if (loading) return <div className="state-box"><div className="state-icon"><Loader2 size={24} className="spinner" aria-hidden="true" /></div><p>Loading timetables...</p></div>
  if (error) return <div className="banner banner-error" role="alert">{error}</div>

  return (
    <div className="builder animate-in">
      <div className="page-header">
        <div>
          <div className="eyebrow">Timetable Builder</div>
          <h1>Timetable Builder</h1>
          <p className="subtitle">Create and manage your weekly bell schedule.</p>
        </div>
        <div className="page-header-actions">
          <select
            className="input builder-select"
            aria-label="Select Timetable"
            value={draft?._id || ''}
            onChange={(e) => { const t = list.find((x) => x._id === e.target.value) || null; void selectTimetable(t) }}
          >
            <option value="">Select Timetable</option>
            {list.map((t) => <option key={t._id} value={t._id}>{t.name} · {MODE_LABELS[t.mode]} ({t.status})</option>)}
          </select>
          <button type="button" className="btn" onClick={() => openCreate()}><FilePlus2 size={16} aria-hidden="true" /> Create New Timetable</button>
          <button type="button" className="btn" disabled={!draft || readOnly || saving} onClick={() => void saveDraft()}><Save size={16} aria-hidden="true" /> Save Draft</button>
          <button type="button" className="btn" disabled={!draft} onClick={() => { if (draft) void api.previewTimetable(draft).then((r) => { setPreview(r); setShowPreview(true) }).catch(() => setShowPreview(true)) }}><Eye size={16} aria-hidden="true" /> Preview Timetable</button>
          <button type="button" className="btn btn-primary" disabled={!draft || readOnly || blocking.length > 0 || saving} onClick={() => void publish()}><Send size={16} aria-hidden="true" /> Publish Timetable</button>
        </div>
      </div>

      {notice && <div className="banner banner-success builder-notice" role="status"><CheckCircle2 size={16} aria-hidden="true" /> {notice}</div>}

      <div className="builder-mode-bar" role="group" aria-label="Timetable modes">
        {(Object.keys(MODE_LABELS) as TimetableMode[]).map((mode) => (
          <button key={mode} type="button" className={`pill ${draft?.mode === mode ? 'is-active' : ''}`} onClick={() => void switchMode(mode)}>
            <Layers size={14} aria-hidden="true" /> {MODE_LABELS[mode]}
          </button>
        ))}
        {draft && <span className={`builder-status status-pill ${draft.status}`}>{draft.status}</span>}
        {readOnly && <button type="button" className="btn builder-draft-btn" onClick={() => void createDraftCopy()}><Copy size={14} aria-hidden="true" /> Create Draft</button>}
        {draft && <button type="button" className="btn-icon builder-small-btn" aria-label="Delete timetable" title="Delete timetable" onClick={() => void removeTimetable(draft)}><Trash2 size={15} aria-hidden="true" /></button>}
      </div>

      {!draft ? (
        <div className="state-box surface">
          <div className="state-icon"><CalendarDays size={24} aria-hidden="true" /></div>
          <h2>No timetable yet</h2>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: '0.875rem' }}>Create your first weekly bell schedule to start adding periods, breaks, and entries.</p>
          <button type="button" className="btn btn-primary" onClick={() => openCreate()}><Plus size={16} aria-hidden="true" /> Create Timetable</button>
        </div>
      ) : (
        <>
          <div className="builder-toolbar">
            <div className="toolbar-group">
              <button type="button" className="pill" disabled={readOnly} onClick={() => setPeriodEdit(null)}><Plus size={14} aria-hidden="true" /> Create Period</button>
              <button type="button" className="pill" disabled={readOnly || !draft.periods.length} onClick={() => setBreakEdit(null)}><Clock size={14} aria-hidden="true" /> Add Break</button>
              <button type="button" className="pill" disabled={readOnly || !draft.periods.length} onClick={() => setShowReorder(true)}><GripVertical size={14} aria-hidden="true" /> Reorder Periods</button>
              <button type="button" className={`pill ${draft.autoCalculate ? 'is-active' : ''}`} disabled={readOnly} onClick={() => void applyProposed({ ...draft, autoCalculate: !draft.autoCalculate }, draft.autoCalculate === false)}>
                <Calculator size={14} aria-hidden="true" /> Auto Calculate {draft.autoCalculate ? 'ON' : 'OFF'}
              </button>
              <button type="button" className="pill" disabled={readOnly} onClick={() => setShowDays(true)}><CalendarDays size={14} aria-hidden="true" /> Customize Days</button>
              <button type="button" className="pill" disabled={readOnly} onClick={() => setShowPeriodsManager(true)}><SlidersHorizontal size={14} aria-hidden="true" /> Customize Periods</button>
            </div>
            <div className="toolbar-group">
              <span className="builder-meta">{draft.startTime}–{draft.endTime} · {draft.days.length} day{draft.days.length === 1 ? '' : 's'} · {draft.periods.length} period{draft.periods.length === 1 ? '' : 's'}{dirty ? ' · Unsaved changes' : ''}</span>
            </div>
          </div>

          <ConflictPanel conflicts={conflicts} />

          <div className="section builder-grid-section">
            <TimetableGrid
              timetable={draft}
              conflicts={conflicts}
              readOnly={readOnly}
              onCellClick={(dayId, periodId, entry) => { setEntryCell({ dayId, periodId }); setEntryEdit(entry) }}
              onPeriodClick={(id) => setPeriodEdit(draft.periods.find((p) => p.id === id) || null)}
              onBreakClick={(b) => setBreakEdit(b)}
              onEntryMove={moveEntry}
              onBreakMove={moveBreak}
            />
          </div>
        </>
      )}

      {showCreate && <CreateTimetableModal initialMode={createMode} onClose={() => setShowCreate(false)} onCreate={createTimetable} />}
      {showDays && draft && <DaysModal days={draft.days} onClose={() => setShowDays(false)} onSave={(days) => { setShowDays(false); void applyProposed({ ...draft, days, entries: draft.entries.filter((e) => days.some((d) => d.id === e.dayId)) }, false) }} />}
      {showPeriodsManager && draft && <PeriodsManagerModal periods={[...draft.periods].sort((a, b) => a.order - b.order)} onClose={() => setShowPeriodsManager(false)} onAdd={() => { setShowPeriodsManager(false); setPeriodEdit(null) }} onEdit={(p) => { setShowPeriodsManager(false); setPeriodEdit(p) }} onToggle={(p) => void applyProposed({ ...draft, periods: draft.periods.map((x) => x.id === p.id ? { ...x, enabled: x.enabled === false } : x) }, false)} onDelete={(p) => void deletePeriod(p)} />}
      {showReorder && draft && <ReorderPeriodsModal periods={[...draft.periods].sort((a, b) => a.order - b.order)} onClose={() => setShowReorder(false)} onReorder={(periods) => { setShowReorder(false); void applyProposed({ ...draft, periods }, true) }} />}
      {periodEdit !== undefined && draft && <PeriodModal period={periodEdit} defaultStart={draft.periods.length ? draft.periods[draft.periods.length - 1].endTime : draft.startTime} onClose={() => setPeriodEdit(undefined)} onSave={savePeriod} onDelete={periodEdit ? (p) => void deletePeriod(p) : undefined} />}
      {breakEdit !== undefined && draft && <BreakModal breakItem={breakEdit} periods={[...draft.periods].sort((a, b) => a.order - b.order)} defaultStart={draft.periods.length ? draft.periods[draft.periods.length - 1].endTime : draft.startTime} onClose={() => setBreakEdit(undefined)} onSave={saveBreak} onDelete={breakEdit ? (b) => void deleteBreak(b) : undefined} />}
      {entryEdit !== undefined && entryCell && draft && <EntryModal entry={entryEdit} days={draft.days} periods={[...draft.periods].sort((a, b) => a.order - b.order)} defaultDayId={entryCell.dayId} defaultPeriodId={entryCell.periodId} onClose={() => { setEntryEdit(undefined); setEntryCell(null) }} onSave={saveEntry} onDelete={entryEdit ? (e) => void deleteEntry(e) : undefined} />}
      {recalc && <RecalcPreviewModal changes={recalc.changes} onApply={() => void applyRecalc()} onCancel={() => { setRecalc(null); setNotice('Change cancelled; previous times kept') }} />}
      {showPreview && draft && <PreviewModal timetable={preview?.timetable || draft} conflicts={conflicts} onClose={() => setShowPreview(false)} onPublish={() => void publish()} />}
    </div>
  )
}
