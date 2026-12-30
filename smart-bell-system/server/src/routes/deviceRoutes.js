import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../services/store.js';
import {
  getDeviceStatus, saveDeviceEndpoint, testDeviceEndpoint, issueDeviceCommand,
  devicePoll, deviceAck, deviceHeartbeat, setMasterEnabled, setMutedEvent,
} from '../services/deviceService.js';

const actorOf = (req) => String(req.user?.email || req.user?.id || 'admin');

export const deviceRouter = Router();
deviceRouter.use(requireAuth);

deviceRouter.get('/status', async (req, res) => {
  res.json(await getDeviceStatus(req.user.tenantId));
});

deviceRouter.put('/endpoint', async (req, res) => {
  const result = await saveDeviceEndpoint(req.user.tenantId, req.body || {}, actorOf(req));
  res.status(result.status || 200).json(result);
});

deviceRouter.post('/dispatch-due', async (req, res) => {
  const { dispatchDueBells } = await import('../services/bellScheduler.js');
  const result = await dispatchDueBells();
  res.json(result);
});

deviceRouter.post('/test', async (req, res) => {
  const result = await testDeviceEndpoint(req.user.tenantId, actorOf(req));
  res.status(result.status || 200).json(result);
});

deviceRouter.post('/command', async (req, res) => {
  const result = await issueDeviceCommand(req.user.tenantId, req.body || {}, actorOf(req));
  res.status(result.status || 200).json(result);
});

deviceRouter.put('/master', async (req, res) => {
  const result = await setMasterEnabled(req.user.tenantId, req.body || {}, actorOf(req));
  res.status(result.status || 200).json(result);
});

deviceRouter.put('/rules/event', async (req, res) => {
  const result = await setMutedEvent(req.user.tenantId, req.body || {}, actorOf(req));
  res.status(result.status || 200).json(result);
});

export const esp32Router = Router();
esp32Router.use(async (req, res, next) => {
  const key = String(req.get('x-device-key') || req.query.deviceKey || '').trim();
  const tenantId = await store.findTenantByDeviceKey(key);
  if (!tenantId) return res.status(401).json({ error: 'Invalid device key' });
  req.tenantId = tenantId;
  next();
});

esp32Router.get('/command', async (req, res) => {
  res.json(await devicePoll(req.tenantId, req.query));
});

esp32Router.post('/ack', async (req, res) => {
  res.json(await deviceAck(req.tenantId, req.body || {}, 'esp32'));
});

esp32Router.post('/heartbeat', async (req, res) => {
  res.json(await deviceHeartbeat(req.tenantId, req.body || {}));
});


export const cronDispatchRouter = Router();
cronDispatchRouter.all('/dispatch-due', async (req, res) => {
  const secret = String(process.env.CRON_SECRET || '');
  const auth = String(req.get('authorization') || '');
  const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
  const provided = String(req.get('x-cron-secret') || bearer || '');
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (!secret || !provided || a.length !== b.length || !timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const { dispatchDueBells, leadSeconds } = await import('../services/bellScheduler.js');
  const minLeadSeconds = leadSeconds(process.env.BELL_CRON_MIN_LEAD_SECONDS, 30);
  const maxLeadSeconds = Math.max(minLeadSeconds, leadSeconds(process.env.BELL_CRON_MAX_LEAD_SECONDS, 120));
  const result = await dispatchDueBells(new Date(), { minLeadSeconds, maxLeadSeconds });
  res.json(result);
});
