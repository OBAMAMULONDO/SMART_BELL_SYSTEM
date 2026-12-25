import { DragDropContext, Draggable, Droppable, type DropResult } from '@hello-pangea/dnd'
import { GripVertical } from 'lucide-react'
import { BuilderModal } from './BuilderModal'
import type { TimetablePeriod } from '../../lib/timetable'

interface Props {
  periods: TimetablePeriod[]
  onClose: () => void
  onReorder: (periods: TimetablePeriod[]) => void
}

export function ReorderPeriodsModal({ periods, onClose, onReorder }: Props) {
  const onDragEnd = (result: DropResult) => {
    if (!result.destination || result.destination.index === result.source.index) return
    const next = [...periods]
    const [moved] = next.splice(result.source.index, 1)
    next.splice(result.destination.index, 0, moved)
    onReorder(next.map((p, i) => ({ ...p, order: i })))
  }

  return (
    <BuilderModal title="Reorder Periods" onClose={onClose} footer={
      <button type="button" className="btn" onClick={onClose}>Done</button>
    }>
      <p style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>Drag periods into the desired order. With auto calculation enabled, you will preview recalculated times before applying.</p>
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="period-order-list">
          {(provided) => (
            <div className="builder-reorder-list" ref={provided.innerRef} {...provided.droppableProps}>
              {periods.map((p, index) => (
                <Draggable key={p.id} draggableId={p.id} index={index}>
                  {(drag) => (
                    <div className="builder-reorder-item" ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps}>
                      <GripVertical size={16} aria-hidden="true" />
                      <span className="builder-reorder-name">{p.name}</span>
                      <span className="tabular builder-reorder-time">{p.startTime}–{p.endTime}</span>
                    </div>
                  )}
                </Draggable>
              ))}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>
    </BuilderModal>
  )
}
