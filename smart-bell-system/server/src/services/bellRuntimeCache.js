const MAX_EVENTS = 10;
const cache = new Map();

function normalizeEvent(event) {
  if (!event || !event.startTime) return null;
  return {
    key: String(event.key || ''),
    eventId: String(event.eventId || ''),
    day: String(event.day || ''),
    type: String(event.type || ''),
    title: String(event.title || ''),
    startTime: String(event.startTime || ''),
    endTime: String(event.endTime || event.startTime || ''),
  };
}

export function rememberBellSchedule(tenantId, payload) {
  if (!tenantId || !payload?.schedule) return;
  const events = Array.isArray(payload.upcoming) ? payload.upcoming.map(normalizeEvent).filter(Boolean).slice(0, MAX_EVENTS) : [];
  const prev = cache.get(tenantId) || {};
  cache.set(tenantId, {
    ...prev,
    tenantId,
    updatedAt: new Date().toISOString(),
    active: payload.active || prev.active || null,
    schedule: payload.schedule || prev.schedule || null,
    upcoming: events.length ? events : (prev.upcoming || []),
    masterEnabled: payload.masterEnabled !== undefined ? !!payload.masterEnabled : prev.masterEnabled,
    mutedEvents: Array.isArray(payload.mutedEvents) ? payload.mutedEvents : (prev.mutedEvents || []),
  });
}

export function rememberDispatchedEvents(tenantId, events) {
  if (!tenantId) return;
  const prev = cache.get(tenantId) || { tenantId, upcoming: [] };
  const normalized = (Array.isArray(events) ? events : [events]).map(normalizeEvent).filter(Boolean);
  const merged = [...normalized, ...(prev.upcoming || [])];
  const seen = new Set();
  const unique = [];
  for (const e of merged) {
    const k = `${e.day}|${e.startTime}|${e.type}|${e.title}`;
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(e);
    if (unique.length >= MAX_EVENTS) break;
  }
  cache.set(tenantId, { ...prev, tenantId, updatedAt: new Date().toISOString(), upcoming: unique });
}

export function getBellRuntimeCache(tenantId) {
  return cache.get(tenantId) || null;
}
