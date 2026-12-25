import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../services/store.js';
import { posthog } from '../config/posthog.js';
import { appLogger } from '../config/logger.js';
import {
  validateCandidate,
  validateWorkspace,
  evaluateSlots,
  rankTeachers,
  rankRooms,
  calculateProgress,
  availabilityMatrix,
  resourceView,
  normalizeWorkspace,
  uid,
} from '../services/schedulingEngine.js';
import { calculateTimes } from '../services/timetableEngine.js';

export const schedulingRouter = Router();
schedulingRouter.use(requireAuth);

function workspaceFields(body, current) {
  const fields = {};
  for (const key of ['name', 'description', 'academicPeriod', 'mode', 'startTime', 'endTime', 'autoCalculate', 'status']) {
    if (body[key] !== undefined) fields[key] = body[key];
  }
  for (const key of ['curricula', 'days', 'periods', 'breaks', 'classes', 'rooms', 'activities', 'occurrences']) {
    if (Array.isArray(body[key])) fields[key] = body[key];
  }
  return fields;
}

function snapshotWorkspace(current, body) {
  if (!body?.workspace || typeof body.workspace !== 'object') return current;
  return normalizeWorkspace({ ...current, ...workspaceFields(body.workspace, current) });
}

schedulingRouter.get('/timetables/workspace', async (req, res) => {
  const workspace = await store.getWorkspace(req.user.tenantId);
  res.json({ workspace, ...validateWorkspace(workspace) });
});

schedulingRouter.put('/timetables/workspace', async (req, res) => {
  const current = await store.getWorkspace(req.user.tenantId);
  if (current.status === 'published') return res.status(409).json({ error: 'Create a draft copy to edit a published timetable' });
  const patch = workspaceFields(req.body || {}, current);
  const candidate = normalizeWorkspace({ ...current, ...patch, tenantId: req.user.tenantId, _id: current._id });
  const validation = validateWorkspace(candidate);
  if (validation.blocking.length) return res.status(422).json({ error: 'Resolve blocking conflicts before saving', conflicts: validation.conflicts });
  const result = await store.saveWorkspace(req.user.tenantId, { ...patch, status: 'draft' }, req.body?.expectedVersion);
  if (result.conflict) return res.status(409).json({ error: 'Timetable was updated by another session; reload and retry', workspace: result.current });
  res.json({ workspace: result.workspace, conflicts: validation.conflicts, progress: validation.progress });
});

schedulingRouter.post('/timetables/workspace/calculate', (req, res) => {
  const { timetable, changes } = calculateTimes(req.body?.workspace || req.body || {});
  res.json({ workspace: timetable, changes });
});

schedulingRouter.post('/timetables/workspace/validate', async (req, res) => {
  const saved = await store.getWorkspace(req.user.tenantId);
  const workspace = snapshotWorkspace(saved, req.body || {});
  if (req.body?.candidate) {
    const result = validateCandidate({ candidate: req.body.candidate, workspace, excludeId: req.body.excludeId || null });
    return res.json(result);
  }
  const merged = normalizeWorkspace({ ...workspace, ...workspaceFields(req.body || {}, workspace) });
  res.json(validateWorkspace(merged));
});

schedulingRouter.post('/timetables/workspace/evaluate', async (req, res) => {
  const saved = await store.getWorkspace(req.user.tenantId);
  const workspace = snapshotWorkspace(saved, req.body || {});
  const { activityId, occurrenceId, teacherId, roomId } = req.body || {};
  res.json({ slots: evaluateSlots({ activityId, occurrenceId, teacherId, roomId, workspace }) });
});

function matchResponse(workspace, params) {
  const { subjectId, classId, dayId, startPeriodId, duration = 1 } = params;
  return {
    teachers: rankTeachers({ subjectId, classId, dayId, startPeriodId, duration: Number(duration) || 1, workspace }),
    rooms: rankRooms({ subjectId, classId, dayId, startPeriodId, duration: Number(duration) || 1, workspace }),
  };
}

schedulingRouter.get('/timetables/workspace/matches', async (req, res) => {
  res.json(matchResponse(await store.getWorkspace(req.user.tenantId), req.query));
});

schedulingRouter.post('/timetables/workspace/matches', async (req, res) => {
  const saved = await store.getWorkspace(req.user.tenantId);
  res.json(matchResponse(snapshotWorkspace(saved, req.body || {}), req.body || {}));
});

schedulingRouter.get('/timetables/workspace/availability', async (req, res) => {
  const workspace = await store.getWorkspace(req.user.tenantId);
  res.json({ matrix: availabilityMatrix(String(req.query.teacherId || ''), workspace), workload: calculateProgress(workspace).teacherWorkload });
});

schedulingRouter.get('/timetables/workspace/progress', async (req, res) => {
  const workspace = await store.getWorkspace(req.user.tenantId);
  res.json(calculateProgress(workspace));
});

schedulingRouter.get('/timetables/workspace/view', async (req, res) => {
  const workspace = await store.getWorkspace(req.user.tenantId);
  res.json({ occurrences: resourceView(workspace, { type: req.query.type, id: req.query.id }) });
});

schedulingRouter.post('/timetables/workspace/publish', async (req, res) => {
  const workspace = await store.getWorkspace(req.user.tenantId);
  const validation = validateWorkspace(workspace);
  if (validation.blocking.length) {
    appLogger.warn('workspace publish blocked by conflicts', { blocking_conflicts: validation.blocking.length });
    return res.status(422).json({ error: 'Resolve blocking conflicts before publishing', conflicts: validation.conflicts });
  }
  const result = await store.saveWorkspace(req.user.tenantId, { status: 'published' }, req.body?.expectedVersion);
  if (result.conflict) return res.status(409).json({ error: 'Timetable was updated by another session; reload and retry' });
  posthog?.capture({ event: 'workspace_published', properties: { version: result.workspace?.version } });
  appLogger.info('workspace published', { version: result.workspace?.version });
  res.json({ workspace: result.workspace, conflicts: [] });
});

schedulingRouter.post('/timetables/workspace/draft', async (req, res) => {
  const result = await store.saveWorkspace(req.user.tenantId, { status: 'draft' }, req.body?.expectedVersion);
  if (result.conflict) return res.status(409).json({ error: 'Timetable was updated by another session; reload and retry' });
  res.json({ workspace: result.workspace });
});

schedulingRouter.get('/timetables/subjects', async (req, res) => {
  res.json({ subjects: await store.listSubjects(req.user.tenantId) });
});

schedulingRouter.post('/timetables/subjects', async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Subject name is required' });
  const tenantId = req.user.tenantId;
  const code = String(req.body?.code || '').trim();
  if (code && (await store.listSubjects(tenantId)).some((s) => String(s.code || '').trim() === code)) {
    return res.status(409).json({ error: `Subject code "${code}" already exists in this institution` });
  }
  const subject = await store.saveSubject(tenantId, {
    _id: req.body?._id || uid('subj'),
    name,
    code,
    abbreviation: String(req.body?.abbreviation || ''),
    description: String(req.body?.description || ''),
    curriculumId: req.body?.curriculumId ? String(req.body.curriculumId) : null,
    category: String(req.body?.category || ''),
    educationLevel: String(req.body?.educationLevel || ''),
    color: String(req.body?.color || '#059669'),
    isActive: req.body?.isActive !== false,
    metadata: req.body?.metadata && typeof req.body.metadata === 'object' ? req.body.metadata : {},
  });
  posthog?.capture({ event: 'subject_created', properties: { has_code: !!code, category: subject?.category || null } });
  res.status(201).json({ subject });
});

schedulingRouter.put('/timetables/subjects/:id', async (req, res) => {
  const existing = await store.getSubject(req.user.tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Subject not found' });
  const code = req.body?.code !== undefined ? String(req.body.code || '').trim() : String(existing.code || '').trim();
  if (code && (await store.listSubjects(req.user.tenantId)).some((s) => String(s._id) !== String(existing._id) && String(s.code || '').trim() === code)) {
    return res.status(409).json({ error: `Subject code "${code}" already exists in this institution` });
  }
  const subject = await store.saveSubject(req.user.tenantId, { ...existing, ...req.body, _id: existing._id, code });
  res.json({ subject });
});

schedulingRouter.delete('/timetables/subjects/:id', async (req, res) => {
  const tenantId = req.user.tenantId;
  const existing = await store.getSubject(tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Subject not found' });
  const usage = await store.subjectUsage(tenantId, existing._id);
  const inUse = Object.values(usage).some((n) => n > 0);
  if (inUse) {
    const subject = await store.saveSubject(tenantId, { ...existing, isActive: false });
    return res.json({ deactivated: true, usage, subject });
  }
  await store.deleteSubject(tenantId, existing._id);
  res.json({ ok: true, deactivated: false });
});

schedulingRouter.get('/timetables/teachers', async (req, res) => {
  const [teachers, qualifications] = await Promise.all([store.listTeachers(req.user.tenantId), store.listQualifications(req.user.tenantId)]);
  res.json({ teachers, qualifications });
});

schedulingRouter.post('/timetables/teachers', async (req, res) => {
  const fullName = String(req.body?.fullName || '').trim();
  if (!fullName) return res.status(400).json({ error: 'Teacher full name is required' });
  const teacher = await store.saveTeacher(req.user.tenantId, {
    _id: req.body?._id || uid('tchr'),
    fullName,
    code: String(req.body?.code || ''),
    email: String(req.body?.email || ''),
    availability: req.body?.availability || {},
    isActive: req.body?.isActive !== false,
  });
  const qualifications = Array.isArray(req.body?.qualifications)
    ? await store.setTeacherQualifications(req.user.tenantId, teacher._id, req.body.qualifications)
    : await store.listQualifications(req.user.tenantId);
  posthog?.capture({ event: 'teacher_created', properties: { qualification_count: Array.isArray(qualifications) ? qualifications.length : 0 } });
  res.status(201).json({ teacher, qualifications });
});

schedulingRouter.put('/timetables/teachers/:id', async (req, res) => {
  const existing = await store.getTeacher(req.user.tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Teacher not found' });
  const { qualifications, ...fields } = req.body || {};
  const teacher = await store.saveTeacher(req.user.tenantId, { ...existing, ...fields, _id: existing._id });
  const nextQualifications = Array.isArray(qualifications)
    ? await store.setTeacherQualifications(req.user.tenantId, teacher._id, qualifications)
    : await store.listQualifications(req.user.tenantId);
  res.json({ teacher, qualifications: nextQualifications });
});

schedulingRouter.put('/timetables/teachers/:id/qualifications', async (req, res) => {
  const existing = await store.getTeacher(req.user.tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Teacher not found' });
  const qualifications = await store.setTeacherQualifications(req.user.tenantId, existing._id, req.body?.qualifications || []);
  res.json({ qualifications });
});

schedulingRouter.put('/timetables/requirements/:classId', async (req, res) => {
  const requirements = await store.setClassRequirements(req.user.tenantId, req.params.classId, req.body?.requirements || []);
  res.json({ requirements });
});
