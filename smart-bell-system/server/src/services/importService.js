import { store } from './store.js';
import { calculateTimes } from './timetableEngine.js';
import { normalizeWorkspace, validateWorkspace } from './schedulingEngine.js';
import { baseTimetable, buildWorkspace, record } from './versioningService.js';

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function clean(value) { return String(value ?? '').trim(); }
function idFor(prefix, label) {
  const slug = clean(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  return `${prefix}-${slug}`;
}

async function ensureResources(tenantId, payload) {
  const [subjects, teachers] = await Promise.all([store.listSubjects(tenantId), store.listTeachers(tenantId)]);
  const subjectByKey = new Map(subjects.map((s) => [clean(s.name).toLowerCase(), s._id]));
  const teacherByKey = new Map(teachers.map((t) => [clean(t.fullName).toLowerCase(), t._id]));
  const qualifications = new Map((await store.listQualifications(tenantId)).map((q) => [`${q.teacherId}:${q.subjectId}`, q]));
  const subjectMap = new Map();
  const teacherMap = new Map();

  for (const s of payload.subjects || []) {
    const name = clean(s.name);
    if (!name) continue;
    const key = name.toLowerCase();
    let id = subjectByKey.get(key);
    if (!id) {
      const saved = await store.saveSubject(tenantId, { name, code: clean(s.code), curriculumId: s.curriculumId || null, color: clean(s.color) || '#059669', isActive: true });
      id = String(saved._id);
      subjectByKey.set(key, id);
    }
    subjectMap.set(clean(s.id), id);
  }
  for (const t of payload.teachers || []) {
    const fullName = clean(t.fullName);
    if (!fullName) continue;
    const key = fullName.toLowerCase();
    let id = teacherByKey.get(key);
    if (!id) {
      const saved = await store.saveTeacher(tenantId, { fullName, code: clean(t.code), email: clean(t.email), isActive: true });
      id = String(saved._id);
      teacherByKey.set(key, id);
    }
    teacherMap.set(clean(t.id), id);
  }
  const toAdd = new Map();
  for (const q of payload.qualifications || []) {
    const teacherId = teacherMap.get(clean(q.teacherId)) || clean(q.teacherId);
    const subjectId = subjectMap.get(clean(q.subjectId)) || clean(q.subjectId);
    if (teacherId && subjectId && !qualifications.has(`${teacherId}:${subjectId}`)) {
      if (!toAdd.has(teacherId)) toAdd.set(teacherId, []);
      toAdd.get(teacherId).push({ subjectId });
      qualifications.set(`${teacherId}:${subjectId}`, { teacherId, subjectId });
    }
  }
  for (const [teacherId, entries] of toAdd) {
    const existing = (await store.listQualifications(tenantId)).filter((q) => String(q.teacherId) === String(teacherId));
    await store.setTeacherQualifications(tenantId, teacherId, [...existing, ...entries]);
  }
  const resolveSubject = (value) => (value ? (subjectMap.get(clean(value)) || subjectByKey.get(clean(value).toLowerCase()) || clean(value)) : null);
  const resolveTeacher = (value) => (value ? (teacherMap.get(clean(value)) || teacherByKey.get(clean(value).toLowerCase()) || clean(value)) : null);
  return { resolveSubject, resolveTeacher };
}

export async function importExcelTimetable(tenantId, payload, actor, confirm = false) {
  if (!payload || (!Array.isArray(payload.occurrences) && !Array.isArray(payload.periods))) {
    return { status: 400, error: 'No timetable data found in the Excel workbook' };
  }
  const { resolveSubject, resolveTeacher } = await ensureResources(tenantId, payload);
  const days = Array.isArray(payload.days) && payload.days.length
    ? payload.days.map((d, i) => ({ id: clean(d.id) || `day-${d.dayOfWeek || i + 1}`, dayOfWeek: Number(d.dayOfWeek) || i + 1, label: clean(d.label) || DAY_NAMES[i], enabled: d.enabled !== false }))
    : [1, 2, 3, 4, 5].map((d) => ({ id: `day-${d}`, dayOfWeek: d, label: DAY_NAMES[d - 1], enabled: true }));
  const dayIds = new Set(days.map((d) => d.id));
  const periods = (payload.periods || []).map((p, i) => ({
    id: clean(p.id) || `p${i + 1}`,
    name: clean(p.name) || `Period ${i + 1}`,
    startTime: clean(p.startTime),
    endTime: clean(p.endTime),
    durationMinutes: Number(p.durationMinutes) || 0,
    enabled: p.enabled !== false,
    order: Number.isInteger(Number(p.order)) ? Number(p.order) : i,
  }));
  const periodIds = new Set(periods.map((p) => p.id));
  const breaks = (payload.breaks || []).map((b, i) => ({
    id: clean(b.id) || `brk-${i + 1}`,
    title: clean(b.title) || 'Break',
    afterPeriodId: b.afterPeriodId ? clean(b.afterPeriodId) : null,
    startTime: clean(b.startTime),
    endTime: clean(b.endTime),
    durationMinutes: Number(b.durationMinutes) || 0,
    autoAdjust: false,
  }));
  const activities = [];
  const activityKey = new Map();
  const occurrences = [];
  for (const o of payload.occurrences || []) {
    if (!dayIds.has(clean(o.dayId)) || !periodIds.has(clean(o.startPeriodId))) continue;
    const classId = clean(o.classId) || 'cls-imported';
    const subjectId = resolveSubject(o.subjectId);
    const teacherId = resolveTeacher(o.teacherId);
    const roomId = clean(o.roomId) || null;
    const key = `${classId}|${subjectId || ''}|${teacherId || ''}|${roomId || ''}|${o.duration || 1}`;
    let activityId = activityKey.get(key);
    if (!activityId) {
      activityId = idFor('act', `${classId}-${subjectId || 'activity'}-${activities.length + 1}`);
      activityKey.set(key, activityId);
      activities.push({ id: activityId, name: clean(o.subjectName) || 'Imported Activity', classId, subjectId, teacherId, roomId, length: Number(o.duration) || 1, quantity: 0, color: '#2563EB', enabled: true });
    }
    occurrences.push({
      id: clean(o.id) || `occ-imp-${occurrences.length + 1}`,
      activityId,
      classId,
      subjectId,
      teacherId,
      roomId,
      dayId: clean(o.dayId),
      startPeriodId: clean(o.startPeriodId),
      duration: Number(o.duration) || 1,
      startTime: clean(o.startTime),
      endTime: clean(o.endTime),
    });
  }
  const draft = calculateTimes(baseTimetable(tenantId, {
    name: clean(payload.name) || 'Imported Timetable',
    academicPeriod: clean(payload.academicPeriod),
    mode: clean(payload.mode) || 'regular',
    startTime: clean(payload.startTime) || periods[0]?.startTime || '07:00',
    endTime: clean(payload.endTime) || periods[periods.length - 1]?.endTime || '17:00',
    autoCalculate: false,
    days, periods, breaks,
    curricula: payload.curricula || [],
    classes: payload.classes && payload.classes.length ? payload.classes : [{ id: 'cls-imported', name: 'Imported Class', status: 'active' }],
    rooms: payload.rooms || [],
    activities,
    occurrences,
  })).timetable;
  const workspace = normalizeWorkspace({ ...draft, ...(await buildWorkspace(tenantId, draft)) });
  const validation = validateWorkspace({ ...workspace, activities, occurrences });
  const summary = { days: days.length, periods: periods.length, breaks: breaks.length, classes: (payload.classes || []).length, activities: activities.length, occurrences: occurrences.length };
  const warnings = validation.conflicts.filter((c) => c.severity === 'warning');
  const preview = { summary, conflicts: validation.conflicts, blocking: validation.blocking, warnings, progress: validation.progress, workspace: { ...workspace, activities, occurrences } };
  if (!confirm) return { status: 200, requiresConfirmation: true, preview };
  if (validation.blocking.length) return { status: 422, error: 'Imported timetable has blocking conflicts', preview };
  const saved = await store.saveTimetable({ ...draft, activities, occurrences, version: 1 });
  await record(tenantId, actor, 'timetable_excel_imported', 'timetable', saved._id, null, summary, { warnings: warnings.length });
  return { status: 201, timetable: saved, workspace: await buildWorkspace(tenantId, saved), conflicts: validation.conflicts, progress: validation.progress, summary };
}
