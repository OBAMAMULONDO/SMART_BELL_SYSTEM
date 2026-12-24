import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getSchedule, updateDefault, putOverride, importSchedule, getTodayBells } from '../services/scheduleService.js';
import { store } from '../services/store.js';

export const scheduleRouter = Router();

scheduleRouter.get('/schedule', requireAuth, async (req, res) => {
  try { res.json(await getSchedule(req.user.tenantId)); } catch (e) { res.status(400).json({ error: e.message }); }
});

scheduleRouter.put('/schedule/default/:period', requireAuth, requireAdmin, async (req, res) => {
  try {
    const periodNumber = Number(req.params.period);
    const saved = await updateDefault(req.user.tenantId, periodNumber, req.body || {});
    res.json(saved);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

scheduleRouter.put('/schedule/override', requireAuth, requireAdmin, async (req, res) => {
  try { res.json(await putOverride(req.user.tenantId, req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); }
});

scheduleRouter.delete('/schedule/override/:day/:period', requireAuth, requireAdmin, async (req, res) => {
  try { await store.deleteOverride(req.user.tenantId, Number(req.params.day), Number(req.params.period)); res.json({ ok: true }); } catch (e) { res.status(400).json({ error: e.message }); }
});

scheduleRouter.post('/schedule/import', requireAuth, requireAdmin, async (req, res) => {
  try { res.json(await importSchedule(req.user.tenantId, req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); }
});

scheduleRouter.get('/today', requireAuth, async (req, res) => {
  try { const data = await getTodayBells(req.user.tenantId); res.json(data.times); } catch (e) { res.status(400).json({ error: e.message }); }
});

scheduleRouter.get('/today/details', requireAuth, async (req, res) => {
  try { res.json(await getTodayBells(req.user.tenantId)); } catch (e) { res.status(400).json({ error: e.message }); }
});
