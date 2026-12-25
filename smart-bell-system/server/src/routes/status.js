import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getTodayBells } from '../services/scheduleService.js';
import { getBellStatus, BELL_TIMEZONE } from '../services/bellService.js';
import { getDeviceStatus } from '../services/deviceService.js';

export const statusRouter = Router();

statusRouter.get('/status', requireAuth, async (req, res) => {
  const [bell, device] = await Promise.all([getBellStatus(req.user.tenantId), getDeviceStatus(req.user.tenantId)]);
  const today = bell.schedule
    ? {
        times: (() => {
          const key = new Intl.DateTimeFormat('en-US', { timeZone: BELL_TIMEZONE, weekday: 'long' }).format(new Date()).toLowerCase();
          return [...new Set((bell.schedule.days[key] || []).filter((e) => e.enabled && !device.mutedEvents.includes(`${key}|${e.startTime}|${e.type}|${e.title}`)).map((e) => e.startTime))].sort();
        })(),
      }
    : await getTodayBells(req.user.tenantId);
  const now = new Date();
  const hhmm = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Kigali' });
  const next = device.masterEnabled ? (today.times.find((t) => t >= hhmm) || today.times[0] || null) : null;
  res.json({
    controllerId: device.device.deviceId,
    firmwareVersion: device.device.firmwareVersion,
    wifi: device.device.wifi,
    lastSync: device.device.lastSyncAt || null,
    rtcSync: device.device.rtcSync,
    timezone: BELL_TIMEZONE,
    masterEnabled: device.masterEnabled,
    online: device.online,
    endpointUrl: device.endpointUrl,
    endpointEnabled: device.endpointEnabled,
    nextBell: next,
    active: device.active,
  });
});
