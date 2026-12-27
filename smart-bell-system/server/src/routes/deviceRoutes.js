import { Router } from 'express';
<<<<<<< HEAD
import { requireAuth, requireAdmin } from '../middleware/auth.js';
=======
import { requireAuth } from '../middleware/auth.js';
>>>>>>> origin/main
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

<<<<<<< HEAD
deviceRouter.put('/endpoint', requireAdmin, async (req, res) => {
=======
deviceRouter.put('/endpoint', async (req, res) => {
>>>>>>> origin/main
  const result = await saveDeviceEndpoint(req.user.tenantId, req.body || {}, actorOf(req));
  res.status(result.status || 200).json(result);
});

<<<<<<< HEAD
deviceRouter.post('/test', requireAdmin, async (req, res) => {
=======
deviceRouter.post('/test', async (req, res) => {
>>>>>>> origin/main
  const result = await testDeviceEndpoint(req.user.tenantId, actorOf(req));
  res.status(result.status || 200).json(result);
});

<<<<<<< HEAD
deviceRouter.post('/command', requireAdmin, async (req, res) => {
=======
deviceRouter.post('/command', async (req, res) => {
>>>>>>> origin/main
  const result = await issueDeviceCommand(req.user.tenantId, req.body || {}, actorOf(req));
  res.status(result.status || 200).json(result);
});

<<<<<<< HEAD
deviceRouter.put('/master', requireAdmin, async (req, res) => {
=======
deviceRouter.put('/master', async (req, res) => {
>>>>>>> origin/main
  const result = await setMasterEnabled(req.user.tenantId, req.body || {}, actorOf(req));
  res.status(result.status || 200).json(result);
});

<<<<<<< HEAD
deviceRouter.put('/rules/event', requireAdmin, async (req, res) => {
=======
deviceRouter.put('/rules/event', async (req, res) => {
>>>>>>> origin/main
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
