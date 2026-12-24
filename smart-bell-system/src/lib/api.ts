export interface DefaultPeriod {
  periodNumber: number
  label: string
  startTime: string
  endTime: string
  ringStart: boolean
  ringEnd: boolean
  enabled: boolean
}

export interface DayOverride {
  dayOfWeek: number
  periodNumber: number
  customStart: string | null
  customEnd: string | null
  isMuted: boolean
}

export interface Schedule {
  defaultPeriods: DefaultPeriod[]
  dayOverrides: DayOverride[]
}

import type { Conflict, PreviewResult, Timetable, TimetableMode } from './timetable'
import type {
  AvailabilityRow,
  Conflict as SConflict,
  Progress,
  Qualification,
  Requirement,
  RoomMatch,
  SlotEvaluation,
  Subject,
  Teacher,
  TeacherMatch,
  Workspace,
} from './scheduling'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: string
  provider: string
}

export interface Draft {
  type?: 'draft'
  action: 'update_default' | 'upsert_override'
  periodNumber: number
  dayOfWeek?: number
  patch: Record<string, unknown>
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data as T
}

export const api = {
  getMe: () => request<{ user: AuthUser }>('/api/auth/me').then((r) => r.user),
  login: (email: string, password: string) =>
    request<{ user: AuthUser; ok: boolean }>('/api/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }).then((r) => r.user),
  register: (name: string, email: string, password: string) =>
    request<{ user: AuthUser; ok: boolean }>('/api/auth/register', {
      method: 'POST', body: JSON.stringify({ name, email, password }),
    }).then((r) => r.user),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  getSchedule: () => request<Schedule>('/api/schedule'),
  getStatus: () => request<Record<string, unknown>>('/api/status'),
  getToday: () => request<string[]>('/api/today'),
  updateDefault: (period: number, patch: Partial<DefaultPeriod>) =>
    request<DefaultPeriod>(`/api/schedule/default/${period}`, { method: 'PUT', body: JSON.stringify(patch) }),
  putOverride: (body: DayOverride) =>
    request<DayOverride>('/api/schedule/override', { method: 'PUT', body: JSON.stringify(body) }),
  deleteOverride: (day: number, period: number) =>
    request<{ ok: boolean }>(`/api/schedule/override/${day}/${period}`, { method: 'DELETE' }),
  importSchedule: (payload: Schedule) =>
    request<Schedule>('/api/schedule/import', { method: 'POST', body: JSON.stringify(payload) }),
  getIntegration: (provider: string) =>
    request<{ provider: string; configured: boolean; enabled: boolean; keyHint: string | null }>(`/api/ai/integration?provider=${provider}`),
  saveIntegration: (provider: string, apiKey: string, enabled: boolean) =>
    request<{ provider: string; configured: boolean; enabled: boolean; keyHint: string }>('/api/ai/integration', {
      method: 'POST', body: JSON.stringify({ provider, apiKey, enabled }),
    }),
  assist: (prompt: string, provider: string, contextRoute: string) =>
    request<{ reply: string; mode: string; drafts: Draft[] }>('/api/ai/assist', {
      method: 'POST', body: JSON.stringify({ prompt, provider, contextRoute }),
    }),
  applyDraft: (draft: Draft) =>
    request<{ ok: boolean }>('/api/ai/apply', { method: 'POST', body: JSON.stringify({ draft }) }),
  listTimetables: () =>
    request<{ timetables: Timetable[] }>('/api/timetables').then((r) => r.timetables),
  getTimetable: (id: string) =>
    request<{ timetable: Timetable; conflicts: Conflict[] }>(`/api/timetables/${id}`),
  createTimetable: (body: {
    name: string
    description?: string
    academicPeriod?: string
    mode?: TimetableMode
    days?: number[]
    startTime?: string
    endTime?: string
    autoCalculate?: boolean
  }) => request<{ timetable: Timetable; conflicts: Conflict[] }>('/api/timetables', {
    method: 'POST', body: JSON.stringify(body),
  }),
  saveTimetable: (timetable: Timetable) =>
    request<{ timetable: Timetable; conflicts: Conflict[] }>(`/api/timetables/${timetable._id}`, {
      method: 'PUT', body: JSON.stringify(timetable),
    }),
  previewTimetable: (timetable: Timetable) =>
    request<PreviewResult>('/api/timetables/preview', {
      method: 'POST', body: JSON.stringify({ timetable }),
    }),
  publishTimetable: (id: string) =>
    request<{ timetable: Timetable; conflicts: Conflict[] }>(`/api/timetables/${id}/publish`, { method: 'POST' }),
  draftFromPublished: (id: string) =>
    request<{ timetable: Timetable }>(`/api/timetables/${id}/draft`, { method: 'POST' }),
  deleteTimetable: (id: string) =>
    request<{ ok: boolean }>(`/api/timetables/${id}`, { method: 'DELETE' }),
  getWorkspace: () =>
    request<{ workspace: Workspace; conflicts: SConflict[]; progress: Progress; valid: boolean }>('/api/timetables/workspace'),
  calculateWorkspace: (workspace: Workspace) =>
    request<{ workspace: Workspace; changes: { type: string; id: string; name: string; before: string; after: string }[] }>('/api/timetables/workspace/calculate', {
      method: 'POST', body: JSON.stringify({ workspace }),
    }),
  saveWorkspace: (payload: Partial<Workspace> & { expectedVersion?: number }) =>
    request<{ workspace: Workspace; conflicts: SConflict[]; progress: Progress }>('/api/timetables/workspace', {
      method: 'PUT', body: JSON.stringify(payload),
    }),
  validateWorkspace: (payload: Record<string, unknown>) =>
    request<SConflict[] | { allowed: boolean; severity: string; conflicts: SConflict[] } | { valid: boolean; blocking: SConflict[]; conflicts: SConflict[]; progress: Progress }>('/api/timetables/workspace/validate', {
      method: 'POST', body: JSON.stringify(payload),
    }),
  evaluateSlots: (payload: { activityId: string; occurrenceId?: string; teacherId?: string | null; roomId?: string | null; workspace?: Record<string, unknown> }) =>
    request<{ slots: Record<string, SlotEvaluation> }>('/api/timetables/workspace/evaluate', {
      method: 'POST', body: JSON.stringify(payload),
    }),
  getMatches: (params: { subjectId?: string | null; classId?: string; dayId: string; startPeriodId: string; duration?: number; workspace?: Record<string, unknown> }) =>
    request<{ teachers: TeacherMatch[]; rooms: RoomMatch[] }>('/api/timetables/workspace/matches', {
      method: 'POST', body: JSON.stringify(params),
    }),
  getAvailability: (teacherId: string) =>
    request<{ matrix: AvailabilityRow[]; workload: Progress['teacherWorkload'] }>(`/api/timetables/workspace/availability?teacherId=${encodeURIComponent(teacherId)}`),
  getProgress: () => request<Progress>('/api/timetables/workspace/progress'),
  publishWorkspace: (expectedVersion?: number) =>
    request<{ workspace: Workspace; conflicts: SConflict[] }>('/api/timetables/workspace/publish', { method: 'POST', body: JSON.stringify({ expectedVersion }) }),
  draftWorkspace: (expectedVersion?: number) =>
    request<{ workspace: Workspace }>('/api/timetables/workspace/draft', { method: 'POST', body: JSON.stringify({ expectedVersion }) }),
  saveSubject: (body: Partial<Subject>) =>
    request<{ subject: Subject }>(body._id ? `/api/timetables/subjects/${body._id}` : '/api/timetables/subjects', {
      method: body._id ? 'PUT' : 'POST', body: JSON.stringify(body),
    }),
  deleteSubject: (id: string) =>
    request<{ ok?: boolean; deactivated?: boolean; usage?: Record<string, number>; subject?: Subject }>(`/api/timetables/subjects/${id}`, { method: 'DELETE' }),
  saveTeacher: (body: Partial<Teacher> & { qualifications?: string[] }) =>
    request<{ teacher: Teacher; qualifications: Qualification[] }>(body._id ? `/api/timetables/teachers/${body._id}` : '/api/timetables/teachers', {
      method: body._id ? 'PUT' : 'POST', body: JSON.stringify(body),
    }),
  saveRequirements: (classId: string, requirements: Partial<Requirement>[]) =>
    request<{ requirements: Requirement[] }>(`/api/timetables/requirements/${encodeURIComponent(classId)}`, {
      method: 'PUT', body: JSON.stringify({ requirements }),
    }),
}
