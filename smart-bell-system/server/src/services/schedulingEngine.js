import { DAY_NAMES, MODES, calculateTimes, uid, toMinutes, fromMinutes } from './timetableEngine.js';

export { DAY_NAMES, MODES, uid, toMinutes, fromMinutes };

export const ACTIVITY_COLORS = ['#059669', '#2563EB', '#7C3AED', '#D97706', '#DC2626', '#0891B2', '#4F46E5', '#475569'];

function arr(value) { return Array.isArray(value) ? value : []; }
function str(value) { return String(value || '').trim(); }
function num(value, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? n : fallback; }
function slotKey(dayId, periodId) { return `${dayId}:${periodId}`; }

export function normalizeWorkspace(input = {}) {
  const days = arr(input.days).length ? arr(input.days).map((d) => ({
    id: String(d.id || `day-${d.dayOfWeek}`),
    dayOfWeek: Number(d.dayOfWeek),
    label: String(d.label || DAY_NAMES[Number(d.dayOfWeek) - 1] || 'Day'),
    enabled: d.enabled !== false,
  })) : [1, 2, 3, 4, 5, 6].map((d) => ({ id: `day-${d}`, dayOfWeek: d, label: DAY_NAMES[d - 1], enabled: true }));

  return {
    tenantId: input.tenantId,
    _id: input._id,
    name: str(input.name || 'School Timetable'),
    description: str(input.description),
    academicPeriod: str(input.academicPeriod),
    mode: MODES.includes(input.mode) ? input.mode : 'regular',
    curricula: arr(input.curricula).map((c) => ({ id: String(c.id || uid('curr')), name: str(c.name), type: str(c.type || 'Custom'), isActive: c.isActive !== false })),
    days,
    periods: arr(input.periods).map((p, i) => ({
      id: String(p.id || uid('p')),
      name: str(p.name || `Period ${i + 1}`),
      startTime: str(p.startTime),
      endTime: str(p.endTime),
      durationMinutes: num(p.durationMinutes, 40),
      enabled: p.enabled !== false,
      order: Number.isInteger(Number(p.order)) ? Number(p.order) : i,
    })).sort((a, b) => a.order - b.order).map((p, i) => ({ ...p, order: i })),
    breaks: arr(input.breaks).map((b) => ({
      id: String(b.id || uid('brk')),
      title: str(b.title || 'Break'),
      afterPeriodId: b.afterPeriodId ? String(b.afterPeriodId) : null,
      startTime: str(b.startTime),
      endTime: str(b.endTime),
      durationMinutes: num(b.durationMinutes, 15),
      autoAdjust: b.autoAdjust !== false,
    })),
    classes: arr(input.classes).map((c) => ({
      id: String(c.id || uid('cls')),
      name: str(c.name),
      code: str(c.code),
      curriculumId: c.curriculumId ? String(c.curriculumId) : null,
      status: c.status === 'inactive' ? 'inactive' : 'active',
    })),
    rooms: arr(input.rooms).map((r) => ({
      id: String(r.id || uid('room')),
      name: str(r.name),
      capacity: r.capacity ? num(r.capacity, 0) : null,
      type: str(r.type),
      isActive: r.isActive !== false,
    })),
    subjects: arr(input.subjects).map((s) => ({
      _id: String(s._id || uid('subj')),
      name: str(s.name),
      code: str(s.code),
      abbreviation: str(s.abbreviation),
      description: str(s.description),
      curriculumId: s.curriculumId ? String(s.curriculumId) : null,
      category: str(s.category),
      educationLevel: str(s.educationLevel),
      color: str(s.color || '#059669'),
      isActive: s.isActive !== false,
      metadata: s.metadata && typeof s.metadata === 'object' ? s.metadata : {},
    })),
    teachers: arr(input.teachers).map((t) => ({
      _id: String(t._id || uid('tchr')),
      fullName: str(t.fullName),
      code: str(t.code),
      email: str(t.email),
      availability: {
        unavailableDays: arr(t.availability?.unavailableDays).map(String),
        unavailableSlots: arr(t.availability?.unavailableSlots).map((s) => ({ dayId: String(s.dayId), periodId: String(s.periodId) })),
        preferredSlots: arr(t.availability?.preferredSlots).map((s) => ({ dayId: String(s.dayId), periodId: String(s.periodId) })),
        maxPerDay: t.availability?.maxPerDay ? num(t.availability.maxPerDay, 0) : null,
        maxPerWeek: t.availability?.maxPerWeek ? num(t.availability.maxPerWeek, 0) : null,
        minPerDay: t.availability?.minPerDay ? num(t.availability.minPerDay, 0) : null,
      },
      isActive: t.isActive !== false,
    })),
    qualifications: arr(input.qualifications).map((q) => ({
      _id: String(q._id || uid('qual')),
      teacherId: String(q.teacherId),
      subjectId: String(q.subjectId),
      qualificationLevel: str(q.qualificationLevel),
      status: q.status === 'inactive' ? 'inactive' : 'active',
      notes: str(q.notes),
    })),
    requirements: arr(input.requirements).map((r) => ({
      _id: String(r._id || uid('req')),
      classId: String(r.classId),
      subjectId: String(r.subjectId),
      requiredPeriodsPerWeek: num(r.requiredPeriodsPerWeek, 0),
      preferredPeriodsPerWeek: r.preferredPeriodsPerWeek ? num(r.preferredPeriodsPerWeek, 0) : null,
      isRequired: r.isRequired !== false,
    })),
    activities: arr(input.activities).map((a) => ({
      id: String(a.id || uid('act')),
      name: str(a.name),
      description: str(a.description),
      classId: String(a.classId || ''),
      subjectId: a.subjectId ? String(a.subjectId) : null,
      teacherId: a.teacherId ? String(a.teacherId) : null,
      roomId: a.roomId ? String(a.roomId) : null,
      length: Math.max(1, Math.floor(num(a.length, 1))),
      quantity: Math.max(0, Math.floor(num(a.quantity, 0))),
      color: str(a.color || '#059669'),
      enabled: a.enabled !== false,
    })),
    occurrences: arr(input.occurrences).map((o) => ({
      id: String(o.id || uid('occ')),
      activityId: String(o.activityId),
      classId: String(o.classId || ''),
      subjectId: o.subjectId ? String(o.subjectId) : null,
      teacherId: o.teacherId ? String(o.teacherId) : null,
      roomId: o.roomId ? String(o.roomId) : null,
      dayId: String(o.dayId),
      startPeriodId: String(o.startPeriodId),
      duration: Math.max(1, Math.floor(num(o.duration, 1))),
      startTime: str(o.startTime),
      endTime: str(o.endTime),
      overrides: o.overrides && typeof o.overrides === 'object' ? o.overrides : {},
      createdAt: o.createdAt,
    })),
    startTime: str(input.startTime || '07:00'),
    endTime: str(input.endTime || '17:00'),
    autoCalculate: input.autoCalculate !== false,
    status: input.status === 'published' ? 'published' : 'draft',
    version: num(input.version, 1),
    publishedAt: input.publishedAt || null,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  };
}

export function orderedPeriods(workspace) {
  return [...arr(workspace.periods)].filter((p) => p.enabled !== false).sort((a, b) => a.order - b.order);
}

export function spanPeriods(workspace, startPeriodId, duration = 1) {
  const periods = orderedPeriods(workspace);
  const start = periods.findIndex((p) => p.id === startPeriodId);
  if (start < 0) return { periods: [], error: { code: 'INVALID_START_PERIOD', severity: 'blocking', message: 'Starting period does not exist or is disabled.' } };
  const len = Math.max(1, Math.floor(num(duration, 1)));
  if (start + len > periods.length) return { periods: [], error: { code: 'EXCEEDS_DAY_BOUNDARY', severity: 'blocking', message: `Activity of ${len} period${len === 1 ? '' : 's'} does not fit from the selected starting period.` } };
  const selected = periods.slice(start, start + len);
  const crossing = arr(workspace.breaks).find((b) => b.afterPeriodId && selected.slice(0, -1).some((p) => p.id === b.afterPeriodId));
  if (crossing) return { periods: selected, error: { code: 'BREAK_BOUNDARY', severity: 'blocking', message: `Cannot span across ${crossing.title}; breaks cannot be occupied.` } };
  return { periods: selected, error: null };
}

export function occurrenceSlots(occurrence, workspace) {
  const span = spanPeriods(workspace, occurrence.startPeriodId, occurrence.duration);
  return span.periods.map((p) => slotKey(occurrence.dayId, p.id));
}

export function targetTiming(workspace, periods) {
  if (!periods.length) return { startTime: '', endTime: '', durationMinutes: 0 };
  return {
    startTime: periods[0].startTime || '',
    endTime: periods[periods.length - 1].endTime || '',
    durationMinutes: periods.reduce((sum, p) => sum + num(p.durationMinutes, 0), 0),
  };
}

export function occurrenceTiming(occurrence, workspace) {
  const calculated = calculateTimes(workspace).timetable;
  const span = spanPeriods(calculated, occurrence.startPeriodId, occurrence.duration);
  const target = targetTiming(calculated, span.periods);
  if (occurrence.startTime && occurrence.endTime) {
    return {
      startTime: String(occurrence.startTime),
      endTime: String(occurrence.endTime),
      targetStart: target.startTime,
      targetEnd: target.endTime,
      durationMinutes: occurrence.durationMinutes || toMinutes(String(occurrence.endTime)) - toMinutes(String(occurrence.startTime)),
    };
  }
  return { ...target, targetStart: target.startTime, targetEnd: target.endTime };
}

function conflict(code, severity, message, target = {}, details = {}) {
  return { code, severity, message, target, ...details };
}

//refactor the normalise and index data once and reuse index
const normaliseCache = new WeakMap();
//this will be used on space that read data not helpers
function getNormalisedWorkspace(workspace) {
  if (!workspace || typeof workspace !== 'object') return normalizeWorkspace(workspace);
  if (normaliseCache.has(workspace)) return normaliseCache.get(workspace);

  const norm = normalizeWorkspace(workspace);
  normaliseCache.set(workspace, norm);

  return norm;
}

//change the occurence slot

const occurrenceSlotCache = new WeakMap();

function getOccurrenceSlotIndex(ws) {
  if (!ws || typeof ws !== 'object') {
    return buildOccurrenceSlotIndex(ws);
  }
  if (occurrenceSlotCache.has(ws)) {
    return occurrenceSlotCache.get(ws);
  }
  const built = buildOccurrenceSlotIndex(ws);
  occurrenceSlotCache.set(ws, built);
  return built;
}

function buildOccurrenceSlotIndex(ws) {
  const occurrencesBySlot = new Map();
  const slotsByOccurrenceId = new Map();

  for (const occ of ws.occurrences || []) {
    const slots = occurrenceSlots(occ, ws);
    slotsByOccurrenceId.set(occ.id, slots);
    for (const key of slots) {
      if (!occurrencesBySlot.has(key)) {
        occurrencesBySlot.set(key, []);
      }
      occurrencesBySlot.get(key).push(occ);
    }
  }

  return { occurrencesBySlot, slotsByOccurrenceId };
}

function getCachedOccurrenceSlots(occ, ws) {
  if (!occ || typeof occ !== 'object') return occurrenceSlots(occ, ws);
  const { slotsByOccurrenceId } = getOccurrenceSlotIndex(ws);
  if (occ.id && slotsByOccurrenceId.has(occ.id)) return slotsByOccurrenceId.get(occ.id);

  return occurrenceSlots(occ, ws);
}

const workspaceIndexCache = new WeakMap();
function getWorkspaceIndex(ws) {
  if (!ws || typeof ws !== 'object') return buildWorkspaceIndex(ws);
  if (workspaceIndexCache.has(ws)) return workspaceIndexCache.get(ws);

  const build = buildWorkspaceIndex(ws);
  workspaceIndexCache.set(ws, build);

  return build;


}

function buildWorkspaceIndex(ws) {
  const classesById = new Map();
  for (const x of ws?.classes || []) classesById.set(x.id, x);

  const teachersById = new Map();
  for (const t of ws?.teachers || []) teachersById.set(t._id, t);

  const activitiesById = new Map();
  for (const a of ws?.activities || []) activitiesById.set(a.id, a);

  const subjectsById = new Map();
  for (const s of ws?.subjects || []) subjectsById.set(s._id, s);

  const roomsById = new Map();
  for (const r of ws?.rooms || []) roomsById.set(r.id, r);

  const periodsById = new Map();
  for (const p of ws?.periods || []) periodsById.set(p.id, p);

  const occurrencesByTeacherId = new Map();
  const occurrencesByActivityId = new Map();

  for (const o of ws?.occurrences || []) {
    if (o.teacherId) {
      if (!occurrencesByTeacherId.has(o.teacherId)) occurrencesByTeacherId.set(o.teacherId, []);
      occurrencesByTeacherId.get(o.teacherId).push(o);
    }
    if (o.activityId) {
      if (!occurrencesByActivityId.has(o.activityId)) occurrencesByActivityId.set(o.activityId, []);
      occurrencesByActivityId.get(o.activityId).push(o);
    }
  }

  return {
    classesById,
    activitiesById,
    periodsById,
    subjectsById,
    teachersById,
    roomsById,
    occurrencesByTeacherId,
    occurrencesByActivityId,
  };
}


export function validateCandidate({ candidate, workspace, excludeId = null, timingMode = 'move' }) {
  const conflicts = [];
  const add = (code, severity, message, target = {}, details = {}) => conflicts.push(conflict(code, severity, message, target, details));
  const ws = getNormalisedWorkspace(workspace);
  const idx = getWorkspaceIndex(ws);
  const c = normalizeCandidate(candidate, ws);
  const candidateSlots = occurrenceSlots(c, ws);
  const span = spanPeriods(ws, c.startPeriodId, c.duration);

  if (span.error) add(span.error.code, 'blocking', span.error.message, { type: 'occurrence', id: c.id });
  if (c.startTime && c.endTime && span.periods.length && c.timingLocked !== false) {
    const target = targetTiming(ws, span.periods);
    if (c.startTime !== target.startTime || c.endTime !== target.endTime) {
      const isMove = timingMode === 'move';
      add(
        isMove ? 'IMPOSSIBLE_TIMING' : 'INVALID_OCCURRENCE_TIME',
        'blocking',
        isMove
          ? `Impossible timing: this activity is scheduled for ${c.startTime}–${c.endTime}. The selected position uses ${target.startTime}–${target.endTime}. Moving it here would change its actual bell time. To change its time, edit the activity's scheduled time first, then move it to the appropriate position. The original schedule has not been changed.`
          : `Scheduled time ${c.startTime}–${c.endTime} does not match period ${span.periods[0].name} (${target.startTime}–${target.endTime}). Edit the time explicitly and confirm the impact before applying.`,
        { type: 'occurrence', id: c.id },
        { originalStart: c.startTime, originalEnd: c.endTime, targetStart: target.startTime, targetEnd: target.endTime, targetPeriodId: c.startPeriodId },
      );
    }
  }
  const day = ws.days.find((d) => d.id === c.dayId);
  if (!day || day.enabled === false) add('INVALID_DAY', 'blocking', 'Selected day is not an active school day.', { type: 'occurrence', id: c.id });
  if (!c.classId || !ws.classes.some((x) => x.id === c.classId && x.status !== 'inactive')) add('INVALID_CLASS', 'blocking', 'Select an active class for this occurrence.', { type: 'occurrence', id: c.id });

  const synthetic = c.activityId.startsWith('__');
  const activity = idx.activitiesById.get(c.activityId);
  if (!synthetic && !activity) add('INVALID_ACTIVITY', 'blocking', 'Referenced activity does not exist.', { type: 'occurrence', id: c.id });
  else if (activity && !activity.enabled) add('ACTIVITY_DISABLED', 'blocking', `Activity "${activity.name}" is disabled.`, { type: 'activity', id: activity.id });

  const subject = c.subjectId ? idx.subjectsById.get(c.subjectId) : null;
  if (c.subjectId && !subject) add('INVALID_SUBJECT', 'blocking', 'Referenced subject does not exist.', { type: 'occurrence', id: c.id });
  else if (subject && !subject.isActive && !c.overrides?.subjectArchiveOverride) add('SUBJECT_INACTIVE', 'blocking', `Subject "${subject.name}" is inactive; new assignments are prevented.`, { type: 'subject', id: subject._id });

  const classObj = idx.classesById.get(c.classId);
  if (subject && classObj?.curriculumId && subject.curriculumId && classObj.curriculumId !== subject.curriculumId) {
    add('SUBJECT_CURRICULUM_MISMATCH', 'blocking', `${subject.name} belongs to a different curriculum than ${classObj.name}.`, { type: 'subject', id: subject._id });
  }

  const teacher = c.teacherId ? idx.teachersById.get(c.teacherId) : null;
  if (c.teacherId && !teacher) add('INVALID_TEACHER', 'blocking', 'Referenced teacher does not exist.', { type: 'occurrence', id: c.id });
  else if (teacher && !teacher.isActive) add('TEACHER_INACTIVE', 'blocking', `${teacher.fullName} is inactive.`, { type: 'teacher', id: teacher._id });

  if (teacher && subject) {
    const qualified = ws.qualifications.some((q) => q.teacherId === teacher._id && q.subjectId === subject._id && q.status === 'active');
    if (!qualified && !c.overrides?.qualificationOverride) {
      add('TEACHER_NOT_QUALIFIED', 'blocking', `${teacher.fullName} is not qualified to teach ${subject.name}.`, { type: 'teacher', id: teacher._id });
    } else if (!qualified && c.overrides?.qualificationOverride) {
      add('QUALIFICATION_OVERRIDE', 'warning', `Authorized qualification override recorded for ${teacher.fullName} / ${subject.name}.`, { type: 'teacher', id: teacher._id });
    }
  }

  const room = c.roomId ? idx.roomsById.get(c.roomId) : null;
  if (c.roomId && !room) add('INVALID_ROOM', 'blocking', 'Referenced room does not exist.', { type: 'occurrence', id: c.id });
  else if (room && !room.isActive) add('ROOM_INACTIVE', 'blocking', `${room.name} is inactive.`, { type: 'room', id: room.id });

  if (teacher && candidateSlots.length) {
    if (teacher.availability.unavailableDays.includes(c.dayId)) {
      add('TEACHER_UNAVAILABLE_DAY', 'blocking', `${teacher.fullName} is unavailable on ${day?.label || c.dayId}.`, { type: 'teacher', id: teacher._id });
    }
    for (const key of candidateSlots) {
      const [dId, pId] = key.split(':');
      if (teacher.availability.unavailableSlots.some((s) => s.dayId === dId && s.periodId === pId)) {
        add('TEACHER_UNAVAILABLE_PERIOD', 'blocking', `${teacher.fullName} is unavailable during ${ws.periods.find((p) => p.id === pId)?.name || pId}.`, { type: 'teacher', id: teacher._id });
      }
    }
  }

  const { occurrencesBySlot } = getOccurrenceSlotIndex(ws);
  const slotSet = new Set(candidateSlots);
  const seenIds = new Set();
  const existing = [];

  for (const key of candidateSlots) {
    for (const occ of occurrencesBySlot.get(key) || []) {
      if (occ.id === excludeId || seenIds.has(occ.id)) continue;
      seenIds.add(occ.id);
      existing.push(occ);
    }
  }

  for (const other of existing) {
    const otherSlots = getCachedOccurrenceSlots(other, ws);
    if (!otherSlots.some((s) => slotSet.has(s))) continue;
    const otherClass = idx.classesById.get(other.classId)?.name || other.classId;
    const otherActivity = idx.activitiesById.get(other.activityId)?.name || 'Activity';
    const periodName = idx.periodsById.get(other.startPeriodId)?.name || '';
    const when = `${day?.label || c.dayId} / ${periodName}`;
    if (c.classId && other.classId === c.classId) {
      add('CLASS_DOUBLE_BOOKING', 'blocking', `${otherClass} already has ${otherActivity} at ${when}.`, { type: 'class', id: c.classId }, { otherOccurrenceId: other.id });
    }
    if (c.teacherId && other.teacherId === c.teacherId) {
      add('TEACHER_DOUBLE_BOOKING', 'blocking', `${teacher?.fullName || 'Teacher'} is already teaching ${otherActivity} for ${otherClass} at ${when}.`, { type: 'teacher', id: c.teacherId }, { otherOccurrenceId: other.id, otherClassId: other.classId });
    }
    if (c.roomId && other.roomId === c.roomId) {
      add('ROOM_DOUBLE_BOOKING', 'blocking', `${room?.name || 'Room'} is already occupied by ${otherActivity} (${otherClass}) at ${when}.`, { type: 'room', id: c.roomId }, { otherOccurrenceId: other.id });
    }
  }

  if (activity && activity.quantity > 0) {
    const required = activity.quantity * activity.length;
    const scheduled = idx.occurrencesByActivityId.get(activity.id)?.filter((o) => o.id !== excludeId).reduce((sum, o) => sum + num(o.duration, 1), 0) || 0;
    if (scheduled + c.duration > required) {
      add('QUANTITY_EXCEEDED', 'blocking', `${activity.name}: ${scheduled} of ${required} required periods already scheduled; cannot add ${c.duration} more.`, { type: 'activity', id: activity.id });
    }
  }

  if (teacher && c.teacherId && !c.overrides?.workloadOverride) {
    const teacherOccurrences = idx.occurrencesByTeacherId.get(teacher._id)?.filter((o) => o.id !== excludeId) || [];
    const dailyBefore = teacherOccurrences.filter((o) => o.dayId === c.dayId).reduce((sum, o) => sum + num(o.duration, 1), 0);
    const weeklyBefore = teacherOccurrences.reduce((sum, o) => sum + num(o.duration, 1), 0);
    if (teacher.availability.maxPerDay && dailyBefore + c.duration > teacher.availability.maxPerDay) {
      add('TEACHER_MAX_DAILY', 'warning', `${teacher.fullName} would exceed the daily limit of ${teacher.availability.maxPerDay} periods on ${day?.label || c.dayId}.`, { type: 'teacher', id: teacher._id });
    }
    if (teacher.availability.maxPerWeek && weeklyBefore + c.duration > teacher.availability.maxPerWeek) {
      add('TEACHER_MAX_WEEKLY', 'warning', `${teacher.fullName} would exceed the weekly limit of ${teacher.availability.maxPerWeek} periods.`, { type: 'teacher', id: teacher._id });
    }
    const preferred = teacher.availability.preferredSlots;
    if (preferred.length && !preferred.some((s) => candidateSlots.includes(slotKey(s.dayId, s.periodId)))) {
      add('TEACHER_PREFERRED_PERIOD', 'warning', `${day?.label || c.dayId} / ${ws.periods.find((p) => p.id === c.startPeriodId)?.name || ''} is outside ${teacher.fullName}'s preferred periods.`, { type: 'teacher', id: teacher._id });
    }
    const consecutive = consecutiveLoad(teacherOccurrences, ws, c.dayId, candidateSlots);
    if (consecutive > 4) add('TEACHER_CONSECUTIVE_LOAD', 'warning', `${teacher.fullName} would teach ${consecutive} consecutive periods.`, { type: 'teacher', id: teacher._id });
  }

  if (c.subjectId) {
    const req = ws.requirements.find((r) => r.classId === c.classId && r.subjectId === c.subjectId);
    if (req && req.requiredPeriodsPerWeek > 0) {
      const scheduled = ws.occurrences.filter((o) => o.classId === c.classId && o.subjectId === c.subjectId && o.id !== excludeId).reduce((sum, o) => sum + num(o.duration, 1), 0);
      if (scheduled + c.duration > req.requiredPeriodsPerWeek) {
        add('REQUIRED_QUANTITY_EXCEEDED', 'warning', `${classObj?.name || c.classId}: ${subject?.name || c.subjectId} exceeds its required ${req.requiredPeriodsPerWeek} weekly periods.`, { type: 'requirement', id: req._id });
      }
    }
  }

  const blocking = conflicts.filter((x) => x.severity === 'blocking');
  const warning = conflicts.filter((x) => x.severity === 'warning');
  return {
    allowed: blocking.length === 0,
    severity: blocking.length ? 'blocked' : warning.length ? 'warning' : 'ok',
    conflicts,
    slots: candidateSlots,
  };
}

function consecutiveLoad(occurrences, workspace, dayId, candidateSlots) {
  const periodOrder = orderedPeriods(workspace).map((p) => p.id);
  const occupied = new Set(candidateSlots.map((s) => s.split(':')[1]));
  for (const o of occurrences.filter((x) => x.dayId === dayId)) {
    for (const s of getCachedOccurrenceSlots(o, workspace)) occupied.add(s.split(':')[1]);
  }
  let run = 0;
  let max = 0;
  for (const p of periodOrder) {
    if (occupied.has(p)) { run += 1; max = Math.max(max, run); }
    else run = 0;
  }
  return max;
}

export function normalizeCandidate(candidate, workspace) {
  const activity = arr(workspace.activities).find((a) => a.id === candidate.activityId);
  return {
    id: candidate.id || uid('occ'),
    activityId: String(candidate.activityId || ''),
    classId: String(candidate.classId || activity?.classId || ''),
    subjectId: candidate.subjectId !== undefined ? (candidate.subjectId ? String(candidate.subjectId) : null) : (activity?.subjectId || null),
    teacherId: candidate.teacherId !== undefined ? (candidate.teacherId ? String(candidate.teacherId) : null) : (activity?.teacherId || null),
    roomId: candidate.roomId !== undefined ? (candidate.roomId ? String(candidate.roomId) : null) : (activity?.roomId || null),
    dayId: String(candidate.dayId || ''),
    startPeriodId: String(candidate.startPeriodId || ''),
    duration: Math.max(1, Math.floor(num(candidate.duration ?? activity?.length, 1))),
    startTime: str(candidate.startTime),
    endTime: str(candidate.endTime),
    timingLocked: candidate.timingLocked !== false,
    overrides: candidate.overrides && typeof candidate.overrides === 'object' ? candidate.overrides : {},
    createdAt: candidate.createdAt,
  };
}

export function evaluateSlots({ activityId, occurrenceId = null, teacherId, roomId, workspace }) {
  const ws = getNormalisedWorkspace(workspace);
  const idx = getWorkspaceIndex(ws);
  const activity = idx.activitiesById.get(activityId);
  const existing = occurrenceId ? ws.occurrences.find(o => o.id === occurrenceId) : null;
  if (!activity && !existing) return {};
  const base = existing || activity;
  const result = {};
  for (const day of ws.days.filter((d) => d.enabled !== false)) {
    for (const period of orderedPeriods(ws)) {
      const candidate = normalizeCandidate({
        ...base,
        id: occurrenceId || uid('probe'),
        activityId: base.activityId || activityId,
        dayId: day.id,
        startPeriodId: period.id,
        teacherId: teacherId !== undefined ? teacherId : base.teacherId,
        roomId: roomId !== undefined ? roomId : base.roomId,
        startTime: existing ? base.startTime : '',
        endTime: existing ? base.endTime : '',
        timingLocked: !!existing,
      }, ws);
      const validation = validateCandidate({ candidate, workspace: { ...ws, occurrences: ws.occurrences.filter((o) => o.id !== occurrenceId) }, excludeId: occurrenceId });
      for (const s of validation.slots) result[s] = { severity: validation.severity, conflicts: validation.conflicts };
    }
  }
  return result;
}

export function rankTeachers({ subjectId, classId, dayId, startPeriodId, duration = 1, workspace }) {
  const ws = getNormalisedWorkspace(workspace);
  const idx = getWorkspaceIndex(ws);
  const day = ws.days.find((d) => d.id === dayId);
  const period = idx.periodsById.get(startPeriodId);
  const activeTeachers = ws.teachers.filter((t) => t.isActive);
  const qualified = [];
  const unqualified = [];
  for (const teacher of activeTeachers) {
    const qual = subjectId ? ws.qualifications.find((q) => q.teacherId === teacher._id && q.subjectId === subjectId && q.status === 'active') : { status: 'active' };
    if (!qual) {
      unqualified.push({ teacherId: teacher._id, fullName: teacher.fullName, status: 'unqualified', reason: 'Not qualified for this subject', score: 0 });
      continue;
    }
    const validation = validateCandidate({
      candidate: { activityId: '__match__', classId, subjectId, teacherId: teacher._id, dayId, startPeriodId, duration },
      workspace: { ...ws, occurrences: ws.occurrences },
    });
    const assigned = validation.conflicts.find((c) => c.code === 'TEACHER_DOUBLE_BOOKING');
    const unavailable = validation.conflicts.find((c) => c.code === 'TEACHER_UNAVAILABLE_DAY' || c.code === 'TEACHER_UNAVAILABLE_PERIOD');
    const warnings = validation.conflicts.filter((c) => c.severity === 'warning');
    const teacherOccs = idx.occurrencesByTeacherId.get(teacher._id) || [];
    const daily = teacherOccs.filter((o) => o.dayId === dayId).reduce((s, o) => s + num(o.duration, 1), 0);
    const weekly = teacherOccs.reduce((s, o) => s + num(o.duration, 1), 0);
    const preferred = teacher.availability.preferredSlots.some((s) => s.dayId === dayId && s.periodId === startPeriodId);
    let score = 100 - warnings.length * 8 - daily * 2 - weekly * 0.4 - Math.max(0, consecutiveLoad(ws.occurrences, ws, dayId, occurrenceSlots({ dayId, startPeriodId, duration }, ws)) - 3) * 3;
    if (preferred) score += 12;
    if (!validation.allowed) score -= 50;
    const status = validation.allowed ? (warnings.length ? 'warning' : 'available') : 'blocked';
    const blocking = validation.conflicts.find((c) => c.severity === 'blocking');
    const reason = blocking?.message || warnings[0]?.message || `Qualified and free on ${day?.label || dayId}${period ? ` / ${period.name}` : ''}.`;
    qualified.push({ teacherId: teacher._id, fullName: teacher.fullName, status, reason, score: Math.round(score), qualificationLevel: qual.qualificationLevel || '', dailyLoad: daily, weeklyLoad: weekly, preferred, conflicts: validation.conflicts });
  }
  qualified.sort((a, b) => b.score - a.score);
  return {
    dayId,
    startPeriodId,
    subjectId,
    classId,
    qualified,
    unqualified,
    recommendedTeacherId: qualified.find((t) => t.status === 'available')?.teacherId || null,
  };
}

export function rankRooms({ dayId, startPeriodId, duration = 1, classId, subjectId, teacherId, workspace }) {
  const ws = getNormalisedWorkspace(workspace);
  return ws.rooms.filter((r) => r.isActive).map((room) => {
    const validation = validateCandidate({ candidate: { activityId: '__match__', classId, subjectId, teacherId: null, roomId: room.id, dayId, startPeriodId, duration }, workspace: ws });
    const occupied = validation.conflicts.find((c) => c.code === 'ROOM_DOUBLE_BOOKING');
    return { roomId: room.id, name: room.name, status: occupied ? 'blocked' : 'available', reason: occupied?.message || `${room.name} is free.`, conflicts: validation.conflicts };
  });
}

export function validateWorkspace(workspace) {
  const ws = getNormalisedWorkspace(workspace);
  const conflicts = [];
  const seen = new Set();
  const add = (c) => {
    const key = `${c.code}|${c.target?.type || ''}|${c.target?.id || ''}|${c.message}`;
    if (!seen.has(key)) { seen.add(key); conflicts.push(c); }
  };

  const { timetable } = calculateTimes(ws);
  const base = { ...ws, periods: timetable.periods, breaks: timetable.breaks };
  const dayIds = new Set(base.days.filter((d) => d.enabled !== false).map((d) => d.id));
  const periodIds = new Set(orderedPeriods(base).map((p) => p.id));
  if (!dayIds.size) add(conflict('NO_DAYS', 'blocking', 'Select at least one active school day.', { type: 'timetable' }));
  if (!periodIds.size) add(conflict('NO_PERIODS', 'blocking', 'Configure at least one period.', { type: 'timetable' }));
  if (toMinutes(base.startTime) === null || toMinutes(base.endTime) === null || toMinutes(base.endTime) <= toMinutes(base.startTime)) {
    add(conflict('OUTSIDE_BOUNDARY', 'blocking', 'Timetable start and end times must be valid HH:MM with end after start.', { type: 'timetable' }));
  }
  const ids = new Set();
  for (const o of base.occurrences) {
    if (ids.has(o.id)) add(conflict('DUPLICATE_ID', 'blocking', `Duplicate occurrence ID ${o.id}.`, { type: 'occurrence', id: o.id }));
    ids.add(o.id);
    const result = validateCandidate({ candidate: o, workspace: base, excludeId: o.id, timingMode: 'validate' });
    result.conflicts.forEach(add);
  }
  const blocking = conflicts.filter((c) => c.severity === 'blocking');
  return { valid: blocking.length === 0, conflicts, blocking, progress: calculateProgress(base) };
}

export function calculateProgress(workspace) {
  const ws = getNormalisedWorkspace(workspace);
  const idx = getWorkspaceIndex(ws);
  const activities = ws.activities.map((a) => {
    const actOccs = idx.occurrencesByActivityId.get(a.id) || [];
    const scheduled = actOccs.reduce((sum, o) => sum + num(o.duration, 1), 0);
    const required = num(a.quantity, 0) * Math.max(1, Math.floor(num(a.length, 1)));
    const remaining = Math.max(0, required - scheduled);
    return {
      id: a.id,
      name: a.name,
      color: a.color,
      length: a.length,
      requiredOccurrences: num(a.quantity, 0),
      required,
      scheduled,
      remaining,
      occurrences: actOccs.length,
      percent: required > 0 ? Math.min(100, Math.round((scheduled / required) * 100)) : (scheduled > 0 ? 100 : 0),
    };
  });
  const totalRequired = activities.reduce((s, a) => s + a.required, 0);
  const totalScheduled = activities.reduce((s, a) => s + a.scheduled, 0);
  const requirements = ws.requirements.map((r) => {
    const scheduled = ws.occurrences.filter((o) => o.classId === r.classId && o.subjectId === r.subjectId).reduce((s, o) => s + num(o.duration, 1), 0);
    const required = num(r.requiredPeriodsPerWeek, 0);
    return { ...r, scheduled, remaining: Math.max(0, required - scheduled), percent: required > 0 ? Math.min(100, Math.round((scheduled / required) * 100)) : 0 };
  });
  const teacherWorkload = ws.teachers.map((t) => {
    const items = ws.occurrences.filter((o) => o.teacherId === t._id);
    return {
      teacherId: t._id,
      fullName: t.fullName,
      daily: ws.days.filter((d) => d.enabled !== false).map((d) => ({ dayId: d.id, label: d.label, periods: items.filter((o) => o.dayId === d.id).reduce((s, o) => s + num(o.duration, 1), 0) })),
      weekly: items.reduce((s, o) => s + num(o.duration, 1), 0),
      maxPerDay: t.availability.maxPerDay,
      maxPerWeek: t.availability.maxPerWeek,
    };
  });
  return {
    activities,
    totalRequired,
    totalScheduled,
    totalRemaining: Math.max(0, totalRequired - totalScheduled),
    percent: totalRequired > 0 ? Math.min(100, Math.round((totalScheduled / totalRequired) * 100)) : 0,
    requirements,
    teacherWorkload,
  };
}

export function availabilityMatrix(teacherId, workspace) {
  const ws = getNormalisedWorkspace(workspace);
  const teacher = ws.teachers.find((t) => t._id === teacherId);
  if (!teacher) return [];
  const assigned = ws.occurrences.filter((o) => o.teacherId === teacherId);
  return ws.days.filter((d) => d.enabled !== false).map((d) => ({
    dayId: d.id,
    label: d.label,
    slots: orderedPeriods(ws).map((p) => {
      const occ = assigned.find((o) => o.dayId === d.id && getCachedOccurrenceSlots(o, ws).includes(slotKey(d.id, p.id)));
      let status = 'available';
      if (teacher.availability.unavailableDays.includes(d.id) || teacher.availability.unavailableSlots.some((s) => s.dayId === d.id && s.periodId === p.id)) status = 'unavailable';
      else if (teacher.availability.preferredSlots.some((s) => s.dayId === d.id && s.periodId === p.id)) status = 'preferred';
      if (occ) status = 'assigned';
      return { periodId: p.id, periodName: p.name, status, occurrenceId: occ?.id || null, activityName: occ ? ws.activities.find((a) => a.id === occ.activityId)?.name || '' : '' };
    }),
  }));
}

export function resourceView(workspace, perspective = {}) {
  const ws = getNormalisedWorkspace(workspace);
  const { type, id } = perspective;
  if (!type || !id) return ws.occurrences;
  return ws.occurrences.filter((o) => {
    if (type === 'class') return o.classId === id;
    if (type === 'teacher') return o.teacherId === id;
    if (type === 'room') return o.roomId === id;
    if (type === 'activity') return o.activityId === id;
    if (type === 'subject') return o.subjectId === id;
    return false;
  });
}

export function prepareWorkspace(input) {
  const ws = getNormalisedWorkspace(input);
  return { workspace: ws, ...validateWorkspace(ws) };
}
