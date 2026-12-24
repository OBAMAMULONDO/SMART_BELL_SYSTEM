import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getTodayBells } from '../services/scheduleService.js';

export const statusRouter = Router();

statusRouter.get('/status', requireAuth, async (req, res) => {
  const today = await getTodayBells(req.user.tenantId);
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
