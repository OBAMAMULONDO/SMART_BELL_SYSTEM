import type { CSSProperties } from 'react'
import { Draggable, Droppable, type DraggableProvided, type DroppableProvided } from '@hello-pangea/dnd'
import { GripVertical, TriangleAlert } from 'lucide-react'
import {
  activeDays,
  className,
  occurrenceSlots,
  orderedPeriods,
  roomName,
  subjectName,
  teacherName,
  type Conflict,
  type Occurrence,
  type Perspective,
  type SlotEvaluation,
  type Workspace,
} from '../../lib/scheduling'

interface Props {
  ws: Workspace
  perspective: Perspective
  resourceId: string
  readOnly: boolean
  slotMap: Record<string, SlotEvaluation>
  conflicts: Conflict[]
  selectedOccurrenceId: string | null
  onSelectOccurrence: (occ: Occurrence) => void
  onSelectCell: (dayId: string, periodId: string) => void
  onEditBreak: (id: string) => void
  onEditPeriod: (id: string) => void
}

export function WorkspaceGrid({
  ws, perspective, resourceId, readOnly, slotMap, conflicts,
  selectedOccurrenceId, onSelectOccurrence, onSelectCell, onEditBreak, onEditPeriod,
}: Props) {
  const days = activeDays(ws)
  const periods = orderedPeriods(ws)
  const visible = ws.occurrences.filter((o) => {
    if (perspective === 'class') return o.classId === resourceId
    if (perspective === 'teacher') return o.teacherId === resourceId
    if (perspective === 'room') return o.roomId === resourceId
    return false
  })
  const startMap = new Map<string, Occurrence>()
  const continuationMap = new Map<string, Occurrence>()
  for (const occ of visible) {
    const slots = occurrenceSlots(occ, ws)
    slots.forEach((key, idx) => {
      if (idx === 0) startMap.set(key, occ)
      else continuationMap.set(key, occ)
    })
  }
  const occConflicts = new Map<string, Conflict[]>()
  for (const c of conflicts) {
    if (c.target?.type === 'occurrence' && c.target.id) occConflicts.set(c.target.id, [...(occConflicts.get(c.target.id) || []), c])
  }
  const breaksByPeriod = new Map<string, typeof ws.breaks>()
  for (const b of ws.breaks) {
    const key = b.afterPeriodId || '__start__'
    breaksByPeriod.set(key, [...(breaksByPeriod.get(key) || []), b])
  }
  const conflictSlots = new Set<string>()
  for (const o of visible) {
    const issues = occConflicts.get(o.id) || []
    if (issues.some((c) => c.severity === 'blocking')) occurrenceSlots(o, ws).forEach((s) => conflictSlots.add(s))
  }

  const renderBreaks = (slot: string) => (breaksByPeriod.get(slot) || []).map((b) => (
    <div key={b.id} className={`sched-break-bar ${occConflicts.has(b.id) ? 'has-conflict' : ''}`}>
      <span className="sched-break-time tabular">{b.startTime}–{b.endTime}</span>
      <strong>{b.title}</strong>
      <span className="sched-break-duration">{b.durationMinutes} min</span>
      {occConflicts.has(b.id) && <TriangleAlert size={14} aria-hidden="true" className="builder-warn-icon" />}
      {!readOnly && <button type="button" className="btn-icon builder-small-btn" aria-label={`Edit ${b.title}`} onClick={() => onEditBreak(b.id)}>Edit</button>}
    </div>
  ))

  const cardDetails = (occ: Occurrence) => {
    const act = ws.activities.find((a) => a.id === occ.activityId)
    const subj = subjectName(ws, occ.subjectId)
    if (perspective === 'class') return [subj || act?.name || 'Activity', teacherName(ws, occ.teacherId) || 'Unassigned teacher', roomName(ws, occ.roomId) || 'No room'].filter(Boolean)
    if (perspective === 'teacher') return [subj || act?.name || 'Activity', className(ws, occ.classId), roomName(ws, occ.roomId)].filter(Boolean)
    return [subj || act?.name || 'Activity', className(ws, occ.classId), teacherName(ws, occ.teacherId)].filter(Boolean)
  }

  return (
    <div className="sched-grid-scroll">
      <div className="sched-grid" style={{ '--builder-cols': days.length } as CSSProperties}>
        <div className="builder-grid-corner">Time / {perspective === 'class' ? 'Day' : perspective}</div>
        {days.map((d) => <div key={d.id} className="builder-day-head">{d.label}</div>)}
        {renderBreaks('__start__')}

        {periods.map((p) => {
          const periodIssues = conflicts.filter((c) => c.target?.type === 'period' && c.target.id === p.id)
          return (
            <div key={p.id} style={{ display: 'contents' }}>
              <div className={`builder-period-head ${periodIssues.length ? 'has-conflict' : ''}`}>
                <button type="button" className="sched-period-edit" disabled={readOnly} onClick={() => onEditPeriod(p.id)}>
                  <div className="builder-period-name">{p.name}{periodIssues.length > 0 && <TriangleAlert size={13} aria-hidden="true" className="builder-warn-icon" />}</div>
                  <div className="tabular builder-period-time">{p.startTime}–{p.endTime}</div>
                  <div className="builder-period-meta">{p.durationMinutes} min</div>
                </button>
              </div>
              {days.map((d) => {
                const key = `${d.id}:${p.id}`
                const occ = startMap.get(key)
                const continuation = !occ ? continuationMap.get(key) : null
                const evalResult = slotMap[key]
                const cls = [
                  'builder-cell',
                  'sched-cell',
                  evalResult ? `sched-slot-${evalResult.severity}` : '',
                  conflictSlots.has(key) ? 'has-conflict' : '',
                  occ && selectedOccurrenceId === occ.id ? 'is-selected' : '',
                ].filter(Boolean).join(' ')
                const title = evalResult?.conflicts[0]?.message || (conflictSlots.has(key) ? 'Conflicting assignment' : undefined)
                return (
                  <Droppable key={key} droppableId={`slot:${d.id}:${p.id}`} type="OCCURRENCE" isDropDisabled={readOnly}>
                    {(drop: DroppableProvided) => (
                      <div ref={drop.innerRef} {...drop.droppableProps} className={cls} data-slot={key} title={title} onClick={() => { if (!occ && !continuation) onSelectCell(d.id, p.id) }}>
                        {occ && (
                          <Draggable draggableId={`occ:${occ.id}`} index={0} isDragDisabled={readOnly}>
                            {(drag: DraggableProvided) => {
                              const color = ws.activities.find((a) => a.id === occ.activityId)?.color || '#059669'
                              const issues = occConflicts.get(occ.id) || []
                              const details = cardDetails(occ)
                              return (
                                <div
                                  ref={drag.innerRef}
                                  {...drag.draggableProps}
                                  {...drag.dragHandleProps}
                                  className={`sched-occurrence ${selectedOccurrenceId === occ.id ? 'is-selected' : ''}`}
                                  style={{ ...drag.draggableProps.style, borderInlineStartColor: color }}
                                  onClick={(e) => { e.stopPropagation(); onSelectOccurrence(occ) }}
                                >
                                  {!readOnly && <GripVertical size={13} aria-hidden="true" className="sched-occ-grip" />}
                                  <div className="sched-occ-body">
                                    <div className="sched-occ-title">{details[0]}</div>
                                    {details.slice(1).map((line, i) => <div key={i} className="sched-occ-meta">{line}</div>)}
                                    {issues.length > 0 && <div className="sched-occ-conflict" title={issues.map((c) => c.message).join('\n')}><TriangleAlert size={12} aria-hidden="true" /> {issues[0].message}</div>}
                                    {occ.overrides?.qualificationOverride && <div className="sched-occ-override">Qualification override</div>}
                                  </div>
                                </div>
                              )
                            }}
                          </Draggable>
                        )}
                        {!occ && !continuation && !readOnly && (
                          <button type="button" className="builder-cell-add" onClick={(e) => { e.stopPropagation(); onSelectCell(d.id, p.id) }}>+ Place</button>
                        )}
                        {continuation && (
                          <div
                            className={`sched-continuation ${selectedOccurrenceId === continuation.id ? 'is-selected' : ''}`}
                            style={{ borderInlineStartColor: ws.activities.find((a) => a.id === continuation.activityId)?.color || '#059669' }}
                            onClick={(e) => { e.stopPropagation(); onSelectOccurrence(continuation) }}
                          >
                            <span>{subjectName(ws, continuation.subjectId) || ws.activities.find((a) => a.id === continuation.activityId)?.name || 'Continuation'}</span>
                            <span className="sched-continuation-tag">continued</span>
                          </div>
                        )}
                        {drop.placeholder}
                      </div>
                    )}
                  </Droppable>
                )
              })}
              {renderBreaks(p.id)}
            </div>
          )
        })}
      </div>
    </div>
  )
}
