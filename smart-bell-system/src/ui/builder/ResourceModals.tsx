import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { BuilderModal } from './BuilderModal'
import { ACTIVITY_COLORS, type Activity, type ClassItem, type Curriculum, type DayItem, type PeriodItem, type Requirement, type RoomItem, type Subject, type Teacher, type Workspace } from '../../lib/scheduling'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="sched-field"><span>{label}</span>{children}</label>
}

export function SubjectModal({ initial, curricula, onClose, onSave, onDelete }: {
  initial?: Subject | null
  curricula: Curriculum[]
  onClose: () => void
  onSave: (data: Record<string, unknown>) => Promise<void> | void
  onDelete?: (subject: Subject) => Promise<void> | void
}) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    code: initial?.code || '',
    abbreviation: initial?.abbreviation || '',
    curriculumId: initial?.curriculumId || '',
    category: initial?.category || '',
    educationLevel: initial?.educationLevel || '',
    description: initial?.description || '',
    color: initial?.color || '#059669',
    isActive: initial?.isActive !== false,
  })
  const [error, setError] = useState<string | null>(null)

  //the code on line 31 handle the data submission and validation for the subject modal. It checks if the subject name is provided, and if not, it sets an error message. If the subject name is valid, it calls the onSave function with the subject data, including the curriculumId (or null if not provided) and the _id of the initial subject (if editing). After saving, it closes the modal. If there's an error during saving, it sets the error message accordingly.
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) { setError('Subject name is required'); return }
    try {
      await onSave({ ...form, curriculumId: form.curriculumId || null, _id: initial?._id })
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  return (
    <BuilderModal title={initial ? 'Edit subject' : 'Add subject'} onClose={onClose} footer={<><button type="submit" form="subject-form" className="btn btn-primary">Save subject</button>{initial && onDelete && <button type="button" className="btn btn-danger" onClick={() => void onDelete(initial)}><Trash2 size={14} aria-hidden="true" /> Remove</button>}<button type="button" className="btn" onClick={onClose}>Cancel</button></>}>
      <form id="subject-form" className="sched-form" onSubmit={(e) => void submit(e)}>
        {error && <div className="banner banner-error">{error}</div>}
        <Field label="Name (required)"><input className="input" value={form.name} autoFocus onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <div className="sched-field-row">
          <Field label="Code (optional)"><input className="input" value={form.code} placeholder="e.g. TVET-EL-101" onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
          <Field label="Abbreviation (optional)"><input className="input" value={form.abbreviation} onChange={(e) => setForm({ ...form, abbreviation: e.target.value })} /></Field>
        </div>
        <div className="sched-field-row">
          <Field label="Curriculum / programme (optional)">
            <select className="input" value={form.curriculumId} onChange={(e) => setForm({ ...form, curriculumId: e.target.value })}>
              <option value="">Any / not restricted</option>
              {curricula.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Category (optional)"><input className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
        </div>
        <div className="sched-field-row">
          <Field label="Education level (optional)"><input className="input" value={form.educationLevel} onChange={(e) => setForm({ ...form, educationLevel: e.target.value })} /></Field>
          <Field label="Color"><input type="color" className="input" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></Field>
        </div>
        <Field label="Description (optional)"><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <label className="sched-check"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active</label>
      </form>
    </BuilderModal>
  )
}

export function TeacherModal({ initial, initialQualifications, subjects, days, periods, onClose, onSave }: {
  initial?: Teacher | null
  initialQualifications?: string[]
  subjects: Subject[]
  days: DayItem[]
  periods: PeriodItem[]
  onClose: () => void
  onSave: (data: Record<string, unknown>, qualifications: string[]) => Promise<void> | void
}) {
  const [fullName, setFullName] = useState(initial?.fullName || '')
  const [code, setCode] = useState(initial?.code || '')
  const [email, setEmail] = useState(initial?.email || '')
  const [isActive, setIsActive] = useState(initial?.isActive !== false)
  const [quals, setQuals] = useState<string[]>(initialQualifications || [])
  const [availability, setAvailability] = useState(initial?.availability || { unavailableDays: [], unavailableSlots: [], preferredSlots: [], maxPerDay: null, maxPerWeek: null, minPerDay: null })
  const [slotDay, setSlotDay] = useState(days[0]?.id || '')
  const [slotPeriod, setSlotPeriod] = useState(periods[0]?.id || '')
  const [error, setError] = useState<string | null>(null)
  const addSlot = (field: 'unavailableSlots' | 'preferredSlots') => {
    if (!slotDay || !slotPeriod) return
    const next = { dayId: slotDay, periodId: slotPeriod }
    if ((availability[field] || []).some((s) => s.dayId === next.dayId && s.periodId === next.periodId)) return
    setAvailability({ ...availability, [field]: [...(availability[field] || []), next] })
  }
  //this line 91 controll the form data submission and validation for the teacher modal. It checks if the full name is provided, and if not, it sets an error message. If the full name is valid, it calls the onSave function with the teacher data and qualifications, and then closes the modal. If there's an error during saving, it sets the error message accordingly.
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!fullName.trim()) { setError('Teacher full name is required'); return }
    try {
      await onSave({ _id: initial?._id, fullName: fullName.trim(), code, email, isActive, availability }, quals)
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  return (
    <BuilderModal title={initial ? 'Edit teacher' : 'Add teacher'} onClose={onClose} wide footer={<><button type="submit" form="teacher-form" className="btn btn-primary">Save teacher</button><button type="button" className="btn" onClick={onClose}>Cancel</button></>}>
      <form id="teacher-form" className="sched-form" onSubmit={(e) => void submit(e)}>
        {error && <div className="banner banner-error">{error}</div>}
        <div className="sched-field-row">
          <Field label="Full name (required)"><input className="input" value={fullName} autoFocus onChange={(e) => setFullName(e.target.value)} /></Field>
          <Field label="Code (optional)"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
          <Field label="Email (optional)"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        </div>
        <div className="sched-field"><span>Qualified subjects (multi-select)</span>
          <div className="sched-check-grid">
            {subjects.filter((s) => s.isActive).map((s) => (
              <label key={s._id} className="sched-check"><input type="checkbox" checked={quals.includes(s._id)} onChange={(e) => setQuals(e.target.checked ? [...quals, s._id] : quals.filter((id) => id !== s._id))} /> {s.name}{s.code ? ` (${s.code})` : ''}</label>
            ))}
            {subjects.length === 0 && <span className="sched-empty">Add subjects first to assign qualifications.</span>}
          </div>
        </div>
        <div className="sched-field"><span>Unavailable days</span>
          <div className="builder-day-picker">
            {days.map((d) => <button key={d.id} type="button" className={`day-chip ${availability.unavailableDays.includes(d.id) ? 'is-selected' : ''}`} onClick={() => setAvailability({ ...availability, unavailableDays: availability.unavailableDays.includes(d.id) ? availability.unavailableDays.filter((x) => x !== d.id) : [...availability.unavailableDays, d.id] })}>{d.label}</button>)}
          </div>
        </div>
        <div className="sched-field"><span>Specific period availability</span>
          <div className="sched-slot-add">
            <select className="input" value={slotDay} onChange={(e) => setSlotDay(e.target.value)}>{days.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>
            <select className="input" value={slotPeriod} onChange={(e) => setSlotPeriod(e.target.value)}>{periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <button type="button" className="btn" onClick={() => addSlot('unavailableSlots')}><Plus size={13} aria-hidden="true" /> Unavailable</button>
            <button type="button" className="btn" onClick={() => addSlot('preferredSlots')}><Plus size={13} aria-hidden="true" /> Preferred</button>
          </div>
          <div className="sched-slot-tags">
            {availability.unavailableSlots.map((s) => <button key={`u-${s.dayId}-${s.periodId}`} type="button" className="sched-tag is-unavailable" onClick={() => setAvailability({ ...availability, unavailableSlots: availability.unavailableSlots.filter((x) => !(x.dayId === s.dayId && x.periodId === s.periodId)) })}>Unavailable · {days.find((d) => d.id === s.dayId)?.label} / {periods.find((p) => p.id === s.periodId)?.name} ×</button>)}
            {availability.preferredSlots.map((s) => <button key={`p-${s.dayId}-${s.periodId}`} type="button" className="sched-tag is-preferred" onClick={() => setAvailability({ ...availability, preferredSlots: availability.preferredSlots.filter((x) => !(x.dayId === s.dayId && x.periodId === s.periodId)) })}>Preferred · {days.find((d) => d.id === s.dayId)?.label} / {periods.find((p) => p.id === s.periodId)?.name} ×</button>)}
          </div>
        </div>
        <div className="sched-field-row">
          <Field label="Max periods / day"><input className="input" type="number" min={0} value={availability.maxPerDay ?? ''} onChange={(e) => setAvailability({ ...availability, maxPerDay: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
          <Field label="Max periods / week"><input className="input" type="number" min={0} value={availability.maxPerWeek ?? ''} onChange={(e) => setAvailability({ ...availability, maxPerWeek: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
          <Field label="Min periods / day"><input className="input" type="number" min={0} value={availability.minPerDay ?? ''} onChange={(e) => setAvailability({ ...availability, minPerDay: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
        </div>
        <label className="sched-check"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active</label>
      </form>
    </BuilderModal>
  )
}

export function ClassModal({ initial, curricula, subjects, requirements, onClose, onSave }: {
  initial?: ClassItem | null
  curricula: Curriculum[]
  subjects: Subject[]
  requirements: Requirement[]
  onClose: () => void
  onSave: (data: Record<string, unknown>, requirements: { subjectId: string; requiredPeriodsPerWeek: number }[]) => Promise<void> | void
}) {
  const [name, setName] = useState(initial?.name || '')
  const [code, setCode] = useState(initial?.code || '')
  const [curriculumId, setCurriculumId] = useState(initial?.curriculumId || '')
  const [status, setStatus] = useState<'active' | 'inactive'>(initial?.status || 'active')
  const [rows, setRows] = useState(() => requirements.map((r) => ({ key: `${r.subjectId}-${Math.random().toString(36).slice(2,8)}`, subjectId: r.subjectId, requiredPeriodsPerWeek: r.requiredPeriodsPerWeek })))
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError('Class name is required'); return }
    try {
      await onSave({ id: initial?.id, name: name.trim(), code, curriculumId: curriculumId || null, status }, rows.filter((r) => r.subjectId && r.requiredPeriodsPerWeek > 0).map(({ subjectId, requiredPeriodsPerWeek }) => ({ subjectId, requiredPeriodsPerWeek })))
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  return (
    <BuilderModal title={initial ? 'Edit class' : 'Add class'} onClose={onClose} wide footer={<><button type="submit" form="class-form" className="btn btn-primary">Save class</button><button type="button" className="btn" onClick={onClose}>Cancel</button></>}>
      <form id="class-form" className="sched-form" onSubmit={(e) => void submit(e)}>
        {error && <div className="banner banner-error">{error}</div>}
        <div className="sched-field-row">
          <Field label="Class name (required)"><input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Code (optional)"><input className="input" value={code} onChange={(e) => setCode(e.target.value)} /></Field>
          <Field label="Curriculum (optional)">
            <select className="input" value={curriculumId} onChange={(e) => setCurriculumId(e.target.value)}>
              <option value="">Any / not restricted</option>
              {curricula.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Status"><select className="input" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive')}><option value="active">Active</option><option value="inactive">Inactive</option></select></Field>
        </div>
        <div className="sched-field"><span>Class subject requirements (weekly periods)</span>
          <div className="sched-req-list">
            {rows.map((r) => (
              <div key={r.key} className="sched-req-row">
                <select className="input" value={r.subjectId} onChange={(e) => setRows(rows.map((x) => x.key === r.key ? { ...x, subjectId: e.target.value } : x))}>
                  <option value="">Select subject</option>
                  {subjects.filter((s) => s.isActive).map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
                <input className="input" type="number" min={0} max={50} value={r.requiredPeriodsPerWeek} onChange={(e) => setRows(rows.map((x) => x.key === r.key ? { ...x, requiredPeriodsPerWeek: Number(e.target.value) || 0 } : x))} />
                <button type="button" className="btn-icon" aria-label="Remove requirement" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><Trash2 size={14} aria-hidden="true" /></button>
              </div>
            ))}
            <button type="button" className="btn" onClick={() => setRows([...rows, { key: `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`, subjectId: '', requiredPeriodsPerWeek: 1 }])}><Plus size={13} aria-hidden="true" /> Add requirement</button>
          </div>
        </div>
      </form>
    </BuilderModal>
  )
}

export function RoomModal({ initial, onClose, onSave }: {
  initial?: RoomItem | null
  onClose: () => void
  onSave: (data: Record<string, unknown>) => Promise<void> | void
}) {
  const [name, setName] = useState(initial?.name || '')
  const [capacity, setCapacity] = useState(initial?.capacity != null ? String(initial.capacity) : '')
  const [type, setType] = useState(initial?.type || '')
  const [isActive, setIsActive] = useState(initial?.isActive !== false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError('Room name is required'); return }
    try {
      await onSave({ id: initial?.id, name: name.trim(), capacity: capacity === '' ? null : Number(capacity), type, isActive })
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  return (
    <BuilderModal title={initial ? 'Edit room' : 'Add room'} onClose={onClose} footer={<><button type="submit" form="room-form" className="btn btn-primary">Save room</button><button type="button" className="btn" onClick={onClose}>Cancel</button></>}>
      <form id="room-form" className="sched-form" onSubmit={(e) => void submit(e)}>
        {error && <div className="banner banner-error">{error}</div>}
        <Field label="Room name (required)"><input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} /></Field>
        <div className="sched-field-row">
          <Field label="Capacity (optional)"><input className="input" type="number" min={0} value={capacity} onChange={(e) => setCapacity(e.target.value)} /></Field>
          <Field label="Type (optional)"><input className="input" value={type} placeholder="Lecture, Lab..." onChange={(e) => setType(e.target.value)} /></Field>
        </div>
        <label className="sched-check"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active</label>
      </form>
    </BuilderModal>
  )
}

export function CurriculumModal({ onClose, onSave }: { onClose: () => void; onSave: (data: { name: string; type: string }) => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState('TVET')
  const submit = (e: FormEvent) => { e.preventDefault(); if (!name.trim()) return; onSave({ name: name.trim(), type }); onClose() }
  return (
    <BuilderModal title="Add curriculum / programme" onClose={onClose} footer={<><button type="submit" form="curr-form" className="btn btn-primary">Add curriculum</button><button type="button" className="btn" onClick={onClose}>Cancel</button></>}>
      <form id="curr-form" className="sched-form" onSubmit={submit}>
        <Field label="Name"><input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} placeholder="e.g. TVET, REB, A-Level" /></Field>
        <Field label="Type"><input className="input" value={type} onChange={(e) => setType(e.target.value)} /></Field>
      </form>
    </BuilderModal>
  )
}

export function ActivityModal({ initial, ws, onClose, onSave }: {
  initial?: Activity | null
  ws: Workspace
  onClose: () => void
  onSave: (data: Omit<Activity, 'id'>) => Promise<void> | void
}) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    description: initial?.description || '',
    classId: initial?.classId || ws.classes.find((c) => c.status !== 'inactive')?.id || '',
    subjectId: initial?.subjectId || '',
    teacherId: initial?.teacherId || '',
    roomId: initial?.roomId || '',
    length: initial?.length || 1,
    quantity: initial?.quantity || 1,
    color: initial?.color || ACTIVITY_COLORS[ws.activities.length % ACTIVITY_COLORS.length],
    enabled: initial?.enabled !== false,
  })
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) { setError('Activity name is required'); return }
    if (!form.classId) { setError('Select a class'); return }
    try {
      await onSave({ ...form, subjectId: form.subjectId || null, teacherId: form.teacherId || null, roomId: form.roomId || null, length: Math.max(1, Number(form.length) || 1), quantity: Math.max(0, Number(form.quantity) || 0) })
      onClose()
    } catch (err) { setError(err instanceof Error ? err.message : String(err)) }
  }
  return (
    <BuilderModal title={initial ? 'Edit activity' : 'Add activity'} onClose={onClose} footer={<><button type="submit" form="activity-form" className="btn btn-primary">Save activity</button><button type="button" className="btn" onClick={onClose}>Cancel</button></>}>
      <form id="activity-form" className="sched-form" onSubmit={(e) => void submit(e)}>
        {error && <div className="banner banner-error">{error}</div>}
        <Field label="Activity name (required)"><input className="input" value={form.name} autoFocus onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <div className="sched-field-row">
          <Field label="Class"><select className="input" value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value })}><option value="">Select class</option>{ws.classes.filter((c) => c.status !== 'inactive').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Subject (optional)"><select className="input" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}><option value="">No subject</option>{ws.subjects.filter((s) => s.isActive).map((s) => <option key={s._id} value={s._id}>{s.name}{s.code ? ` (${s.code})` : ''}</option>)}</select></Field>
        </div>
        <div className="sched-field-row">
          <Field label="Preferred teacher"><select className="input" value={form.teacherId} onChange={(e) => setForm({ ...form, teacherId: e.target.value })}><option value="">No teacher</option>{ws.teachers.filter((t) => t.isActive).map((t) => <option key={t._id} value={t._id}>{t.fullName}</option>)}</select></Field>
          <Field label="Preferred room"><select className="input" value={form.roomId} onChange={(e) => setForm({ ...form, roomId: e.target.value })}><option value="">No room</option>{ws.rooms.filter((r) => r.isActive).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        </div>
        <div className="sched-field-row">
          <Field label="Length (consecutive periods)"><input className="input" type="number" min={1} max={ws.periods.length || 10} value={form.length} onChange={(e) => setForm({ ...form, length: Number(e.target.value) || 1 })} /></Field>
          <Field label="Quantity (weekly occurrences)"><input className="input" type="number" min={0} max={50} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) || 0 })} /></Field>
          <Field label="Color"><input type="color" className="input" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></Field>
        </div>
        <Field label="Description (optional)"><textarea className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        <label className="sched-check"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> Enabled</label>
      </form>
    </BuilderModal>
  )
}
