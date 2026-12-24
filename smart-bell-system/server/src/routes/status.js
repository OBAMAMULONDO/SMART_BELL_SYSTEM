import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getTodayBells } from '../services/scheduleService.js';
import { getBellStatus, BELL_TIMEZONE } from '../services/bellService.js';

export const statusRouter = Router();

statusRouter.get('/status', requireAuth, async (req, res) => {
  const bell = await getBellStatus(req.user.tenantId);
  const today = bell.schedule
    ? {
        times: (() => {
          const key = new Intl.DateTimeFormat('en-US', { timeZone: BELL_TIMEZONE, weekday: 'long' }).format(new Date()).toLowerCase();
          return [...new Set((bell.schedule.days[key] || []).filter((e) => e.enabled).map((e) => e.startTime))].sort();
        })(),
      }
    : await getTodayBells(req.user.tenantId);
  const now = new Date();
  const hhmm = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Kigali' });
  const next = today.times.find((t) => t >= hhmm) || today.times[0] || null;
  res.json({
    controllerId: 'SIM-ESP32-01',
    firmwareVersion: '0.1.0-dev',
    wifi: 'unknown',
    lastSync: now.toISOString(),
    rtcSync: true,
    timezone: 'Africa/Kigali',
    masterEnabled: true,
    nextBell: next,
    dbMode: req.app.locals.dbMode,
  });
});
