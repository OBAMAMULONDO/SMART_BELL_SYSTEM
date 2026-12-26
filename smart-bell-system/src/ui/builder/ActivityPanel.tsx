import { useState } from 'react'
import { Draggable, Droppable, type DraggableProvided, type DroppableProvided } from '@hello-pangea/dnd'
import { GripVertical, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { className, subjectName, teacherName, type Activity, type ActivityProgress, type Workspace } from '../../lib/scheduling'

interface Props {
  ws: Workspace
  progress: ActivityProgress[]
  readOnly: boolean
  selectedActivityId: string | null
  onSelect: (activity: Activity) => void
  onAdd: () => void
  onEdit: (activity: Activity) => void
  onDelete: (activity: Activity) => void
}

export function ActivityPanel({ ws, progress, readOnly, selectedActivityId, onSelect, onAdd, onEdit, onDelete }: Props) {
  const [query, setQuery] = useState('')
  const items = ws.activities.filter((a) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    return [a.name, subjectName(ws, a.subjectId), className(ws, a.classId), teacherName(ws, a.teacherId), a.description]
      .some((v) => v.toLowerCase().includes(q))
  })
  const byId = new Map(progress.map((p) => [p.id, p]))

  return (
    <aside className="sched-panel sched-activity-panel" aria-label="Activities">
      <div className="sched-panel-head">
        <div>
          <div className="eyebrow">Activities</div>
          <h2>Activities</h2>
        </div>
        {!readOnly && <button data-tour="add-activity" type="button" className="btn-icon" title="Add activity" aria-label="Add activity" onClick={onAdd}><Plus size={16} aria-hidden="true" /></button>}
      </div>
      <label className="sched-search">
        <Search size={14} aria-hidden="true" />
        <input className="input" placeholder="Search activities, subjects, teachers..." value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <Droppable droppableId="activities" type="OCCURRENCE" isDropDisabled={readOnly}>
        {(drop: DroppableProvided) => (
          <div ref={drop.innerRef} {...drop.droppableProps} className="sched-activity-list">
            {items.length === 0 ? (
              <div className="sched-empty">No activities yet. Add one to begin scheduling.</div>
            ) : items.map((a, index) => {
              const p = byId.get(a.id)
              const scheduled = p?.scheduled || 0
              const required = p?.required || 0
              const percent = p?.percent || 0
              return (
                <Draggable key={a.id} draggableId={`activity:${a.id}`} index={index} isDragDisabled={readOnly}>
                  {(drag: DraggableProvided) => (
                    <div
                      ref={drag.innerRef}
                      {...drag.draggableProps}
                      {...drag.dragHandleProps}
                      className={`sched-activity ${selectedActivityId === a.id ? 'is-selected' : ''} ${!a.enabled ? 'is-disabled' : ''}`}
                      style={{ ...drag.draggableProps.style, borderInlineStartColor: a.color }}
                      onClick={() => onSelect(a)}
                    >
                      <div className="sched-activity-top">
                        {!readOnly && <GripVertical size={13} aria-hidden="true" className="sched-occ-grip" />}
                        <div className="sched-activity-title">{a.name}</div>
                        {!readOnly && (
                          <div className="sched-activity-actions">
                            <button type="button" className="btn-icon builder-small-btn" aria-label={`Edit ${a.name}`} onClick={(e) => { e.stopPropagation(); onEdit(a) }}><Pencil size={12} aria-hidden="true" /></button>
                            <button type="button" className="btn-icon builder-small-btn" aria-label={`Delete ${a.name}`} onClick={(e) => { e.stopPropagation(); onDelete(a) }}><Trash2 size={12} aria-hidden="true" /></button>
                          </div>
                        )}
                      </div>
                      <div className="sched-activity-sub">
                        {subjectName(ws, a.subjectId) || 'No subject'} · {className(ws, a.classId) || 'No class'}
                      </div>
                      <div className="sched-activity-sub">
                        Length {a.length} · Quantity {a.quantity} · {teacherName(ws, a.teacherId) || 'No teacher'}
                      </div>
                      <div className="sched-progress-row">
                        <div className="sched-progress-track"><div className="sched-progress-fill" style={{ width: `${percent}%`, background: a.color }} /></div>
                        <span className="tabular">{scheduled}/{required}</span>
                      </div>
                    </div>
                  )}
                </Draggable>
              )
            })}
            {drop.placeholder}
          </div>
        )}
      </Droppable>
    </aside>
  )
}
