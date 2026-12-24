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
}
