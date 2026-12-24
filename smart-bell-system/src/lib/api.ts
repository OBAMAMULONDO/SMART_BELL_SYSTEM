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
}
