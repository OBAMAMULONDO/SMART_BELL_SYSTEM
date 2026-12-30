import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getTodayBells } from '../services/scheduleService.js';
import { getBellStatus, BELL_TIMEZONE, getNextRing, kigaliParts } from '../services/bellService.js';
import { getDeviceStatus } from '../services/deviceService.js';

export const statusRouter = Router();

statusRouter.get('/status', requireAuth, async (req, res) => {
  const now = new Date();
  const [bell, device] = await Promise.all([getBellStatus(req.user.tenantId, now), getDeviceStatus(req.user.tenantId, now)]);
  const nextRing = bell.schedule
    ? getNextRing(bell.schedule.days, now, { mutedEvents: device.mutedEvents, masterEnabled: device.masterEnabled })
    : null;
  const clock = kigaliParts(now);
  res.json({
    controllerId: device.device.deviceId,
    firmwareVersion: device.device.firmwareVersion,
    wifi: device.device.wifi,
    lastSync: device.device.lastSyncAt || null,
    rtcSync: device.device.rtcSync,
    timezone: BELL_TIMEZONE,
    serverTime: now.toISOString(),
    kigaliTime: clock.hhmmss,
    kigaliDate: clock.dateKey,
    masterEnabled: device.masterEnabled,
    online: device.online,
    endpointUrl: device.endpointUrl,
    endpointEnabled: device.endpointEnabled,
    nextBell: nextRing?.startTime || null,
    nextRing,
    active: device.active,
  });
});
