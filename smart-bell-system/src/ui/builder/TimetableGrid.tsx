import { useEffect, useState, type CSSProperties } from 'react'
import { DragDropContext, Draggable, Droppable, type DragStart, type DropResult } from '@hello-pangea/dnd'
import { GripVertical, Pencil, Plus, TriangleAlert } from 'lucide-react'
import { CATEGORY_COLORS, type Conflict, type Timetable, type TimetableBreak, type TimetableEntry } from '../../lib/timetable'

interface Props {
  timetable: Timetable
  conflicts: Conflict[]
  readOnly?: boolean
  onCellClick?: (dayId: string, periodId: string, entry: TimetableEntry | null) => void
  onBreakClick?: (item: TimetableBreak) => void
  onPeriodClick?: (periodId: string) => void
  onEntryMove: (entryId: string, dayId: string, periodId: string) => void
  onBreakMove: (breakId: string, afterPeriodId: string | null) => void
}

export function TimetableGrid({ timetable, conflicts, readOnly, onCellClick, onBreakClick, onPeriodClick, onEntryMove, onBreakMove }: Props) {
  const [dragging, setDragging] = useState<{ id: string; title: string; type: string } | null>(null)
  const [pointer, setPointer] = useState({ x: 0, y: 0 })

  useEffect(() => {
    if (!dragging) return
    const onMove = (e: PointerEvent) => setPointer({ x: e.clientX, y: e.clientY })
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [dragging])

  const days = timetable.days.filter((d) => d.enabled !== false)
  const periods = [...timetable.periods].sort((a, b) => a.order - b.order)
  const conflictsFor = (type: string, id?: string) => conflicts.filter((c) => c.target.type === type && (!id || c.target.id === id))

  const onDragStart = (start: DragStart) => {
    const type = start.type
    const entry = timetable.entries.find((e) => e.id === start.draggableId)
    const brk = timetable.breaks.find((b) => b.id === start.draggableId)
    setDragging({ id: start.draggableId, title: type === 'ENTRY' ? (entry?.title || 'Entry') : (brk?.title || 'Break'), type })
  }

  const onDragEnd = (result: DropResult) => {
    setDragging(null)
    if (!result.destination || result.destination.droppableId === result.source.droppableId) return
    if (result.type === 'ENTRY' && result.destination.droppableId.startsWith('cell:')) {
      const [, dayId, periodId] = result.destination.droppableId.split(':')
      onEntryMove(result.draggableId, dayId, periodId)
    }
    if (result.type === 'BREAK' && result.destination.droppableId.startsWith('break:')) {
      const target = timetable.breaks.find((b) => b.id === result.destination?.droppableId.slice(6))
      if (target) onBreakMove(result.draggableId, target.afterPeriodId)
    }
  }

  const renderBreak = (b: TimetableBreak) => {
    const issues = conflictsFor('break', b.id)
    return (
      <Droppable key={b.id} droppableId={`break:${b.id}`} type="BREAK" isDropDisabled={readOnly || dragging?.id === b.id}>
        {(drop, snapshot) => (
          <div
            className={`builder-break-bar ${issues.length ? 'has-conflict' : ''} ${snapshot.isDraggingOver ? 'is-dragging-over' : ''}`}
            ref={drop.innerRef}
            {...drop.droppableProps}
          >
            <Draggable draggableId={b.id} index={0} isDragDisabled={readOnly}>
              {(drag) => (
                <div className="builder-break-content" ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps}>
                  {!readOnly && <GripVertical size={14} aria-hidden="true" className="builder-grip" />}
                  <strong>{b.title}</strong>
                  <span className="tabular">{b.startTime}–{b.endTime}</span>
                  <span className="builder-break-duration">{b.durationMinutes} min</span>
                  {issues.length > 0 && <TriangleAlert size={14} aria-hidden="true" className="builder-warn-icon" />}
                  {!readOnly && (
                    <button type="button" className="btn-icon builder-small-btn" aria-label={`Edit ${b.title}`} onClick={() => onBreakClick?.(b)}>
                      <Pencil size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </Draggable>
            {drop.placeholder}
          </div>
        )}
      </Droppable>
    )
  }

  return (
    <DragDropContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <div className="builder-grid-scroll">
        <div className="builder-grid" style={{ '--builder-cols': days.length } as CSSProperties}>
          <div className="builder-grid-corner">Time / Day</div>
          {days.map((d) => <div key={d.id} className="builder-day-head">{d.label}</div>)}

          {timetable.breaks.filter((b) => !b.afterPeriodId).map(renderBreak)}

          {periods.length === 0 && (
            <div className="builder-grid-empty" style={{ gridColumn: '1 / -1' }}>
              No periods yet. Use <strong>Create Period</strong> to start building this timetable.
            </div>
          )}

          {periods.map((p) => {
            const pIssues = conflictsFor('period', p.id)
            return (
              <div className="builder-grid-fragment" key={p.id} style={{ display: 'contents' }}>
                <div className={`builder-period-head ${p.enabled === false ? 'is-disabled' : ''} ${pIssues.length ? 'has-conflict' : ''}`}>
                  <div className="builder-period-name">
                    {pIssues.length > 0 && <TriangleAlert size={14} aria-hidden="true" className="builder-warn-icon" />}
                    <strong>{p.name}</strong>
                  </div>
                  <div className="tabular builder-period-time">{p.startTime}–{p.endTime}</div>
                  <div className="builder-period-meta">{p.durationMinutes} min{p.enabled === false ? ' · Disabled' : ''}</div>
                  {!readOnly && (
                    <button type="button" className="btn-icon builder-small-btn" aria-label={`Edit ${p.name}`} onClick={() => onPeriodClick?.(p.id)}>
                      <Pencil size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
                {days.map((d) => {
                  const existing = timetable.entries.find((e) => e.dayId === d.id && e.periodId === p.id) || null
                  const cellIssues = conflictsFor('entry', existing?.id)
                  const palette = existing ? (CATEGORY_COLORS[existing.category] || CATEGORY_COLORS.Lecture) : null
                  return (
                    <Droppable
                      key={`${d.id}:${p.id}`}
                      droppableId={`cell:${d.id}:${p.id}`}
                      type="ENTRY"
                      isDropDisabled={readOnly || (!!existing && existing.id !== dragging?.id)}
                    >
                      {(drop, snapshot) => (
                        <div className={`builder-cell ${snapshot.isDraggingOver ? 'is-dragging-over' : ''} ${existing && existing.id === dragging?.id ? 'is-source' : ''} ${cellIssues.length ? 'has-conflict' : ''}`} ref={drop.innerRef} {...drop.droppableProps}>
                          {existing ? (
                            <Draggable draggableId={existing.id} index={0} isDragDisabled={readOnly}>
                              {(drag) => (
                                <div
                                  className={`builder-entry ${existing.enabled === false ? 'is-disabled' : ''}`}
                                  ref={drag.innerRef}
                                  {...drag.draggableProps}
                                  {...drag.dragHandleProps}
                                  style={{
                                    ...drag.draggableProps.style,
                                    backgroundColor: existing.color || palette?.bg,
                                    borderColor: palette?.border,
                                    color: palette?.ink,
                                  }}
                                >
                                  <div className="builder-entry-title">{existing.title}</div>
                                  <div className="builder-entry-time tabular">{p.startTime}–{p.endTime}</div>
                                  {existing.description && <div className="builder-entry-desc">{existing.description}</div>}
                                  {cellIssues.length > 0 && <TriangleAlert size={13} aria-hidden="true" className="builder-warn-icon" />}
                                  {!readOnly && (
                                    <button type="button" className="builder-entry-edit" aria-label={`Edit ${existing.title}`} onClick={() => onCellClick?.(d.id, p.id, existing)}>
                                      <Pencil size={12} aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </Draggable>
                          ) : (
                            <button type="button" className="builder-cell-add" disabled={readOnly} onClick={() => onCellClick?.(d.id, p.id, null)} aria-label={`Add entry for ${d.label} ${p.name}`}>
                              <Plus size={14} aria-hidden="true" /> Add
                            </button>
                          )}
                          {drop.placeholder}
                        </div>
                      )}
                    </Droppable>
                  )
                })}
              </div>
            )
          })}
          {timetable.breaks.filter((b) => b.afterPeriodId && !periods.some((p) => p.id === b.afterPeriodId)).map(renderBreak)}
        </div>
      </div>
      {dragging && (
        <div className="builder-drag-preview" style={{ left: pointer.x + 14, top: pointer.y + 14 }} role="status">
          <GripVertical size={14} aria-hidden="true" /> {dragging.title}
        </div>
      )}
    </DragDropContext>
  )
}
