export type TimetableMode = 'regular' | 'exam' | 'half-day' | 'holiday' | 'no-mode'
export type TimetableStatus = 'draft' | 'published'

export interface TimetableDay { id: string; dayOfWeek: number; label: string; enabled: boolean }
export interface TimetablePeriod { id: string; name: string; startTime: string; endTime: string; durationMinutes: number; enabled: boolean; order: number }
export interface TimetableBreak { id: string; title: string; afterPeriodId: string | null; startTime: string; endTime: string; durationMinutes: number; autoAdjust: boolean }
export interface TimetableEntry { id: string; dayId: string; periodId: string; title: string; description: string; category: string; color: string; enabled: boolean }

export interface Timetable {
  _id: string
  tenantId: string
  name: string
  description: string
  academicPeriod: string
  mode: TimetableMode
  days: TimetableDay[]
  periods: TimetablePeriod[]
  breaks: TimetableBreak[]
  entries: TimetableEntry[]
  startTime: string
  endTime: string
  autoCalculate: boolean
  status: TimetableStatus
  version: number
  publishedAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface Conflict {
  code: string
  severity: 'blocking' | 'warning'
  message: string
  target: { type: string; id?: string; periodId?: string }
}

export interface CalculationChange {
  type: string
  id: string
  name: string
  before: string
  after: string
}

export interface PreviewResult {
  timetable: Timetable
  changes: CalculationChange[]
  conflicts: Conflict[]
}

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const MODE_LABELS: Record<TimetableMode, string> = {
  'no-mode': 'No Mode Selected',
  regular: 'Regular Schedule',
  exam: 'Exam Mode',
  'half-day': 'Half-Day',
  holiday: 'Holiday Schedule',
}
export const CATEGORY_COLORS: Record<string, { bg: string; border: string; ink: string }> = {
  Lecture: { bg: '#EAF7EE', border: '#A7F3D0', ink: '#065F46' },
  Lab: { bg: '#EAF3FC', border: '#BFDBFE', ink: '#1E40AF' },
  Activity: { bg: '#F1EAFB', border: '#DDD6FE', ink: '#5B21B6' },
  Break: { bg: '#F3F4F6', border: '#E2E8F0', ink: '#475569' },
  Substitution: { bg: '#FCEBDD', border: '#FDBA74', ink: '#9A3412' },
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
}

export function toMinutes(value: string): number | null {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null
  const [h, m] = value.split(':').map(Number)
  return h * 60 + m
}

export function fromMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(total)))
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
}

export function durationBetween(start: string, end: string): number {
  const s = toMinutes(start)
  const e = toMinutes(end)
  return s !== null && e !== null && e > s ? e - s : 0
}
