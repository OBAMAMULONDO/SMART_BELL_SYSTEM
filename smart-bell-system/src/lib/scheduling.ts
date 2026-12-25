export interface Conflict {
  code: string
  severity: 'blocking' | 'warning'
  message: string
  target?: { type?: string; id?: string }
  otherOccurrenceId?: string
  otherClassId?: string
}

export interface Curriculum { id: string; name: string; type: string; isActive: boolean }
export interface DayItem { id: string; dayOfWeek: number; label: string; enabled: boolean }
export interface PeriodItem { id: string; name: string; startTime: string; endTime: string; durationMinutes: number; enabled: boolean; order: number }
export interface BreakItem { id: string; title: string; afterPeriodId: string | null; startTime: string; endTime: string; durationMinutes: number; autoAdjust: boolean }
export interface ClassItem { id: string; name: string; code: string; curriculumId: string | null; status: 'active' | 'inactive' }
export interface RoomItem { id: string; name: string; capacity: number | null; type: string; isActive: boolean }
export interface Subject {
  _id: string
  name: string
  code: string
  abbreviation: string
  description: string
  curriculumId: string | null
  category: string
  educationLevel: string
  color: string
  isActive: boolean
  metadata: Record<string, unknown>
}
export interface Availability {
  unavailableDays: string[]
  unavailableSlots: { dayId: string; periodId: string }[]
  preferredSlots: { dayId: string; periodId: string }[]
  maxPerDay: number | null
  maxPerWeek: number | null
  minPerDay: number | null
}
export interface Teacher {
  _id: string
  fullName: string
  code: string
  email: string
  availability: Availability
  isActive: boolean
}
export interface Qualification {
  _id: string
  teacherId: string
  subjectId: string
  qualificationLevel: string
  status: 'active' | 'inactive'
  notes: string
}
export interface Requirement {
  _id: string
  classId: string
  subjectId: string
  requiredPeriodsPerWeek: number
  preferredPeriodsPerWeek: number | null
  isRequired: boolean
}
export interface Activity {
  id: string
  name: string
  description: string
  classId: string
  subjectId: string | null
  teacherId: string | null
  roomId: string | null
  length: number
  quantity: number
  color: string
  enabled: boolean
}
export interface Occurrence {
  id: string
  activityId: string
  classId: string
  subjectId: string | null
  teacherId: string | null
  roomId: string | null
  dayId: string
  startPeriodId: string
  duration: number
  overrides: { qualificationOverride?: boolean; workloadOverride?: boolean; subjectArchiveOverride?: boolean; reason?: string; actor?: string }
  startTime?: string
  endTime?: string
  createdAt?: string
}

export interface Workspace {
  _id?: string
  tenantId?: string
  name: string
  description: string
  academicPeriod: string
  mode: string
  startTime: string
  endTime: string
  autoCalculate: boolean
  status: 'draft' | 'published'
  version: number
  publishedAt?: string | null
  curricula: Curriculum[]
  days: DayItem[]
  periods: PeriodItem[]
  breaks: BreakItem[]
  classes: ClassItem[]
  rooms: RoomItem[]
  subjects: Subject[]
  teachers: Teacher[]
  qualifications: Qualification[]
  requirements: Requirement[]
  activities: Activity[]
  occurrences: Occurrence[]
}

export interface ActivityProgress {
  id: string
  name: string
  color: string
  length: number
  requiredOccurrences: number
  required: number
  scheduled: number
  remaining: number
  occurrences: number
  percent: number
}
export interface Progress {
  activities: ActivityProgress[]
  totalRequired: number
  totalScheduled: number
  totalRemaining: number
  percent: number
  requirements: (Requirement & { scheduled: number; remaining: number; percent: number })[]
  teacherWorkload: { teacherId: string; fullName: string; daily: { dayId: string; label: string; periods: number }[]; weekly: number; maxPerDay: number | null; maxPerWeek: number | null }[]
}
export interface SlotEvaluation { severity: 'ok' | 'warning' | 'blocked'; conflicts: Conflict[] }
export interface TeacherMatch { teacherId: string; fullName: string; status: 'available' | 'warning' | 'blocked' | 'unqualified'; reason: string; score: number; qualificationLevel?: string; dailyLoad?: number; weeklyLoad?: number; preferred?: boolean; conflicts?: Conflict[] }
export interface RoomMatch { roomId: string; name: string; status: 'available' | 'blocked'; reason: string; conflicts?: Conflict[] }
export interface AvailabilityCell { periodId: string; periodName: string; status: 'available' | 'unavailable' | 'preferred' | 'assigned'; occurrenceId: string | null; activityName: string }
export interface AvailabilityRow { dayId: string; label: string; slots: AvailabilityCell[] }

export type Perspective = 'class' | 'teacher' | 'room'

export const ACTIVITY_COLORS = ['#059669', '#2563EB', '#7C3AED', '#D97706', '#DC2626', '#0891B2', '#4F46E5', '#475569']

export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export function orderedPeriods(ws: Workspace): PeriodItem[] {
  return [...ws.periods].filter((p) => p.enabled !== false).sort((a, b) => a.order - b.order)
}

export function activeDays(ws: Workspace): DayItem[] {
  return ws.days.filter((d) => d.enabled !== false).sort((a, b) => a.dayOfWeek - b.dayOfWeek)
}

export function spanPeriods(ws: Workspace, startPeriodId: string, duration: number): PeriodItem[] {
  const list = orderedPeriods(ws)
  const start = list.findIndex((p) => p.id === startPeriodId)
  if (start < 0) return []
  return list.slice(start, start + Math.max(1, duration))
}

export function occurrenceSlots(occ: Occurrence, ws: Workspace): string[] {
  return spanPeriods(ws, occ.startPeriodId, occ.duration).map((p) => `${occ.dayId}:${p.id}`)
}

export function subjectName(ws: Workspace, id?: string | null): string {
  return ws.subjects.find((s) => s._id === id)?.name || ''
}

export function teacherName(ws: Workspace, id?: string | null): string {
  return ws.teachers.find((t) => t._id === id)?.fullName || ''
}

export function className(ws: Workspace, id?: string | null): string {
  return ws.classes.find((c) => c.id === id)?.name || ''
}

export function roomName(ws: Workspace, id?: string | null): string {
  return ws.rooms.find((r) => r.id === id)?.name || ''
}
