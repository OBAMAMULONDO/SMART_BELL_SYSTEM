import { createHash } from 'node:crypto';
import { store } from './store.js';
import { calculateTimes } from './timetableEngine.js';
import { orderedPeriods } from './schedulingEngine.js';
import { getBellRuntimeCache, rememberBellSchedule } from './bellRuntimeCache.js';

export const BELL_TIMEZONE = 'Africa/Kigali';

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

export function checksumFor(value) {
  return createHash('sha256').update(canonical(value)).digest('hex');
}

function toMinutes(hhmm) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function generateBellEvents(snapshot) {
  const tt = calculateTimes(snapshot).timetable;
  const periods = orderedPeriods(tt);
  const days = (tt.days || []).filter((d) => d.enabled !== false);
  const startLimit = toMinutes(tt.startTime);
  const endLimit = toMinutes(tt.endTime);
  const conflicts = [];
  const byDay = {};

  for (const day of days) {
    const key = DAY_KEYS[Number(day.dayOfWeek) - 1] || String(day.id);
    const events = [];
    for (const period of periods) {
      const start = toMinutes(period.startTime);
      const end = toMinutes(period.endTime);
      if (start === null || end === null || end <= start) {
        conflicts.push({ code: 'INVALID_BELL_EVENT', severity: 'blocking', message: `Period "${period.name}" has invalid bell times.`, target: { periodId: period.id } });
        continue;
      }
      if (startLimit !== null && start < startLimit) conflicts.push({ code: 'BELL_OUTSIDE_BOUNDARY', severity: 'blocking', message: `Period "${period.name}" starts before ${tt.startTime}.`, target: { periodId: period.id } });
      if (endLimit !== null && end > endLimit) conflicts.push({ code: 'BELL_OUTSIDE_BOUNDARY', severity: 'blocking', message: `Period "${period.name}" ends after ${tt.endTime}.`, target: { periodId: period.id } });
      events.push({ eventId: `event-${tt._id || 'tt'}-v${tt.version || 1}-${key}-ps-${period.id}`, type: 'period_start', title: period.name, startTime: period.startTime, endTime: period.endTime, durationMinutes: end - start, periodId: period.id, enabled: period.enabled !== false });
      events.push({ eventId: `event-${tt._id || 'tt'}-v${tt.version || 1}-${key}-pe-${period.id}`, type: 'period_end', title: `${period.name} End`, startTime: period.endTime, endTime: period.endTime, durationMinutes: 0, periodId: period.id, enabled: period.enabled !== false });
    }
    for (const brk of tt.breaks || []) {
      const start = toMinutes(brk.startTime);
      const end = toMinutes(brk.endTime);
      if (start === null || end === null || end <= start) {
        conflicts.push({ code: 'INVALID_BELL_EVENT', severity: 'blocking', message: `Break "${brk.title}" has invalid bell times.`, target: { breakId: brk.id } });
        continue;
      }
      events.push({ eventId: `event-${tt._id || 'tt'}-v${tt.version || 1}-${key}-bs-${brk.id}`, type: 'break_start', title: brk.title, startTime: brk.startTime, endTime: brk.endTime, durationMinutes: end - start, breakId: brk.id, enabled: brk.enabled !== false });
      events.push({ eventId: `event-${tt._id || 'tt'}-v${tt.version || 1}-${key}-be-${brk.id}`, type: 'break_end', title: `${brk.title} End`, startTime: brk.endTime, endTime: brk.endTime, durationMinutes: 0, breakId: brk.id, enabled: brk.enabled !== false });
    }
    events.sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime) || a.type.localeCompare(b.type));
    for (let i = 1; i < events.length; i += 1) {
      if (events[i].startTime === events[i - 1].startTime && events[i].type !== events[i - 1].type && events[i].type.startsWith('break')) {
        conflicts.push({ code: 'OVERLAPPING_BELL_EVENTS', severity: 'blocking', message: `Bell events collide at ${events[i].startTime} on ${day.label}.`, target: { dayId: day.id } });
      }
    }
    byDay[key] = events.filter((e) => e.enabled);
  }

  const payload = { timetableId: String(tt._id || ''), version: Number(tt.version || 1), timezone: BELL_TIMEZONE, days: byDay };
  return { ...payload, checksum: checksumFor(payload), conflicts };
}

export function kigaliParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BELL_TIMEZONE,
    weekday: 'long',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  return {
    weekday: get('weekday').toLowerCase(),
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    hour,
    minute,
    second,
    hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    hhmmss: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
    nowSeconds: hour * 3600 + minute * 60 + second,
  };
}

export function kigaliDayStartIso(dateKey) {
  const noonUtc = new Date(`${dateKey}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BELL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(noonUtc);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  const localAsUtc = Date.UTC(Number(get('year')), Number(get('month')) - 1, Number(get('day')), Number(get('hour')), Number(get('minute')), Number(get('second')));
  const offsetMs = localAsUtc - noonUtc.getTime();
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) - offsetMs).toISOString();
}

export function ringEventKey(event) {
  return `${event.day}|${event.startTime}|${event.type}|${event.title}`;
}

export function upcomingBellEvents(days, now = new Date(), limit = 8) {
  const { weekday, hhmm } = kigaliParts(now);
  const nowMinutes = toMinutes(hhmm) ?? 0;
  const dayOrder = [...DAY_KEYS.slice(DAY_KEYS.indexOf(weekday)), ...DAY_KEYS.slice(0, DAY_KEYS.indexOf(weekday))];
  const result = [];
  let dayOffset = 0;
  for (const dayKey of dayOrder) {
    for (const event of days?.[dayKey] || []) {
      const mins = toMinutes(event.startTime);
      if (mins === null) continue;
      if (dayOffset === 0 && mins < nowMinutes) continue;
      result.push({ ...event, day: dayKey, dayOffset, minutesUntil: dayOffset * 1440 + mins - nowMinutes });
      if (result.length >= limit) return result;
    }
    dayOffset += 1;
  }
  return result;
}

export function getNextRing(days, now = new Date(), options = {}) {
  if (options.masterEnabled === false) return null;
  const muted = new Set(Array.isArray(options.mutedEvents) ? options.mutedEvents : []);
  const { weekday, nowSeconds } = kigaliParts(now);
  const dayOrder = [...DAY_KEYS.slice(DAY_KEYS.indexOf(weekday)), ...DAY_KEYS.slice(0, DAY_KEYS.indexOf(weekday))];
  for (let dayOffset = 0; dayOffset < dayOrder.length; dayOffset += 1) {
    const day = dayOrder[dayOffset];
    const events = (days?.[day] || [])
      .filter((event) => event && event.enabled !== false)
      .sort((a, b) => (toMinutes(a.startTime) ?? 0) - (toMinutes(b.startTime) ?? 0) || String(a.type).localeCompare(String(b.type)));
    for (const event of events) {
      const mins = toMinutes(event.startTime);
      if (mins === null) continue;
      const key = ringEventKey({ ...event, day });
      if (muted.has(key)) continue;
      const secondsUntil = dayOffset * 86400 + mins * 60 - nowSeconds;
      if (dayOffset === 0 && secondsUntil < 0) continue;
      return { ...event, day, dayOffset, key, secondsUntil };
    }
  }
  return null;
}

export async function getBellStatus(tenantId, now = new Date()) {
  const state = await store.getBellState(tenantId);
  let version = null;
  if (state.active.versionId) version = await store.getVersion(tenantId, state.active.versionId);
  let schedule = version ? { timetableId: version.timetableId, version: version.version, timezone: BELL_TIMEZONE, days: version.bellEvents?.days || {}, checksum: version.checksum } : null;
  let active = state.active;

  if (!schedule) {
    const cache = getBellRuntimeCache(tenantId);
    if (cache?.schedule) {
      schedule = cache.schedule;
      active = cache.active || active;
    }
  }

  // If the published timetable record was deleted, clear stale active/cache state.
  if (state.active.versionId && !version) {
    active = { timetableId: null, versionId: null, version: null, name: '', checksum: '', activatedAt: null, activatedBy: null };
    schedule = null;
    await store.saveBellState(tenantId, { active, device: { pendingChecksum: '', pendingVersion: null, status: 'synced', lastError: 'Active timetable version no longer exists' } });
  }

  const synchronized = Boolean(schedule && state.device.lastSyncChecksum && state.device.lastSyncChecksum === schedule.checksum);
  const pending = Boolean(schedule && state.device.pendingChecksum && state.device.pendingChecksum !== state.device.lastSyncChecksum);
  const upcoming = schedule ? upcomingBellEvents(schedule.days, now) : [];

  const result = {
    active,
    device: { ...state.device, status: pending ? (state.device.status === 'synced' ? 'pending' : state.device.status) : state.device.status },
    schedule,
    synchronized,
    pending,
    upcoming,
    timezone: BELL_TIMEZONE,
  };

  if (schedule) {
    rememberBellSchedule(tenantId, {
      active,
      schedule,
      upcoming,
      masterEnabled: state.masterEnabled !== false,
      mutedEvents: Array.isArray(state.rules?.mutedEvents) ? state.rules.mutedEvents : [],
    });
  }
  return result;
}

export async function setActiveBellSchedule(tenantId, { timetableId, version }, actor) {
  let target = version != null
    ? await store.getVersionByNumber(tenantId, timetableId, version)
    : (await store.listVersions(tenantId, timetableId))[0] || null;
  if (!target) return { error: 'No published version found for this timetable', status: 404 };
  const state = await store.getBellState(tenantId);
  const same = state.active.versionId === String(target._id);
  await store.saveBellState(tenantId, {
    active: { timetableId: String(target.timetableId), versionId: String(target._id), version: target.version, name: target.name, checksum: target.checksum, activatedAt: new Date().toISOString(), activatedBy: actor },
    device: {
      pendingChecksum: target.checksum,
      pendingVersion: target.version,
      status: same && state.device.lastSyncChecksum === target.checksum ? 'synced' : 'pending',
      lastError: '',
    },
  });
  await store.recordAudit({ tenantId, actor, actorId: actor, action: 'active_bell_timetable_changed', entityType: 'bell', entityId: String(target.timetableId), before: state.active, after: { timetableId: target.timetableId, version: target.version, checksum: target.checksum }, detail: { name: target.name } });
  return { status: 200, bell: await getBellStatus(tenantId) };
}

export async function syncBellDevice(tenantId, body, actor) {
  const state = await store.getBellState(tenantId);
  const checksum = String(body?.checksum || '');
  const ok = body?.ok !== false;
  const target = state.active.checksum;
  if (!target) return { error: 'No active bell timetable selected', status: 400 };
  if (!checksum || checksum !== (body?.pending ? state.device.pendingChecksum : target)) {
    await store.saveBellState(tenantId, { device: { status: 'failed', retryCount: Number(state.device.retryCount || 0) + 1, lastError: 'Checksum mismatch; last synchronized schedule preserved' } });
    await store.recordAudit({ tenantId, actor, action: 'device_sync_failed', entityType: 'bell', entityId: state.device.deviceId, detail: { reason: 'checksum_mismatch' } });
    return { error: 'Checksum mismatch; last synchronized schedule preserved', status: 409, bell: await getBellStatus(tenantId) };
  }
  if (!ok || body?.offline) {
    await store.saveBellState(tenantId, { device: { status: body?.offline ? 'offline' : 'failed', retryCount: Number(state.device.retryCount || 0) + 1, lastError: String(body?.error || 'Device offline; last synchronized schedule preserved') } });
    await store.recordAudit({ tenantId, actor, action: 'device_sync_failed', entityType: 'bell', entityId: state.device.deviceId, detail: { error: String(body?.error || 'Device offline') } });
    return { bell: await getBellStatus(tenantId) };
  }
  await store.saveBellState(tenantId, {
    device: { lastSyncChecksum: checksum, lastSyncVersion: state.active.version, lastSyncAt: new Date().toISOString(), pendingChecksum: '', pendingVersion: null, status: 'synced', retryCount: 0, lastError: '', rtcSync: body?.rtcSync !== false, firmwareVersion: String(body?.firmwareVersion || state.device.firmwareVersion) },
  });
  await store.recordAudit({ tenantId, actor, action: 'device_synchronized', entityType: 'bell', entityId: state.device.deviceId, after: { checksum, version: state.active.version } });
  return { bell: await getBellStatus(tenantId) };
}
