import { randomUUID } from 'node:crypto';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const MODES = ['regular', 'exam', 'half-day', 'holiday'];
export const CATEGORIES = ['Lecture', 'Lab', 'Activity', 'Break', 'Substitution'];

export function uid(prefix = 'id') {
  return `${prefix}-${randomUUID().slice(0, 12)}`;
}

export function toMinutes(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}

export function fromMinutes(total) {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(total)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

export function makeDays(dayNumbers = [1, 2, 3, 4, 5, 6]) {
  return Array.from(new Set(dayNumbers.map(Number).filter((d) => d >= 1 && d <= 7)))
    .sort((a, b) => a - b)
    .map((dayOfWeek) => ({ id: `day-${dayOfWeek}`, dayOfWeek, label: DAY_NAMES[dayOfWeek - 1], enabled: true }));
}

export function createTimetable(tenantId, input = {}) {
  const days = Array.isArray(input.days) && input.days.length
    ? input.days.map((d) => typeof d === 'number'
      ? { id: `day-${d}`, dayOfWeek: d, label: DAY_NAMES[d - 1], enabled: true }
      : { id: String(d.id || `day-${d.dayOfWeek}`), dayOfWeek: Number(d.dayOfWeek), label: d.label || DAY_NAMES[Number(d.dayOfWeek) - 1], enabled: d.enabled !== false })
    : makeDays();
  const now = new Date();
  return {
    tenantId,
    name: String(input.name || 'Untitled Timetable').trim(),
    description: String(input.description || ''),
    academicPeriod: String(input.academicPeriod || ''),
    mode: MODES.includes(input.mode) ? input.mode : 'regular',
    days,
    periods: [],
    breaks: [],
    entries: [],
    startTime: toMinutes(input.startTime) !== null ? input.startTime : '07:00',
    endTime: toMinutes(input.endTime) !== null ? input.endTime : '17:00',
    autoCalculate: input.autoCalculate !== false,
    status: 'draft',
    version: 1,
    publishedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function calculateTimes(source) {
  const tt = JSON.parse(JSON.stringify(source || {}));
  tt.periods = Array.isArray(tt.periods) ? tt.periods : [];
  tt.breaks = Array.isArray(tt.breaks) ? tt.breaks : [];
  tt.entries = Array.isArray(tt.entries) ? tt.entries : [];
  tt.days = Array.isArray(tt.days) ? tt.days : [];

  const before = new Map();
  for (const p of tt.periods) before.set(`period:${p.id}`, `${p.startTime || ''}-${p.endTime || ''}`);
  for (const b of tt.breaks) before.set(`break:${b.id}`, `${b.startTime || ''}-${b.endTime || ''}`);

  tt.periods.sort((a, b) => (Number(a.order ?? 0) - Number(b.order ?? 0)));
  tt.periods.forEach((p, i) => { p.order = i; });

  for (const p of tt.periods) {
    const start = toMinutes(p.startTime);
    const end = toMinutes(p.endTime);
    p.durationMinutes = Math.max(0, p.durationMinutes || 0) || (start !== null && end !== null && end > start ? end - start : 0);
  }
  for (const b of tt.breaks) {
    const start = toMinutes(b.startTime);
    const end = toMinutes(b.endTime);
    b.durationMinutes = Math.max(1, Math.round(Number(b.durationMinutes) || (start !== null && end !== null ? end - start : 0)));
    b.autoAdjust = b.autoAdjust !== false;
  }

  if (tt.autoCalculate) {
    const startBoundary = toMinutes(tt.startTime) ?? 7 * 60;
    let cursor = startBoundary;
    const periodIds = new Set(tt.periods.map((p) => p.id));

    for (const b of tt.breaks) {
      if (b.afterPeriodId && !periodIds.has(b.afterPeriodId)) b.afterPeriodId = null;
    }

    const breaksBySlot = new Map();
    for (const b of tt.breaks) {
      const slot = b.afterPeriodId || '__start__';
      if (!breaksBySlot.has(slot)) breaksBySlot.set(slot, []);
      breaksBySlot.get(slot).push(b);
    }

    const placeBreaks = (slotKey) => {
      const group = breaksBySlot.get(slotKey) || [];
      for (const b of group) {
        if (b.autoAdjust) {
          b.startTime = fromMinutes(cursor);
          b.endTime = fromMinutes(cursor + b.durationMinutes);
          cursor += b.durationMinutes;
        } else {
          const fixed = toMinutes(b.startTime) ?? cursor;
          b.startTime = fromMinutes(fixed);
          b.endTime = fromMinutes(fixed + b.durationMinutes);
        }
      }
    };

    placeBreaks('__start__');
    for (const p of tt.periods) {
      const duration = p.durationMinutes || 40;
      p.durationMinutes = duration;
      p.startTime = fromMinutes(cursor);
      p.endTime = fromMinutes(cursor + duration);
      cursor += duration;
      placeBreaks(p.id);
    }
  }

  const changes = [];
  const check = (key, label, item) => {
    const after = `${item.startTime || ''}-${item.endTime || ''}`;
    if (before.has(key) && before.get(key) !== after) changes.push({ type: key.split(':')[0], id: item.id, name: label, before: before.get(key), after });
  };
  for (const p of tt.periods) check(`period:${p.id}`, p.name, p);
  for (const b of tt.breaks) check(`break:${b.id}`, b.title, b);

  return { timetable: tt, changes };
}

export function validateTimetable(tt) {
  const conflicts = [];
  const add = (code, severity, message, target = {}) => conflicts.push({ code, severity, message, target });

  if (!String(tt.name || '').trim()) add('MISSING_NAME', 'blocking', 'Timetable needs a name.', { type: 'timetable' });
  const activeDays = (tt.days || []).filter((d) => d.enabled !== false);
  if (!activeDays.length) add('NO_DAYS', 'blocking', 'Select at least one active weekday.', { type: 'timetable' });
  if (!tt.periods?.length) add('NO_PERIODS', 'blocking', 'Add at least one period.', { type: 'timetable' });
  const startBoundary = toMinutes(tt.startTime);
  const endBoundary = toMinutes(tt.endTime);
  if (startBoundary === null) add('INVALID_START_TIME', 'blocking', 'Timetable start time must be valid HH:MM.', { type: 'timetable' });
  if (endBoundary === null) add('INVALID_END_TIME', 'blocking', 'Timetable end time must be valid HH:MM.', { type: 'timetable' });
  if (startBoundary !== null && endBoundary !== null && endBoundary <= startBoundary) {
    add('OUTSIDE_BOUNDARY', 'blocking', 'Timetable end time must be after start time.', { type: 'timetable' });
  }

  const seen = new Set();
  const checkIds = (items, type) => {
    for (const item of items || []) {
      const key = `${type}:${item.id}`;
      if (seen.has(key)) add('DUPLICATE_ID', 'blocking', `Duplicate ${type} ID: ${item.id}.`, { type, id: item.id });
      seen.add(key);
    }
  };
  checkIds(tt.periods, 'period');
  checkIds(tt.breaks, 'break');
  checkIds(tt.entries, 'entry');

  const timedPeriods = [];
  for (const p of tt.periods || []) {
    const s = toMinutes(p.startTime);
    const e = toMinutes(p.endTime);
    if (s === null || e === null) {
      add('INVALID_PERIOD_TIME', 'blocking', `${p.name}: invalid or missing time.`, { type: 'period', id: p.id });
      continue;
    }
    if (e <= s) {
      add('ZERO_DURATION_PERIOD', 'blocking', `${p.name}: end time must be after start time.`, { type: 'period', id: p.id });
      continue;
    }
    if (startBoundary !== null && s < startBoundary) add('OUTSIDE_BOUNDARY', 'blocking', `${p.name}: starts before configured start time.`, { type: 'period', id: p.id });
    if (endBoundary !== null && e > endBoundary) add('EXCEEDS_DAY_BOUNDARY', 'blocking', `${p.name}: extends past ${tt.endTime}.`, { type: 'period', id: p.id });
    timedPeriods.push({ ...p, s, e });
  }

  const sortedPeriods = [...timedPeriods].sort((a, b) => a.s - b.s);
  for (let i = 1; i < sortedPeriods.length; i += 1) {
    if (sortedPeriods[i].s < sortedPeriods[i - 1].e) {
      add('OVERLAPPING_PERIODS', 'blocking', `${sortedPeriods[i - 1].name} overlaps ${sortedPeriods[i].name}.`, { type: 'period', id: sortedPeriods[i].id });
    }
  }
  for (let i = 1; i < timedPeriods.length; i += 1) {
    if (timedPeriods[i].s < timedPeriods[i - 1].s) {
      add('INVALID_TIME_SEQUENCE', 'warning', `${timedPeriods[i].name} is out of order; use Reorder Periods to fix.`, { type: 'period', id: timedPeriods[i].id });
    }
  }

  const timedBreaks = [];
  for (const b of tt.breaks || []) {
    if (!Number.isInteger(Number(b.durationMinutes)) || Number(b.durationMinutes) < 1) {
      add('INVALID_BREAK_DURATION', 'blocking', `${b.title}: duration must be a positive whole number of minutes.`, { type: 'break', id: b.id });
    }
    const s = toMinutes(b.startTime);
    const e = toMinutes(b.endTime);
    if (s === null || e === null || e <= s) {
      add('INVALID_BREAK_TIME', 'blocking', `${b.title}: invalid break time.`, { type: 'break', id: b.id });
      continue;
    }
    if (startBoundary !== null && s < startBoundary) add('OUTSIDE_BOUNDARY', 'blocking', `${b.title}: starts before configured start time.`, { type: 'break', id: b.id });
    if (endBoundary !== null && e > endBoundary) add('EXCEEDS_DAY_BOUNDARY', 'blocking', `${b.title}: extends past ${tt.endTime}.`, { type: 'break', id: b.id });
    timedBreaks.push({ ...b, s, e });
  }
  const sortedBreaks = [...timedBreaks].sort((a, b) => a.s - b.s);
  for (let i = 1; i < sortedBreaks.length; i += 1) {
    if (sortedBreaks[i].s < sortedBreaks[i - 1].e) {
      add('OVERLAPPING_BREAKS', 'blocking', `${sortedBreaks[i - 1].title} overlaps ${sortedBreaks[i].title}.`, { type: 'break', id: sortedBreaks[i].id });
    }
  }

  for (const b of timedBreaks) {
    for (const p of timedPeriods) {
      if (b.s < p.e && p.s < b.e) {
        add('BREAK_PERIOD_OVERLAP', 'blocking', `${b.title} overlaps ${p.name}.`, { type: 'break', id: b.id });
        break;
      }
    }
  }

  const dayIds = new Set((tt.days || []).map((d) => d.id));
  const periodMap = new Map((tt.periods || []).map((p) => [p.id, p]));
  const cellMap = new Set();
  for (const entry of tt.entries || []) {
    const period = periodMap.get(entry.periodId);
    if (!period) {
      add('INVALID_ENTRY', 'blocking', `Entry "${entry.title}" references a missing period.`, { type: 'entry', id: entry.id });
    } else if (period.enabled === false) {
      add('ENTRY_DISABLED_PERIOD', 'blocking', `Entry "${entry.title}" is assigned to disabled period ${period.name}.`, { type: 'entry', id: entry.id, periodId: period.id });
    }
    if (!dayIds.has(entry.dayId)) {
      add('ENTRY_INACTIVE_DAY', 'blocking', `Entry "${entry.title}" is assigned to an inactive day.`, { type: 'entry', id: entry.id });
    }
    const cellKey = `${entry.dayId}:${entry.periodId}`;
    if (cellMap.has(cellKey)) {
      add('DUPLICATE_ENTRY', 'blocking', `More than one entry in the same day/period cell.`, { type: 'entry', id: entry.id });
    }
    cellMap.add(cellKey);
  }

  return conflicts;
}

export function prepareTimetable(input) {
  const { timetable, changes } = calculateTimes(input);
  return { timetable, changes, conflicts: validateTimetable(timetable) };
}
