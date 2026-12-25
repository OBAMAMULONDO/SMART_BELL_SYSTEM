import { BuilderModal } from './BuilderModal'
import { TimetableGrid } from './TimetableGrid'
import { ConflictPanel } from './ConflictPanel'
import { MODE_LABELS, type Conflict, type Timetable } from '../../lib/timetable'

interface Props {
  timetable: Timetable
  conflicts: Conflict[]
  onClose: () => void
  onPublish: () => void
}

export function PreviewModal({ timetable, conflicts, onClose, onPublish }: Props) {
  const blocking = conflicts.some((c) => c.severity === 'blocking')
  return (
    <BuilderModal
      title={`Preview · ${timetable.name}`}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-primary" disabled={blocking} onClick={onPublish}>Publish Timetable</button>
          <button type="button" className="btn" onClick={onClose}>Return to editing</button>
        </>
      }
    >
      <div className="builder-preview-meta">
        <span>{MODE_LABELS[timetable.mode]}</span>
        <span className="status-pill">{timetable.status}</span>
        <span>Schedule {timetable.startTime}–{timetable.endTime}</span>
      </div>
      <ConflictPanel conflicts={conflicts} />
      <TimetableGrid timetable={timetable} conflicts={conflicts} readOnly onEntryMove={() => {}} onBreakMove={() => {}} />
    </BuilderModal>
  )
}
