import { store } from './store.js';
import { BELL_TIMEZONE, getBellStatus } from './bellService.js';
import { eventKey, pushToEndpoint } from './deviceService.js';
import { rememberDispatchedEvents } from './bellRuntimeCache.js';

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const LEAD_SECONDS = Math.max(0, Number(process.env.BELL_DISPATCH_LEAD_SECONDS ?? 30));
const lastFired = new Map(); // dedupeKey -> yyyy-mm-dd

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

function dueEvents(status, now) {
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
    // Send 30s before the bell time; keep a small grace window so a delayed tick still dispatches.
    if (remaining > LEAD_SECONDS || remaining < -30) continue;
    due.push({ ...event, day: weekday, dateKey, remainingSeconds: remaining });
  }
  return due;
}

export async function dispatchDueBells(now = new Date()) {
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
    const events = dueEvents(status, now);
    if (!events.length) continue;

    for (const event of events) {
      const dedupeKey = `${tenantId}|${event.day}|${event.startTime}|${eventKey(event)}|${dateKey}`;
      if (lastFired.has(dedupeKey)) continue;
      lastFired.set(dedupeKey, dateKey);

      const payload = {
        type: 'scheduled_bell',
        action: 'ring',
        source: 'schedule',
        sentAt: now.toISOString(),
        leadSeconds: LEAD_SECONDS,
        schedule: {
          timetableId: status.active?.timetableId || null,
          timetableName: status.active?.name || '',
          version: status.active?.version ?? null,
          checksum: status.schedule?.checksum || '',
        },
        event: {
          key: eventKey(event),
          eventId: event.eventId,
          day: event.day,
          startTime: event.startTime,
          endTime: event.endTime || event.startTime,
          title: event.title,
          type: event.type,
          remainingSeconds: event.remainingSeconds,
        },
      };

      const push = await pushToEndpoint(state, payload);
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
          leadSeconds: LEAD_SECONDS,
          remainingSeconds: event.remainingSeconds,
          ok: !!push.ok,
          reason: push.reason || push.error || '',
          status: push.status || null,
        },
      });
      results.push({ tenantId, event: eventKey(event), startTime: event.startTime, remainingSeconds: event.remainingSeconds, ok: !!push.ok, reason: push.reason || push.error || null });
    }
  }
  return { dateKey, weekday, hhmm, nowSeconds, leadSeconds: LEAD_SECONDS, dispatched: results };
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
