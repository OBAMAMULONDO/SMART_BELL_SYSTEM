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

let accessToken = ''
let csrfToken = ''
let refreshInFlight: Promise<boolean> | null = null

function readCookie(name: string): string {
  const pair = document.cookie.split(';').map((v) => v.trim()).find((v) => v.startsWith(`${name}=`))
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : ''
}

export function setAccessToken(token: string) { accessToken = token }
export function getAccessToken() { return accessToken }
export function clearAccessToken() { accessToken = ''; csrfToken = '' }

function headersFor(init?: RequestInit, retry = false): HeadersInit {
  const headers = new Headers({ 'Content-Type': 'application/json', ...(init?.headers || {}) })
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  const method = (init?.method || 'GET').toUpperCase()
  if (!retry && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const token = csrfToken || readCookie('sb_csrf')
    if (token) headers.set('X-CSRF-Token', token)
  }
  return headers
}

export async function refreshSession(): Promise<{ user: AuthUser; accessToken: string; csrfToken: string } | null> {
  if (refreshInFlight) { const ok = await refreshInFlight; return ok ? { user: currentUser, accessToken, csrfToken } : null }
  refreshInFlight = (async () => {
    const token = csrfToken || readCookie('sb_csrf')
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(token ? { 'X-CSRF-Token': token } : {}) },
      body: '{}',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.accessToken) { clearAccessToken(); currentUser = null as unknown as AuthUser; return false }
    accessToken = String(data.accessToken)
    csrfToken = String(data.csrfToken || readCookie('sb_csrf'))
    currentUser = data.user
    return true
  })()
  try { return await refreshInFlight ? { user: currentUser, accessToken, csrfToken } : null }
  finally { refreshInFlight = null }
}

let currentUser: AuthUser = null as unknown as AuthUser

async function request<T>(path: string, init?: RequestInit, retry = false): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: headersFor(init, retry),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && !retry && !path.startsWith('/api/auth/')) {
      const refreshed = await refreshSession()
      if (refreshed) return request<T>(path, init, true)
      throw new Error('Session expired. Please sign in again.')
    }
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data as T
}

export const api = {
  getMe: () => request<{ user: AuthUser }>('/api/auth/me').then((r) => { currentUser = r.user; return r.user }),
  login: (email: string, password: string) =>
    request<{ user: AuthUser; accessToken: string; csrfToken: string; ok: boolean }>('/api/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }).then((r) => { accessToken = r.accessToken; csrfToken = r.csrfToken; currentUser = r.user; return r.user }),
  register: (name: string, email: string, password: string) =>
    request<{ user: AuthUser; accessToken: string; csrfToken: string; ok: boolean }>('/api/auth/register', {
      method: 'POST', body: JSON.stringify({ name, email, password }),
    }).then((r) => { accessToken = r.accessToken; csrfToken = r.csrfToken; currentUser = r.user; return r.user }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }).then((r) => { clearAccessToken(); currentUser = null as unknown as AuthUser; return r }),
  getSessions: () => request<{ sessions: { id: string; createdAt: string; lastUsedAt: string | null; idleExpiresAt: string; absoluteExpiresAt: string; userAgent: string; ip: string; current: boolean }[] }>('/api/auth/sessions'),
  revokeSession: (id: string) => request<{ ok: boolean }>(`/api/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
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
  getTimetableCatalog: () =>
    request<{ timetables: Record<string, unknown>[]; versions: VersionRecord[]; bell: BellStatus }>('/api/timetables/catalog'),
  getWeeklyBellSchedule: (timetableId?: string) =>
    request<WeeklyBellScheduleResponse>(`/api/timetables/weekly${timetableId ? `?timetableId=${encodeURIComponent(timetableId)}` : ''}`),
  createTimetableVersioned: (body: Record<string, unknown>) =>
    request<{ timetable: Record<string, unknown>; workspace: Workspace; conflicts: SConflict[] }>('/api/timetables/versions', {
      method: 'POST', body: JSON.stringify(body),
    }),
  loadTimetableVersioned: (id: string) =>
    request<{ timetable: Record<string, unknown>; workspace: Workspace; validation: { blocking: SConflict[]; conflicts: SConflict[]; progress?: Progress }; versions: VersionRecord[] }>(`/api/timetables/versions/${id}`),
  saveTimetableVersioned: (id: string, body: Record<string, unknown>) =>
    request<{ timetable: Record<string, unknown>; workspace: Workspace; conflicts: SConflict[] }>(`/api/timetables/versions/${id}`, {
      method: 'PUT', body: JSON.stringify(body),
    }),
  publishTimetableVersioned: (id: string, expectedVersion?: number) =>
    request<{ version: VersionRecord; timetable: Record<string, unknown>; checksum: string; conflicts: SConflict[] }>(`/api/timetables/versions/${id}/publish`, {
      method: 'POST', body: JSON.stringify({ expectedVersion }),
    }),
  deleteTimetableVersioned: (id: string) =>
    request<{ ok: boolean; versionsDeleted: number; wasActiveBell: boolean }>(`/api/timetables/versions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  timetableAction: (id: string, action: 'duplicate' | 'rename' | 'archive' | 'delete', body: Record<string, unknown>) =>
    request<{ timetable: Record<string, unknown> }>(`/api/timetables/versions/${id}/${action}`, {
      method: 'POST', body: JSON.stringify(body),
    }),
  restoreVersion: (versionId: string, publish = false) =>
    request<{ timetable: Record<string, unknown>; version?: VersionRecord }>(`/api/timetables/versions/restore/${versionId}`, {
      method: 'POST', body: JSON.stringify({ publish }),
    }),
  previewTimeChange: (id: string, body: Record<string, unknown>) =>
    request<{ requiresConfirmation?: boolean; preview?: { conflicts: SConflict[]; blocking: SConflict[]; changes: { before?: { startTime?: string; endTime?: string }; after?: { startTime?: string; endTime?: string } }[] }; applied?: boolean; workspace?: Workspace; timetable?: VersionRecord; conflicts?: SConflict[] }>(`/api/timetables/versions/${id}/time-change`, {
      method: 'POST', body: JSON.stringify(body),
    }),
  previewPeriodChange: (id: string, body: Record<string, unknown>) =>
    request<{ requiresConfirmation?: boolean; preview?: { conflicts: SConflict[]; blocking: SConflict[]; changes: { name: string; before: string; after: string }[]; affected: unknown[] }; applied?: boolean; workspace: Workspace; timetable?: VersionRecord; conflicts?: SConflict[] }>(`/api/timetables/versions/${id}/period-change`, {
      method: 'POST', body: JSON.stringify(body),
    }),
  validateMove: (id: string, body: Record<string, unknown>) =>
    request<{ allowed: boolean; severity: string; conflicts: SConflict[]; blocking: SConflict[]; progress?: Progress }>(`/api/timetables/versions/${id}/validate`, {
      method: 'POST', body: JSON.stringify(body),
    }),
  importTimetableExcel: (body: Record<string, unknown>) =>
    request<{ requiresConfirmation?: boolean; preview?: Record<string, unknown>; timetable?: Record<string, unknown>; conflicts?: SConflict[]; summary?: Record<string, number> }>('/api/timetables/versions/import', {
      method: 'POST', body: JSON.stringify(body),
    }),
  calculateTimetableVersioned: (id: string, workspace: Workspace) =>
    request<{ workspace: Workspace; changes: { type: string; id: string; name: string; before: string; after: string }[] }>(`/api/timetables/versions/${id}/calculate`, {
      method: 'POST', body: JSON.stringify({ workspace }),
    }),
  getTimetableProgress: (id: string) => request<Progress>(`/api/timetables/versions/${id}/progress`),
  getTimetableAvailability: (id: string, teacherId: string) =>
    request<{ matrix: AvailabilityRow[]; workload: Progress['teacherWorkload'] }>(`/api/timetables/versions/${id}/availability?teacherId=${encodeURIComponent(teacherId)}`),
  getBellStatus: () => request<BellStatus>('/api/bell/status'),
  setActiveBellSchedule: (timetableId: string, version: number) =>
    request<{ bell: BellStatus }>('/api/bell/activate', { method: 'POST', body: JSON.stringify({ timetableId, version }) }),
  syncBellDevice: (body: Record<string, unknown>) =>
    request<{ bell: BellStatus }>('/api/bell/sync', { method: 'POST', body: JSON.stringify(body) }),
<<<<<<< HEAD
=======
  getServerInfo: () => request<{ ok: boolean; apiBaseUrl: string; appBaseUrl: string; selfOrigins: string[] }>('/api/health'),
>>>>>>> origin/main
  getDeviceStatus: () => request<DeviceStatus>('/api/device/status'),
  saveDeviceEndpoint: (endpointUrl: string, endpointEnabled: boolean) =>
    request<{ device: DeviceStatus }>('/api/device/endpoint', { method: 'PUT', body: JSON.stringify({ endpointUrl, endpointEnabled }) }),
  testDeviceEndpoint: () =>
    request<{ push: { ok: boolean; status?: number; error?: string; reason?: string; latencyMs?: number }; device: DeviceStatus }>('/api/device/test', { method: 'POST', body: JSON.stringify({}) }),
  sendDeviceCommand: (action: 'ring' | 'on' | 'off' | 'stop', durationMs?: number) =>
    request<{ command: DeviceCommand; push: { ok: boolean; reason?: string; error?: string }; device: DeviceStatus }>('/api/device/command', { method: 'POST', body: JSON.stringify({ action, durationMs }) }),
  setMasterEnabled: (enabled: boolean) =>
    request<{ device: DeviceStatus }>('/api/device/master', { method: 'PUT', body: JSON.stringify({ enabled }) }),
  setBellEventMuted: (key: string, muted: boolean) =>
    request<{ device: DeviceStatus }>('/api/device/rules/event', { method: 'PUT', body: JSON.stringify({ key, muted }) }),
  getAuditEvents: (limit = 100) =>
    request<{ events: AuditEvent[] }>(`/api/audit?limit=${limit}`),
  getOnboardingProgress: () =>
    request<{ progress: OnboardingProgress }>('/api/onboarding/progress'),
  saveOnboardingProgress: (patch: Partial<OnboardingProgress>) =>
    request<{ progress: OnboardingProgress }>('/api/onboarding/progress', {
      method: 'PUT', body: JSON.stringify(patch),
    }),
  resetOnboardingProgress: () =>
    request<{ progress: OnboardingProgress }>('/api/onboarding/reset', {
      method: 'POST', body: '{}',
    }),
  getOnboardingContext: () =>
    request<OnboardingContext>('/api/onboarding/context'),
  getReportModel: (params: Record<string, string | number | boolean | undefined>) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
    return request<{ model: ReportModel }>(`/api/reports/model?${q.toString()}`)
  },
  fetchReportHtml: async (params: Record<string, string | number | boolean | undefined>): Promise<string> => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries({ ...params, format: 'html' })) if (v !== undefined && v !== '') q.set(k, String(v))
    const headers = new Headers()
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
    const res = await fetch(`/api/reports/export?${q.toString()}`, { credentials: 'include', headers })
    if (res.status === 401) {
      const refreshed = await refreshSession()
      if (refreshed) return api.fetchReportHtml(params)
      throw new Error('Session expired. Please sign in again.')
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({} as { error?: string }))
      throw new Error(data.error || `Preview failed (${res.status})`)
    }
    return res.text()
  },
  downloadReport: async (params: Record<string, string | number | boolean | undefined>, filename: string): Promise<void> => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v))
    const headers = new Headers()
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
    const res = await fetch(`/api/reports/export?${q.toString()}`, { credentials: 'include', headers })
    if (res.status === 401) {
      const refreshed = await refreshSession()
      if (refreshed) return api.downloadReport(params, filename)
      throw new Error('Session expired. Please sign in again.')
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({} as { error?: string }))
      throw new Error(data.error || `Export failed (${res.status})`)
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  },
}

export interface ReportModel {
  title: string
  entityLabel: string
  type: string
  meta: { footer: string; generatedDate: string; name: string; version: number | null; source: string; academicPeriod: string }
  options: Record<string, unknown>
  classTables: unknown[]
  teacherTables: unknown[]
  roomTables: unknown[]
  subjectRows: unknown[]
  workloadRows: unknown[]
  activityRows: unknown[]
  unscheduled: unknown[]
}

export interface VersionRecord {
  _id: string
  timetableId?: string
  version: number
  name: string
  checksum: string
  publishedAt: string
  publishedBy: string
  restorationOf?: number | null
}

export interface BellStatus {
  active: Record<string, unknown>
  device: Record<string, unknown>
  schedule: { timetableId: string; version: number; checksum: string; days: Record<string, unknown[]>; timezone: string } | null
  synchronized: boolean
  pending: boolean
  upcoming: { eventId: string; type: string; title: string; startTime: string; day: string; minutesUntil: number }[]
  timezone: string
}

export interface WeeklyBellOption {
  _id: string
  name: string
  createdAt: string | null
  publishedAt: string | null
  publishedVersion: number
  checksum: string
  status: string
  academicPeriod: string
  mode: string
  isActiveBell: boolean
}

export interface WeeklyBellVersion {
  _id: string
  timetableId: string
  version: number
  name: string
  checksum: string
  publishedAt: string
  publishedBy: string
  bellEvents: { days: Record<string, unknown[]> } | null
  snapshot: Record<string, unknown> | null
}

export interface WeeklyBellScheduleResponse {
  verifiedOnly: boolean
  timetables: WeeklyBellOption[]
  selected: WeeklyBellOption | null
  version: WeeklyBellVersion | null
  bell: BellStatus
  timezone: string
}

export interface DeviceCommand {
  id: string
  action: 'none' | 'ring' | 'on' | 'off' | 'stop'
  durationMs: number
  issuedAt: string | null
  issuedBy: string
  expiresAt: string | null
  status: 'none' | 'pending' | 'dispatched' | 'delivered' | 'failed' | 'expired'
  ackAt: string | null
  lastError: string
}

export interface BellRuleEvent {
  eventId: string
  day: string
  key: string
  type: string
  title: string
  startTime: string
  endTime: string
  muted: boolean
}

export interface DeviceStatus {
  timezone: string
  deviceKey: string
  endpointUrl: string
  endpointEnabled: boolean
  online: boolean
  device: Record<string, unknown> & { deviceId: string; firmwareVersion: string; lastSyncAt: string | null; status: string; wifi: string; relayState: string; lastPollAt: string | null; lastPushAt: string | null; lastPushStatus: string }
  active: Record<string, unknown> & { timetableId: string | null; name: string; version: number | null; checksum: string }
  schedule: { checksum: string; days: Record<string, unknown[]> } | null
  synchronized: boolean
  pending: boolean
  masterEnabled: boolean
  mutedEvents: string[]
  command: DeviceCommand
  events: BellRuleEvent[]
  upcoming: BellRuleEvent[]
  nextRing: BellRuleEvent | null
}

export interface AuditEvent {
  _id: string
  action: string
  actor: string
  entityType: string
  entityId: string
  createdAt: string
  before?: unknown
  after?: unknown
  detail?: Record<string, unknown>
}

export interface OnboardingProgress {
  tenantId: string
  userId: string
  version: number
  status: 'welcome' | 'in_progress' | 'paused' | 'completed' | 'skipped'
  section: string
  stepKey: string
  completedSteps: string[]
  skippedSteps: string[]
<<<<<<< HEAD
  verification: Record<string, { status?: 'completed' | 'skipped' | string; at?: string; route?: string;[key: string]: unknown }>
=======
  verification: Record<string, { status?: 'completed' | 'skipped' | string; at?: string; route?: string; [key: string]: unknown }>
>>>>>>> origin/main
  createdRecords: {
    timetableIds: string[]
    classIds: string[]
    subjectIds: string[]
    teacherIds: string[]
    roomIds: string[]
  }
  welcomeAccepted: boolean
  welcomeDismissed: boolean
  startedAt: string | null
  lastActivityAt: string | null
  completedAt: string | null
  skippedAt: string | null
}

export interface OnboardingContext {
  counts: Record<string, number>
  bell: {
    activeTimetableId: string | null
    activeName: string
    activeVersion: number | null
    timezone: string
    eventsCount: number
    masterEnabled: boolean
    mutedEventsCount: number
    deviceOnline: boolean
    endpointUrl: string
    endpointEnabled: boolean
  }
  integration: { provider: string; configured: boolean }
  progress: Record<string, unknown> | null
}
