import { store } from './store.js';
import { isHHMM } from '../utils/time.js';

export function defaultTemplate() {
  const base = [
    ['07:30','08:10'],['08:10','08:50'],['08:50','09:30'],['09:30','10:10'],['10:10','10:50'],
    ['10:50','11:30'],['11:30','12:10'],['12:10','12:50'],['12:50','13:30'],['13:30','14:10'],
  ];
  return base.map((t, i) => ({ periodNumber: i+1, label: `Chamber ${i+1}`, startTime: t[0], endTime: t[1], ringStart: true, ringEnd: true, enabled: true }));
}

export async function ensureDefaults(tenantId) {
  const existing = await store.getDefaults(tenantId);
  if (existing.length) return existing;
  return store.bulkSetDefaults(tenantId, defaultTemplate());
}

function normalizeDefault(d) {
  return { periodNumber: Number(d.periodNumber), label: d.label || `Chamber ${d.periodNumber}`, startTime: d.startTime, endTime: d.endTime, ringStart: d.ringStart !== false, ringEnd: d.ringEnd !== false, enabled: d.enabled !== false };
}

export function validatePeriod(p) {
  if (!Number.isInteger(Number(p.periodNumber)) || p.periodNumber < 1 || p.periodNumber > 10) return 'periodNumber must be 1-10';
  if (!isHHMM(p.startTime) || !isHHMM(p.endTime)) return 'start/end time must be HH:MM';
  if (p.startTime >= p.endTime) return 'start time must be before end time';
  return null;
}

export async function getSchedule(tenantId) {
  const [defaultPeriods, dayOverrides] = await Promise.all([ensureDefaults(tenantId), store.getOverrides(tenantId)]);
  return { defaultPeriods: defaultPeriods.map(normalizeDefault), dayOverrides };
}

export async function updateDefault(tenantId, periodNumber, patch) {
  const current = (await ensureDefaults(tenantId)).find((p)=>Number(p.periodNumber)===Number(periodNumber));
  if (!current) throw new Error('period not found');
  const next = normalizeDefault({ ...current, ...patch, periodNumber });
  const err = validatePeriod(next); if (err) throw new Error(err);
  return store.upsertDefault(tenantId, periodNumber, next);
}

export async function putOverride(tenantId, body) {
  const periodNumber = Number(body.periodNumber);
  const dayOfWeek = Number(body.dayOfWeek);
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) throw new Error('dayOfWeek must be 1-7');
  if (!Number.isInteger(periodNumber) || periodNumber < 1 || periodNumber > 10) throw new Error('periodNumber must be 1-10');
  const patch = { isMuted: !!body.isMuted };
  if (body.customStart != null) { if (!isHHMM(body.customStart)) throw new Error('customStart must be HH:MM'); patch.customStart = body.customStart; }
  if (body.customEnd != null) { if (!isHHMM(body.customEnd)) throw new Error('customEnd must be HH:MM'); patch.customEnd = body.customEnd; }
  if (patch.customStart && patch.customEnd && patch.customStart >= patch.customEnd) throw new Error('customStart must be before customEnd');
  return store.upsertOverride(tenantId, dayOfWeek, periodNumber, patch);
}

export async function importSchedule(tenantId, payload) {
  const defaults = (payload.defaultPeriods || []).map(normalizeDefault);
  if (defaults.length !== 10) throw new Error('import must include 10 default periods');
  for (const d of defaults) { const err = validatePeriod(d); if (err) throw new Error(`period ${d.periodNumber}: ${err}`); }
  const overrides = (payload.dayOverrides || []).map((o)=>({
    dayOfWeek: Number(o.dayOfWeek), periodNumber: Number(o.periodNumber), isMuted: !!o.isMuted,
    customStart: o.customStart || null, customEnd: o.customEnd || null,
  }));
  for (const o of overrides) { if (o.dayOfWeek<1||o.dayOfWeek>7||o.periodNumber<1||o.periodNumber>10) throw new Error('invalid override'); if (o.customStart && !isHHMM(o.customStart)) throw new Error('invalid customStart'); if (o.customEnd && !isHHMM(o.customEnd)) throw new Error('invalid customEnd'); }
  const [savedDefaults, savedOverrides] = await Promise.all([store.bulkSetDefaults(tenantId, defaults), store.bulkSetOverrides(tenantId, overrides)]);
  return { defaultPeriods: savedDefaults.map(normalizeDefault), dayOverrides: savedOverrides };
}

export function resolveDaySchedule(dayOfWeek, defaults, overrides) {
  return defaults.map((period) => {
    const o = overrides.find((x) => Number(x.dayOfWeek) === Number(dayOfWeek) && Number(x.periodNumber) === Number(period.periodNumber));
    if (!o) return period;
    return { ...period, startTime: o.customStart || period.startTime, endTime: o.customEnd || period.endTime, enabled: !o.isMuted, overridden: true };
  });
}

export async function getTodayBells(tenantId, date = new Date()) {
  const { defaultPeriods, dayOverrides } = await getSchedule(tenantId);
  // JS: Sun=0..Sat=6 -> 1=Mon..7=Sun
  const js = date.getDay();
  const dayOfWeek = js === 0 ? 7 : js;
  const resolved = resolveDaySchedule(dayOfWeek, defaultPeriods, dayOverrides);
  const times = new Set();
  for (const p of resolved) {
    if (!p.enabled) continue;
    if (p.ringStart) times.add(p.startTime);
    if (p.ringEnd) times.add(p.endTime);
  }
  return { dayOfWeek, times: [...times].sort(), periods: resolved };
}
