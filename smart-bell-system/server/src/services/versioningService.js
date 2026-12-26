import { store } from './store.js';
import { calculateTimes, createTimetable, uid, toMinutes, fromMinutes } from './timetableEngine.js';
import { normalizeWorkspace, validateWorkspace, validateCandidate, normalizeCandidate, occurrenceSlots, spanPeriods, targetTiming } from './schedulingEngine.js';
import { generateBellEvents } from './bellService.js';

const FIELDS = ['name', 'description', 'academicPeriod', 'mode', 'startTime', 'endTime', 'autoCalculate'];
const ARRAYS = ['curricula', 'days', 'periods', 'breaks', 'classes', 'rooms', 'activities', 'occurrences'];

function patchOf(body = {}) {
  const patch = {};
  for (const key of FIELDS) if (body[key] !== undefined) patch[key] = body[key];
  for (const key of ARRAYS) if (Array.isArray(body[key])) patch[key] = body[key];
  return patch;
}

function actorOf(req) {
  return String(req.user?.email || req.user?.id || req.user?.name || 'system');
}

export async function record(tenantId, actor, action, entityType, entityId, before = null, after = null, detail = {}) {
  await store.recordAudit({ tenantId, actor, actorId: actor, action, entityType, entityId: String(entityId || ''), before, after, detail });
}

export async function buildWorkspace(tenantId, tt) {
  const [subjects, teachers, qualifications, requirements] = await Promise.all([
    store.listSubjects(tenantId), store.listTeachers(tenantId), store.listQualifications(tenantId), store.listRequirements(tenantId),
  ]);
  return normalizeWorkspace({ ...tt, subjects, teachers, qualifications, requirements });
}

export async function validateFull(tenantId, tt) {
  return validateWorkspace(await buildWorkspace(tenantId, tt));
}

export function baseTimetable(tenantId, input = {}) {
  const base = createTimetable(tenantId, input);
  return {
    ...base,
    curricula: Array.isArray(input.curricula) ? input.curricula : [],
    classes: Array.isArray(input.classes) ? input.classes : [],
    rooms: Array.isArray(input.rooms) ? input.rooms : [],
    activities: Array.isArray(input.activities) ? input.activities : [],
    occurrences: Array.isArray(input.occurrences) ? input.occurrences : [],
    periods: Array.isArray(input.periods) ? input.periods : [1, 2, 3, 4, 5, 6, 7].map((n) => ({ id: `p${n}`, name: `Period ${n}`, startTime: '', endTime: '', durationMinutes: 40, enabled: true, order: n - 1 })),
    breaks: Array.isArray(input.breaks) ? input.breaks : [
      { id: 'brk-morning', title: 'Morning Break', afterPeriodId: 'p3', startTime: '', endTime: '', durationMinutes: 15, autoAdjust: true },
      { id: 'brk-lunch', title: 'Lunch Break', afterPeriodId: 'p5', startTime: '', endTime: '', durationMinutes: 45, autoAdjust: true },
    ],
  };
}

async function uniqueNameError(tenantId, name, excludeId = null) {
  const clean = String(name || '').trim();
  if (!clean) return 'Timetable name is required';
  const others = await store.listTimetables(tenantId);
  const clash = others.some((t) => String(t._id) !== String(excludeId) && String(t.name || '').trim().toLowerCase() === clean.toLowerCase());
  return clash ? `A timetable named "${clean}" already exists. Choose a unique name.` : null;
}

async function uniqueCopyName(tenantId, base) {
  const existing = new Set((await store.listTimetables(tenantId)).map((t) => String(t.name || '').trim().toLowerCase()));
  const stem = `${String(base || 'Timetable').trim()} (Copy)`;
  if (!existing.has(stem.toLowerCase())) return stem;
  for (let n = 2; n <= 200; n += 1) {
    const candidate = `${stem} ${n}`;
    if (!existing.has(candidate.toLowerCase())) return candidate;
  }
  return `${stem} ${Date.now()}`;
}

export async function createTimetableVersioned(tenantId, input, actor) {
  const nameError = await uniqueNameError(tenantId, input?.name);
  if (nameError) return { status: nameError === 'Timetable name is required' ? 400 : 409, error: nameError };
  const draft = calculateTimes(baseTimetable(tenantId, input)).timetable;
  const saved = await store.saveTimetable(draft);
  await record(tenantId, actor, 'timetable_created', 'timetable', saved._id, null, { name: saved.name, mode: saved.mode, version: saved.version });
  return { timetable: saved, workspace: await buildWorkspace(tenantId, saved) };
}

export async function loadTimetableVersioned(tenantId, id) {
  const timetable = await store.getTimetable(tenantId, id);
  if (!timetable) return null;
  const [versions, validation] = await Promise.all([
    store.listVersions(tenantId, String(timetable._id)),
    validateFull(tenantId, timetable),
  ]);
  return {
    timetable,
    workspace: await buildWorkspace(tenantId, timetable),
    validation,
    versions: versions.map((v) => ({ _id: v._id, timetableId: String(v.timetableId), version: v.version, name: v.name, checksum: v.checksum, publishedAt: v.publishedAt, publishedBy: v.publishedBy, restorationOf: v.restorationOf })),
  };
}

export async function updateDraftVersioned(tenantId, id, body, actor, expectedVersion) {
  const current = await store.getTimetable(tenantId, id);
  if (!current) return { status: 404, error: 'Timetable not found' };
  if (current.archived) return { status: 409, error: 'Archived timetables cannot be edited' };
  if (expectedVersion != null && Number(current.version) !== Number(expectedVersion)) {
    return { status: 409, error: 'Timetable was updated by another session; reload and retry', timetable: current };
  }
  const patch = patchOf(body);
  if (patch.name !== undefined) {
    const nameError = await uniqueNameError(tenantId, patch.name, id);
    if (nameError) return { status: nameError === 'Timetable name is required' ? 400 : 409, error: nameError };
  }
  const calculated = calculateTimes({ ...current, ...patch, _id: current._id, tenantId, version: Number(current.version || 1) + 1 }).timetable;
  const validation = await validateFull(tenantId, calculated);
  if (validation.blocking.length) return { status: 422, error: 'Resolve blocking conflicts before saving', conflicts: validation.conflicts };
  const saved = await store.saveTimetable(calculated);
  await record(tenantId, actor, 'timetable_edited', 'timetable', saved._id, { version: current.version, name: current.name }, { version: saved.version, name: saved.name }, { changed: Object.keys(patch) });
  return { status: 200, timetable: saved, workspace: await buildWorkspace(tenantId, saved), conflicts: validation.conflicts, progress: validation.progress };
}

export async function publishVersioned(tenantId, id, actor, expectedVersion = null, restorationOf = null) {
  const current = await store.getTimetable(tenantId, id);
  if (!current) return { status: 404, error: 'Timetable not found' };
  if (current.archived) return { status: 409, error: 'Archived timetables cannot be published' };
  if (expectedVersion != null && Number(current.version) !== Number(expectedVersion)) {
    return { status: 409, error: 'Timetable was updated by another session; reload and retry', timetable: current };
  }
  const workspace = await buildWorkspace(tenantId, current);
  const validation = validateWorkspace(workspace);
  if (validation.blocking.length) return { status: 422, error: 'Resolve blocking conflicts before publishing', conflicts: validation.conflicts };
  const versions = await store.listVersions(tenantId, String(current._id));
  const version = Math.max(0, ...versions.map((v) => Number(v.version) || 0)) + 1;
  const snapshot = { ...workspace, name: current.name, version, status: 'published', publishedAt: new Date().toISOString() };
  const bellEvents = generateBellEvents(snapshot);
  const conflicts = [...validation.conflicts, ...bellEvents.conflicts];
  if (conflicts.some((c) => c.severity === 'blocking')) return { status: 422, error: 'Resolve bell event conflicts before publishing', conflicts };
  const publishedAt = new Date().toISOString();
  const savedVersion = await store.saveVersion({
    tenantId,
    timetableId: String(current._id),
    version,
    name: current.name,
    description: current.description || '',
    academicPeriod: current.academicPeriod || '',
    mode: current.mode || 'regular',
    status: 'published',
    checksum: bellEvents.checksum,
    bellEvents: { timetableId: String(current._id), version, timezone: bellEvents.timezone, days: bellEvents.days, checksum: bellEvents.checksum },
    snapshot,
    publishedAt,
    publishedBy: actor,
    restorationOf,
  });
  const updated = await store.saveTimetable({ ...current, status: 'published', version: Number(current.version || 1) + 1, publishedVersion: version, publishedAt, publishedBy: actor, publishedChecksum: bellEvents.checksum });
  await record(tenantId, actor, 'timetable_published', 'timetable', updated._id, { publishedVersion: current.publishedVersion || null }, { publishedVersion: version, checksum: bellEvents.checksum }, { versionId: savedVersion._id });
  return { status: 200, version: savedVersion, timetable: updated, conflicts, checksum: bellEvents.checksum };
}

export async function restoreVersioned(tenantId, versionId, actor, publish = false) {
  const version = await store.getVersion(tenantId, versionId);
  if (!version) return { status: 404, error: 'Published version not found' };
  const current = await store.getTimetable(tenantId, version.timetableId);
  if (!current) return { status: 404, error: 'Timetable not found' };
  const snapshot = version.snapshot || {};
  const patch = patchOf(snapshot);
  const restored = await updateDraftVersioned(tenantId, current._id, { ...patch, name: version.name || current.name }, actor, null);
  if (restored.status !== 200) return restored;
  const withSource = await store.saveTimetable({ ...restored.timetable, sourceVersion: version.version });
  await record(tenantId, actor, 'previous_version_restored', 'timetable', withSource._id, { version: current.version }, { sourceVersion: version.version, version: withSource.version }, { restoredFromVersionId: version._id });
  if (!publish) return { status: 200, timetable: withSource, workspace: restored.workspace };
  return publishVersioned(tenantId, withSource._id, actor, null, version.version);
}

export async function previewTimeChange(tenantId, id, body, actor, confirm = false) {
  const current = await store.getTimetable(tenantId, id);
  if (!current) return { status: 404, error: 'Timetable not found' };
  const ws = await buildWorkspace(tenantId, current);
  const occurrence = ws.occurrences.find((o) => o.id === body?.occurrenceId);
  if (!occurrence) return { status: 404, error: 'Occurrence not found' };
  const start = String(body?.newStartTime || '');
  if (toMinutes(start) === null) return { status: 400, error: 'Valid HH:MM newStartTime is required' };
  const oldStart = occurrence.startTime || calculateTimes(ws).timetable.periods.find((p) => p.id === occurrence.startPeriodId)?.startTime || '';
  const oldEnd = occurrence.endTime || calculateTimes(ws).timetable.periods.slice().sort((a, b) => a.order - b.order)[occurrence.duration]?.endTime || '';
  const oldMinutes = toMinutes(oldEnd) - toMinutes(oldStart);
  const durationMinutes = toMinutes(body?.newEndTime) != null ? toMinutes(body.newEndTime) - toMinutes(start) : (Number(body?.durationMinutes) > 0 ? Number(body.durationMinutes) : oldMinutes);
  if (durationMinutes <= 0) return { status: 400, error: 'Duration must be positive' };
  const newEnd = fromMinutes(toMinutes(start) + durationMinutes);
  const periods = calculateTimes(ws).timetable.periods.slice().sort((a, b) => a.order - b.order).filter((p) => p.enabled !== false);
  const startPeriod = periods.find((p) => p.startTime === start);
  if (!startPeriod) {
    return { status: 422, error: 'No period starts at that time. Edit the shared period definition first if you need a new start time.', code: 'NO_MATCHING_PERIOD' };
  }
  const candidate = normalizeCandidate({ ...occurrence, startPeriodId: startPeriod.id, startTime: start, endTime: newEnd, timingLocked: false }, ws);
  const candidateCheck = validateCandidate({ candidate, workspace: ws, excludeId: occurrence.id, timingMode: 'validate' });
  const nextWorkspace = normalizeWorkspace({ ...ws, occurrences: ws.occurrences.map((o) => o.id === occurrence.id ? candidate : o) });
  const full = validateWorkspace(nextWorkspace);
  const changes = [{ occurrenceId: occurrence.id, before: { dayId: occurrence.dayId, startPeriodId: occurrence.startPeriodId, startTime: oldStart, endTime: oldEnd }, after: { dayId: candidate.dayId, startPeriodId: candidate.startPeriodId, startTime: candidate.startTime, endTime: candidate.endTime } }];
  const conflicts = [...candidateCheck.conflicts, ...full.conflicts];
  const blocking = conflicts.filter((c) => c.severity === 'blocking');
  if (!confirm) return { status: 200, preview: { changes, conflicts, blocking, warnings: conflicts.filter((c) => c.severity === 'warning'), progress: full.progress }, requiresConfirmation: true };
  if (blocking.length) return { status: 422, error: 'Resolve blocking conflicts before applying the time change', conflicts, preview: { changes, conflicts } };
  const patch = { occurrences: nextWorkspace.occurrences };
  const saved = await updateDraftVersioned(tenantId, current._id, patch, actor, body?.expectedVersion ?? current.version);
  if (saved.status !== 200) return saved;
  await record(tenantId, actor, 'activity_time_changed', 'occurrence', occurrence.id, changes[0].before, changes[0].after, { timetableId: current._id });
  return { status: 200, applied: true, changes, conflicts, workspace: saved.workspace, timetable: saved.timetable };
}

export async function previewPeriodChange(tenantId, id, body, actor, confirm = false) {
  const current = await store.getTimetable(tenantId, id);
  if (!current) return { status: 404, error: 'Timetable not found' };
  const patch = {};
  if (Array.isArray(body?.periods)) patch.periods = body.periods;
  if (Array.isArray(body?.breaks)) patch.breaks = body.breaks;
  if (body?.startTime !== undefined) patch.startTime = body.startTime;
  if (body?.endTime !== undefined) patch.endTime = body.endTime;
  if (!Object.keys(patch).length) return { status: 400, error: 'Provide periods, breaks, startTime or endTime to preview' };
  const { timetable: calculated, changes } = calculateTimes({ ...current, ...patch });
  const workspace = await buildWorkspace(tenantId, { ...calculated, subjects: [], teachers: [], qualifications: [], requirements: [] });
  const nextWorkspace = normalizeWorkspace({ ...workspace, ...patch, periods: calculated.periods, breaks: calculated.breaks, startTime: calculated.startTime, endTime: calculated.endTime });
  const affected = [];
  const sourceOccurrences = Array.isArray(body?.occurrences) ? body.occurrences : nextWorkspace.occurrences;
  const syncedOccurrences = sourceOccurrences.map((o) => {
    const span = spanPeriods(nextWorkspace, o.startPeriodId, o.duration);
    if (!span) return null;
    const timing = targetTiming(nextWorkspace, span.periods);
    const next = { ...o, startTime: timing.startTime, endTime: timing.endTime };
    if (o.startTime && (o.startTime !== timing.startTime || o.endTime !== timing.endTime)) {
      affected.push({ occurrenceId: o.id, activityId: o.activityId, classId: o.classId, before: { startTime: o.startTime, endTime: o.endTime }, after: timing });
    }
    return next;
  }).filter(Boolean);
  const validation = validateWorkspace({ ...nextWorkspace, occurrences: nextWorkspace.occurrences.map((o) => ({ ...o, startTime: '', endTime: '' })) });
  const action = body?.periodId ? 'period_changed' : body?.breakId ? 'break_changed' : 'schedule_times_changed';
  if (!confirm) return { status: 200, preview: { changes, affected, conflicts: validation.conflicts, blocking: validation.blocking, workspace: nextWorkspace }, requiresConfirmation: true };
  if (validation.blocking.length) return { status: 422, error: 'Resolve blocking conflicts before applying time changes', conflicts: validation.conflicts };
  const saved = await updateDraftVersioned(tenantId, current._id, { ...patch, periods: calculated.periods, breaks: calculated.breaks, occurrences: syncedOccurrences }, actor, body?.expectedVersion ?? current.version);
  if (saved.status !== 200) return saved;
  await record(tenantId, actor, action, 'timetable', current._id, { periods: current.periods, breaks: current.breaks, startTime: current.startTime }, { periods: calculated.periods, breaks: calculated.breaks, startTime: calculated.startTime }, { changes, affectedCount: affected.length });
  return { status: 200, applied: true, changes, affected, conflicts: validation.conflicts, workspace: saved.workspace, timetable: saved.timetable };
}

export async function manageTimetable(tenantId, id, action, body, actor) {
  const current = await store.getTimetable(tenantId, id);
  if (!current) return { status: 404, error: 'Timetable not found' };
  if (action === 'rename') {
    const name = String(body?.name || '').trim();
    if (!name) return { status: 400, error: 'Timetable name is required' };
    const nameError = await uniqueNameError(tenantId, name, id);
    if (nameError) return { status: 409, error: nameError };
    const updated = await store.saveTimetable({ ...current, name });
    await record(tenantId, actor, 'timetable_renamed', 'timetable', id, { name: current.name }, { name });
    return { status: 200, timetable: updated };
  }
  if (action === 'archive') {
    const updated = await store.saveTimetable({ ...current, archived: body?.archived !== false, archivedAt: body?.archived !== false ? new Date().toISOString() : null });
    await record(tenantId, actor, 'timetable_archived', 'timetable', id, { archived: !!current.archived }, { archived: !!updated.archived });
    return { status: 200, timetable: updated };
  }
  if (action === 'duplicate') {
    const name = body?.name ? String(body.name).trim() : await uniqueCopyName(tenantId, current.name);
    const nameError = await uniqueNameError(tenantId, name);
    if (nameError) return { status: nameError === 'Timetable name is required' ? 400 : 409, error: nameError };
    const copy = { ...current, _id: undefined, name, status: 'draft', version: 1, publishedAt: null, publishedVersion: null, publishedBy: null, publishedChecksum: '', archived: false, archivedAt: null, createdAt: new Date(), updatedAt: new Date() };
    const saved = await store.saveTimetable(copy);
    await record(tenantId, actor, 'timetable_duplicated', 'timetable', saved._id, { sourceId: current._id }, { name });
    return { status: 201, timetable: saved, workspace: await buildWorkspace(tenantId, saved) };
  }
  if (action === 'delete') {
    const bell = await store.getBellState(tenantId);
    const wasActiveBell = String(bell.active?.timetableId || '') === String(id);
    const versionsDeleted = await store.deleteVersionsForTimetable(tenantId, id);
    const deleted = await store.deleteTimetable(tenantId, id);
    if (wasActiveBell) {
      await store.saveBellState(tenantId, {
        active: { timetableId: null, versionId: null, version: null, name: '', checksum: '', activatedAt: null, activatedBy: null },
        device: { pendingChecksum: '', pendingVersion: null },
      });
    }
    await record(tenantId, actor, 'timetable_deleted', 'timetable', id, { name: current.name, status: current.status, versionsDeleted, wasActiveBell }, null);
    return { status: 200, ok: deleted, versionsDeleted, wasActiveBell };
  }
  return { status: 400, error: 'Unknown timetable action' };
}

export { occurrenceSlots, uid };
