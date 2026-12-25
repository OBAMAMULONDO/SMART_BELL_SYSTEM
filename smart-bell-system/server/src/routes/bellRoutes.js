import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../services/store.js';
import { getTodayBells } from '../services/scheduleService.js';
import { getBellStatus, setActiveBellSchedule, syncBellDevice, BELL_TIMEZONE, upcomingBellEvents } from '../services/bellService.js';

export const bellService = Router();
bellService.use(requireAuth);

const actor = (req) => String(req.user?.email || req.user?.id || req.user?.name || 'system');

bellService.get('/status', async (req, res) => {
  res.json(await getBellStatus(req.user.tenantId));
});

bellService.get('/schedule', async (req, res) => {
  const status = await getBellStatus(req.user.tenantId);
  if (!status.schedule) return res.json({ active: null, schedule: null, sync: status.device, timezone: BELL_TIMEZONE });
  res.json({ active: status.active, schedule: status.schedule, sync: status.device, timezone: BELL_TIMEZONE });
});

bellService.get('/today', async (req, res) => {
  const status = await getBellStatus(req.user.tenantId);
  if (!status.schedule) {
    const legacy = getTodayBells(req.user.tenantId);
    return res.json({ dayOfWeek: legacy.dayOfWeek, times: legacy.times, periods: legacy.periods, source: 'legacy', timezone: BELL_TIMEZONE });
  }
  const events = (status.schedule.days[new Intl.DateTimeFormat('en-US', { timeZone: BELL_TIMEZONE, weekday: 'long' }).format(new Date()).toLowerCase()] || []).filter((e) => e.enabled);
  return res.json({ dayOfWeek: status.upcoming[0] ? status.upcoming[0].day : '', times: [...new Set(events.map((e) => e.startTime))].sort(), events, checksum: status.schedule.checksum, source: 'published', timezone: BELL_TIMEZONE });
});

bellService.get('/upcoming', async (req, res) => {
  const status = await getBellStatus(req.user.tenantId);
  res.json({ upcoming: status.upcoming, active: status.active, sync: status.device, timezone: BELL_TIMEZONE });
});

bellService.post('/activate', async (req, res) => {
  const result = await setActiveBellSchedule(req.user.tenantId, req.body || {}, actor(req));
  res.status(result.status || 200).json(result);
});

bellService.post('/sync', async (req, res) => {
  const result = await syncBellDevice(req.user.tenantId, req.body || {}, actor(req));
  res.status(result.status || 200).json(result);
});
