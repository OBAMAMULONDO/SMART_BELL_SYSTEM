import { Router } from 'express';
import { sendApiError } from '../utils/httpError.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { getSchedule, updateDefault, putOverride, importSchedule, getTodayBells } from '../services/scheduleService.js';
import { getBellStatus, BELL_TIMEZONE } from '../services/bellService.js';
import { getDeviceStatus, eventKey } from '../services/deviceService.js';
import { store } from '../services/store.js';
import { posthog } from '../config/posthog.js';

export const scheduleRouter = Router();

scheduleRouter.get('/schedule', requireAuth, async (req, res) => {
  try { res.json(await getSchedule(req.user.tenantId)); } catch (e) { return sendApiError(res, e); }
});

scheduleRouter.put('/schedule/default/:period', requireAuth, requireAdmin, async (req, res) => {
  try {
    const periodNumber = Number(req.params.period);
    const saved = await updateDefault(req.user.tenantId, periodNumber, req.body || {});
    res.json(saved);
  } catch (e) { return sendApiError(res, e); }
});

scheduleRouter.put('/schedule/override', requireAuth, requireAdmin, async (req, res) => {
  try {
    const saved = await putOverride(req.user.tenantId, req.body || {});
    posthog?.capture({ event: 'schedule_override_saved', properties: { day_of_week: Number(req.body?.dayOfWeek) || null, period_number: Number(req.body?.periodNumber) || null, is_muted: !!req.body?.isMuted } });
    res.json(saved);
  } catch (e) { return sendApiError(res, e); }
});

scheduleRouter.delete('/schedule/override/:day/:period', requireAuth, requireAdmin, async (req, res) => {
  try { await store.deleteOverride(req.user.tenantId, Number(req.params.day), Number(req.params.period)); res.json({ ok: true }); } catch (e) { return sendApiError(res, e); }
});

scheduleRouter.post('/schedule/import', requireAuth, requireAdmin, async (req, res) => {
  try {
    const imported = await importSchedule(req.user.tenantId, req.body || {});
    posthog?.capture({ event: 'schedule_imported' });
    res.json(imported);
  } catch (e) { return sendApiError(res, e); }
});

scheduleRouter.get('/today', requireAuth, async (req, res) => {
  try {
    const [bell, device] = await Promise.all([getBellStatus(req.user.tenantId), getDeviceStatus(req.user.tenantId)]);
    if (bell.schedule) {
      const key = new Intl.DateTimeFormat('en-US', { timeZone: BELL_TIMEZONE, weekday: 'long' }).format(new Date()).toLowerCase();
      const events = device.masterEnabled
        ? (bell.schedule.days[key] || []).filter((e) => e.enabled && !device.mutedEvents.includes(eventKey({ ...e, day: key })))
        : [];
      return res.json([...new Set(events.map((e) => e.startTime))].sort());
    }
    const data = await getTodayBells(req.user.tenantId);
    res.json(data.times);
  } catch (e) { return sendApiError(res, e); }
});

scheduleRouter.get('/today/details', requireAuth, async (req, res) => {
  try {
    const [bell, device] = await Promise.all([getBellStatus(req.user.tenantId), getDeviceStatus(req.user.tenantId)]);
    if (bell.schedule) {
      const key = new Intl.DateTimeFormat('en-US', { timeZone: BELL_TIMEZONE, weekday: 'long' }).format(new Date()).toLowerCase();
      const events = device.masterEnabled
        ? (bell.schedule.days[key] || []).filter((e) => e.enabled && !device.mutedEvents.includes(eventKey({ ...e, day: key })))
        : [];
      return res.json({ dayOfWeek: key, times: [...new Set(events.map((e) => e.startTime))].sort(), events, checksum: bell.schedule.checksum, source: 'published', timezone: BELL_TIMEZONE, masterEnabled: device.masterEnabled });
    }
    res.json(await getTodayBells(req.user.tenantId));
  } catch (e) { return sendApiError(res, e); }
});
