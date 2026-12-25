import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../services/store.js';
import { posthog } from '../config/posthog.js';
import { createTimetable, prepareTimetable } from '../services/timetableEngine.js';

export const timetableRouter = Router();
timetableRouter.use(requireAuth);

function editableFields(body) {
  return {
    name: String(body?.name || '').trim(),
    description: String(body?.description || ''),
    academicPeriod: String(body?.academicPeriod || ''),
    mode: body?.mode,
    days: Array.isArray(body?.days) ? body.days : [],
    periods: Array.isArray(body?.periods) ? body.periods : [],
    breaks: Array.isArray(body?.breaks) ? body.breaks : [],
    entries: Array.isArray(body?.entries) ? body.entries : [],
    startTime: body?.startTime,
    endTime: body?.endTime,
    autoCalculate: body?.autoCalculate !== false,
  };
}

timetableRouter.post('/timetables/preview', (req, res) => {
  const result = prepareTimetable(editableFields(req.body?.timetable || req.body));
  res.json(result);
});

timetableRouter.get('/timetables', async (req, res) => {
  const timetables = await store.listTimetables(req.user.tenantId);
  res.json({ timetables });
});

timetableRouter.get('/timetables/:id', async (req, res) => {
  const timetable = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!timetable) return res.status(404).json({ error: 'Timetable not found' });
  const { conflicts } = prepareTimetable(timetable);
  res.json({ timetable, conflicts });
});

timetableRouter.post('/timetables', async (req, res) => {
  const base = createTimetable(req.user.tenantId, req.body || {});
  if (!base.name) return res.status(400).json({ error: 'Timetable name is required' });
  const { timetable, conflicts } = prepareTimetable(base);
  const saved = await store.saveTimetable(timetable);
  posthog?.capture({ event: 'timetable_created', properties: { timetable_id: String(saved?._id), mode: saved?.mode, conflict_count: conflicts.length } });
  res.status(201).json({ timetable: saved, conflicts });
});

timetableRouter.put('/timetables/:id', async (req, res) => {
  const existing = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Timetable not found' });
  if (existing.status === 'published') return res.status(409).json({ error: 'Create a draft copy to edit a published timetable' });
  const fields = editableFields(req.body);
  if (!fields.name) return res.status(400).json({ error: 'Timetable name is required' });
  const { timetable, conflicts } = prepareTimetable({
    ...existing,
    ...fields,
    tenantId: req.user.tenantId,
    _id: existing._id,
    status: 'draft',
    createdAt: existing.createdAt,
  });
  const saved = await store.saveTimetable(timetable);
  res.json({ timetable: saved, conflicts });
});

timetableRouter.post('/timetables/:id/publish', async (req, res) => {
  const existing = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Timetable not found' });
  const { timetable, conflicts } = prepareTimetable(existing);
  const blocking = conflicts.filter((c) => c.severity === 'blocking');
  if (blocking.length) return res.status(422).json({ error: 'Resolve blocking conflicts before publishing', conflicts });
  const saved = await store.saveTimetable({
    ...timetable,
    status: 'published',
    version: Number(existing.version || 1) + 1,
    publishedAt: new Date(),
  });
  posthog?.capture({ event: 'timetable_published', properties: { timetable_id: String(saved?._id), version: saved?.version } });
  res.json({ timetable: saved, conflicts: [] });
});

timetableRouter.post('/timetables/:id/draft', async (req, res) => {
  const existing = await store.getTimetable(req.user.tenantId, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Timetable not found' });
  const draft = {
    ...existing,
    _id: undefined,
    name: `${existing.name} (Draft)`,
    status: 'draft',
    version: 1,
    publishedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const saved = await store.saveTimetable(draft);
  posthog?.capture({ event: 'timetable_draft_created', properties: { source_timetable_id: String(existing._id), timetable_id: String(saved?._id) } });
  res.status(201).json({ timetable: saved });
});

timetableRouter.delete('/timetables/:id', async (req, res) => {
  const removed = await store.deleteTimetable(req.user.tenantId, req.params.id);
  if (!removed) return res.status(404).json({ error: 'Timetable not found' });
  posthog?.capture({ event: 'timetable_deleted', properties: { timetable_id: String(req.params.id) } });
  res.json({ ok: true });
});
