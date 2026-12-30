import { store } from './store.js';
import { BELL_TIMEZONE, getBellStatus } from './bellService.js';
import { eventKey, pushToEndpoint } from './deviceService.js';
import { rememberDispatchedEvents } from './bellRuntimeCache.js';

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
export function leadSeconds(value, fallback) {
  if (value === undefined || value === null) return fallback;
  const trimmed = String(value).trim();
  if (!trimmed) return fallback;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 600 ? parsed : fallback;
}
const LEAD_SECONDS = leadSeconds(process.env.BELL_DISPATCH_LEAD_SECONDS, 30);
const LOCAL_MIN_LEAD_SECONDS = -30;
const lastFired = new Map();
const inFlight = new Map();

function kigaliParts(date = new Date()) {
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
  const weekday = get('weekday').toLowerCase();
  const dateKey = `${get('year')}-${get('month')}-${get('day')}`;
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  const second = Number(get('second'));
  return {
    weekday,
    dateKey,
    hour,
    minute,
    second,
    hhmm: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    nowSeconds: hour * 3600 + minute * 60 + second,
  };
}

function pruneLastFired(currentDateKey) {
  for (const [key, dateKey] of lastFired) {
    if (dateKey !== currentDateKey) lastFired.delete(key);
  }
}

function parseHHMM(value) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || ''));
  if (!m) return null;
  return { hour: Number(m[1]), minute: Number(m[2]), seconds: Number(m[1]) * 3600 + Number(m[2]) * 60 };
}

async function tenantIds() {
  if (typeof store.listBellStateTenantIds === 'function') {
    return store.listBellStateTenantIds();
  }
  return [];
}

function dueEvents(status, now, minLeadSeconds, maxLeadSeconds) {
  const { weekday, dateKey, nowSeconds } = kigaliParts(now);
  if (!status?.schedule?.days || status.masterEnabled === false) return [];
  const muted = new Set(Array.isArray(status.mutedEvents) ? status.mutedEvents : []);
  const events = Array.isArray(status.schedule.days[weekday]) ? status.schedule.days[weekday] : [];
  const due = [];

  for (const event of events) {
    if (!event || !event.enabled) continue;
    if (muted.has(eventKey({ ...event, day: weekday }))) continue;
    const parsed = parseHHMM(event.startTime);
    if (!parsed) continue;
    const remaining = parsed.seconds - nowSeconds;
    if (remaining > maxLeadSeconds || remaining < minLeadSeconds) continue;
    due.push({ ...event, day: weekday, dateKey, remainingSeconds: remaining });
  }
  return due;
}

async function dispatchedEventKeys(tenantId, dateKey) {
  const dayStart = new Date(`${dateKey}T00:00:00+02:00`).toISOString();
  const events = await store.listAuditEvents(tenantId, { action: 'scheduled_bell_dispatched' }, 500, dayStart);
  const keys = new Set();
  for (const entry of events) {
    if (entry?.detail?.dateKey === dateKey && entry.detail.eventKey) keys.add(entry.detail.eventKey);
  }
  return keys;
}

export async function dispatchDueBells(now = new Date(), options = {}) {
  const minLeadSeconds = leadSeconds(options.minLeadSeconds, LOCAL_MIN_LEAD_SECONDS);
  const maxLeadSeconds = Math.max(minLeadSeconds, leadSeconds(options.maxLeadSeconds, LEAD_SECONDS));
  const { weekday, hhmm, dateKey, nowSeconds } = kigaliParts(now);
  pruneLastFired(dateKey);

  const ids = await tenantIds();
  const results = [];
  for (const tenantId of ids) {
    const state = await store.getBellState(tenantId);
    if (!state?.device?.endpointEnabled || !state?.device?.endpointUrl) continue;

    const bell = await getBellStatus(tenantId, now);
    const status = {
      ...bell,
      masterEnabled: state.masterEnabled !== false,
      mutedEvents: Array.isArray(state.rules?.mutedEvents) ? state.rules.mutedEvents : [],
    };
    const events = dueEvents(status, now, minLeadSeconds, maxLeadSeconds);
    if (!events.length) continue;
    const sentKeys = await dispatchedEventKeys(tenantId, dateKey);

    for (const event of events) {
      const key = eventKey(event);
      const dedupeKey = `${tenantId}|${event.day}|${event.startTime}|${key}|${dateKey}`;
      if (lastFired.has(dedupeKey) || sentKeys.has(key) || inFlight.has(dedupeKey)) continue;

      const payload = {
        type: 'scheduled_bell',
        action: 'ring',
        source: 'schedule',
        sentAt: now.toISOString(),
        leadSeconds: event.remainingSeconds,
        schedule: {
          timetableId: status.active?.timetableId || null,
          timetableName: status.active?.name || '',
          version: status.active?.version ?? null,
          checksum: status.schedule?.checksum || '',
        },
        event: {
          key,
          eventId: event.eventId,
          day: event.day,
          startTime: event.startTime,
          endTime: event.endTime || event.startTime,
          title: event.title,
          type: event.type,
          remainingSeconds: event.remainingSeconds,
        },
      };

      const pending = pushToEndpoint(state, payload);
      inFlight.set(dedupeKey, pending);
      const push = await pending;
      inFlight.delete(dedupeKey);
      if (push.ok) {
        lastFired.set(dedupeKey, dateKey);
        sentKeys.add(key);
      }
      rememberDispatchedEvents(tenantId, payload.event);
      await store.recordAudit({
        tenantId,
        actor: 'system:scheduler',
        action: push.ok ? 'scheduled_bell_dispatched' : 'scheduled_bell_dispatch_failed',
        entityType: 'bell',
        entityId: String(status.active?.timetableId || state.device.deviceId || tenantId),
        detail: {
          dateKey,
          eventKey: eventKey(event),
          eventType: event.type,
          startTime: event.startTime,
          day: event.day,
          leadSeconds: event.remainingSeconds,
          remainingSeconds: event.remainingSeconds,
          ok: !!push.ok,
          reason: push.reason || push.error || '',
          status: push.status || null,
        },
      });
      results.push({ tenantId, event: key, startTime: event.startTime, remainingSeconds: event.remainingSeconds, ok: !!push.ok, reason: push.reason || push.error || null });
    }
  }
  return { dateKey, weekday, hhmm, nowSeconds, minLeadSeconds, maxLeadSeconds, dispatched: results };
}

let timer = null;

export function startBellScheduler(intervalMs = 15000) {
  if (timer) return;
  const tick = () => {
    dispatchDueBells().catch((error) => {
      console.error('[bellScheduler] tick failed', error);
    });
  };
  timer = setInterval(tick, intervalMs);
  timer.unref?.();
  tick();
}

export function stopBellScheduler() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}
