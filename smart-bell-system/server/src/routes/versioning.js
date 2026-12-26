import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../services/store.js';
import { bellService } from './bellRoutes.js';
import { getBellStatus } from '../services/bellService.js';
import {
  buildWorkspace,
  createTimetableVersioned,
  loadTimetableVersioned,
  updateDraftVersioned,
  publishVersioned,
  restoreVersioned,
  previewTimeChange,
  previewPeriodChange,
  manageTimetable,
} from '../services/versioningService.js';
import { validateWorkspace, validateCandidate, evaluateSlots, availabilityMatrix, calculateProgress, normalizeWorkspace } from '../services/schedulingEngine.js';
import { calculateTimes } from '../services/timetableEngine.js';
import { importExcelTimetable } from '../services/importService.js';

export const versioningRouter = Router();
versioningRouter.use(requireAuth);

const actor = (req) => String(req.user?.email || req.user?.id || req.user?.name || 'system');

versioningRouter.get('/timetables/catalog', async (req, res) => {
  const tenantId = req.user.tenantId;
  const [timetables, versions, bell] = await Promise.all([
    store.listTimetables(tenantId),
    store.listVersions(tenantId),
    getBellStatus(tenantId),
  ]);
  res.json({
    timetables: timetables.map((t) => ({
      _id: t._id, name: t.name, description: t.description || '', academicPeriod: t.academicPeriod || '', mode: t.mode,
      status: t.status, version: t.version, publishedVersion: t.publishedVersion || null, publishedAt: t.publishedAt || null,
      publishedChecksum: t.publishedChecksum || '', archived: !!t.archived, createdAt: t.createdAt || null, updatedAt: t.updatedAt,
    })),
    versions: versions.map((v) => ({ _id: v._id, timetableId: v.timetableId, version: v.version, name: v.name, checksum: v.checksum, publishedAt: v.publishedAt, publishedBy: v.publishedBy, restorationOf: v.restorationOf })),
    bell,
  });
});

versioningRouter.get('/timetables/weekly', async (req, res) => {
  const tenantId = req.user.tenantId;
  const [timetables, versions, bell] = await Promise.all([
    store.listTimetables(tenantId),
    store.listVersions(tenantId),
    getBellStatus(tenantId),
  ]);
  const verified = timetables
    .filter((t) => !t.archived && t.status === 'published' && t.publishedVersion)
    .sort((a, b) => new Date(b.publishedAt || b.createdAt || 0).getTime() - new Date(a.publishedAt || a.createdAt || 0).getTime())
    .map((t) => ({
      _id: t._id, name: t.name, createdAt: t.createdAt || null, publishedAt: t.publishedAt || null,
      publishedVersion: t.publishedVersion, checksum: t.publishedChecksum || '', status: t.status,
      academicPeriod: t.academicPeriod || '', mode: t.mode,
      isActiveBell: String(bell.active?.timetableId || '') === String(t._id),
    }));
  const requested = req.query.timetableId ? String(req.query.timetableId) : '';
  const selected = verified.find((t) => String(t._id) === requested)
    || verified.find((t) => t.isActiveBell)
    || verified[0]
    || null;
  const version = selected
    ? versions.find((v) => String(v.timetableId) === String(selected._id) && Number(v.version) === Number(selected.publishedVersion)) || null
    : null;
  res.json({
    verifiedOnly: true,
    timetables: verified,
    selected,
    version: version ? { _id: version._id, timetableId: version.timetableId, version: version.version, name: version.name, checksum: version.checksum, publishedAt: version.publishedAt, publishedBy: version.publishedBy, bellEvents: version.bellEvents || null, snapshot: version.snapshot || null } : null,
    bell,
    timezone: bell.timezone,
  });
});

versioningRouter.post('/timetables/versions', async (req, res) => {
  const created = await createTimetableVersioned(req.user.tenantId, req.body || {}, actor(req));
  if (created.error) return res.status(created.status || 400).json({ error: created.error });
  res.status(201).json({ ...created, conflicts: validateWorkspace(created.workspace).conflicts });
});

versioningRouter.post('/timetables/versions/import', async (req, res) => {
  const result = await importExcelTimetable(req.user.tenantId, req.body || {}, actor(req), req.body?.confirm === true);
  res.status(result.status || 200).json(result);
});

versioningRouter.get('/timetables/versions/:id/versions', async (req, res) => {
  const versions = await store.listVersions(req.user.tenantId, req.params.id);
  res.json({ versions });
});

versioningRouter.post('/timetables/versions/restore/:versionId', async (req, res) => {
  const result = await restoreVersioned(req.user.tenantId, req.params.versionId, actor(req), req.body?.publish === true);
  res.status(result.status || 200).json(result);
});

versioningRouter.post('/timetables/versions/:id/time-change', async (req, res) => {
  const result = await previewTimeChange(req.user.tenantId, req.params.id, req.body || {}, actor(req), req.body?.confirm === true);
  res.status(result.status || 200).json(result);
});

versioningRouter.post('/timetables/versions/:id/period-change', async (req, res) => {
  const result = await previewPeriodChange(req.user.tenantId, req.params.id, req.body || {}, actor(req), req.body?.confirm === true);
  res.status(result.status || 200).json(result);
});

versioningRouter.get('/timetables/versions/:id', async (req, res) => {
  const loaded = await loadTimetableVersioned(req.user.tenantId, req.params.id);
  if (!loaded) return res.status(404).json({ error: 'Timetable not found' });
  res.json(loaded);
});

versioningRouter.put('/timetables/versions/:id', async (req, res) => {
  const result = await updateDraftVersioned(req.user.tenantId, req.params.id, req.body || {}, actor(req), req.body?.expectedVersion);
  res.status(result.status || 200).json(result);
});

versioningRouter.post('/timetables/versions/:id/publish', async (req, res) => {
  const result = await publishVersioned(req.user.tenantId, req.params.id, actor(req), req.body?.expectedVersion);
  res.status(result.status || 200).json(result);
});

for (const action of ['duplicate', 'rename', 'archive', 'delete']) {
  versioningRouter.post(`/timetables/versions/:id/${action}`, async (req, res) => {
    const result = await manageTimetable(req.user.tenantId, req.params.id, action, req.body || {}, actor(req));
    res.status(result.status || 200).json(result);
  });
}

versioningRouter.delete('/timetables/versions/:id', async (req, res) => {
  const result = await manageTimetable(req.user.tenantId, req.params.id, 'delete', req.body || {}, actor(req));
  res.status(result.status || 200).json(result);
});

versioningRouter.post('/timetables/versions/:id/calculate', async (req, res) => {
  const current = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!current) return res.status(404).json({ error: 'Timetable not found' });
  const source = req.body?.workspace ? normalizeWorkspace({ ...current, ...req.body.workspace }) : await buildWorkspace(req.user.tenantId, current);
  const { timetable, changes } = calculateTimes(source);
  res.json({ workspace: timetable, changes, conflicts: validateWorkspace(timetable).conflicts });
});

versioningRouter.post('/timetables/versions/:id/validate', async (req, res) => {
  const current = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!current) return res.status(404).json({ error: 'Timetable not found' });
  const workspace = normalizeWorkspace({ ...(await buildWorkspace(req.user.tenantId, current)), ...(req.body?.workspace || {}) });
  if (req.body?.candidate) {
    const result = validateCandidate({ candidate: req.body.candidate, workspace, excludeId: req.body.excludeId || null, timingMode: 'move' });
    return res.json({ ...result, blocking: result.conflicts.filter((c) => c.severity === 'blocking'), warnings: result.conflicts.filter((c) => c.severity === 'warning') });
  }
  res.json(validateWorkspace(workspace));
});

versioningRouter.post('/timetables/versions/:id/evaluate', async (req, res) => {
  const current = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!current) return res.status(404).json({ error: 'Timetable not found' });
  const workspace = normalizeWorkspace({ ...(await buildWorkspace(req.user.tenantId, current)), ...(req.body?.workspace || {}) });
  res.json({ slots: evaluateSlots({ ...req.body, workspace }) });
});

versioningRouter.get('/audit', async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const filter = {};
  if (req.query.entityType) filter.entityType = String(req.query.entityType);
  if (req.query.entityId) filter.entityId = String(req.query.entityId);
  if (req.query.action) filter.action = String(req.query.action);
  const events = await store.listAuditEvents(req.user.tenantId, filter, limit);
  res.json({ events });
});

versioningRouter.get('/timetables/versions/:id/progress', async (req, res) => {
  const current = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!current) return res.status(404).json({ error: 'Timetable not found' });
  res.json(calculateProgress(await buildWorkspace(req.user.tenantId, current)));
});

versioningRouter.get('/timetables/versions/:id/availability', async (req, res) => {
  const current = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!current) return res.status(404).json({ error: 'Timetable not found' });
  const teacherId = String(req.query.teacherId || '');
  res.json(availabilityMatrix(teacherId, await buildWorkspace(req.user.tenantId, current)));
});

versioningRouter.use('/bell', bellService);
