import { randomBytes, randomUUID } from 'node:crypto';
import { store } from './store.js';
import { BELL_TIMEZONE, getBellStatus } from './bellService.js';
<<<<<<< HEAD
import { postJsonToEndpoint, resolvePublicEndpoint } from './endpointSecurity.js';
=======
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { env } from '../config/env.js';
>>>>>>> origin/main

const DAY_KEYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const ONLINE_WINDOW_MS = 120000;
const COMMANDS = new Set(['ring', 'on', 'off', 'stop']);
<<<<<<< HEAD
=======
const ENDPOINT_EXAMPLE = 'https://bell.example.com/command';
const endpointError = (reason) => ({
  status: 400,
  error: `${reason} Use a public http:// or https:// address such as ${ENDPOINT_EXAMPLE}. Private, loopback, and link-local addresses are blocked to protect the server.`,
});

function isBlockedIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224; // multicast + reserved
  }
  const v = ip.toLowerCase().replace(/^\[|\]$/g, '');
  return v === '::' || v === '::1' ||
    v.startsWith('fc') || v.startsWith('fd') || // unique local
    /^fe[89ab]/.test(v) ||                      // link-local fe80::/10
    v.startsWith('ff');                         // multicast
}
>>>>>>> origin/main

export function eventKey(event) {
  return `${event.day}|${event.startTime}|${event.type}|${event.title}`;
}

function isoOrNull(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function timeWithin(value, windowMs, now = Date.now()) {
  const t = isoOrNull(value);
  return !!t && now - new Date(t).getTime() <= windowMs && now - new Date(t).getTime() >= -60000;
}

async function ensureDeviceKey(tenantId) {
  const state = await store.getBellState(tenantId);
  if (state.device.deviceKey) return state;
  const deviceKey = randomBytes(24).toString('hex');
  return store.saveBellState(tenantId, { device: { deviceKey } });
}

export async function pushToEndpoint(state, payload) {
  const url = String(state.device.endpointUrl || '').trim();
  if (!state.device.endpointEnabled || !url) return { sent: false, reason: 'no_endpoint', ok: false };
  const started = Date.now();
  try {
<<<<<<< HEAD
    const target = await resolvePublicEndpoint(url);
    const res = await postJsonToEndpoint(target, {
      'content-type': 'application/json',
      'x-device-key': String(state.device.deviceKey || ''),
    }, JSON.stringify({ ...payload, tenantId: state.tenantId, deviceId: state.device.deviceId, timezone: BELL_TIMEZONE }));
=======
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'content-type': 'application/json', 'x-device-key': String(state.device.deviceKey || '') },
      body: JSON.stringify({ ...payload, tenantId: state.tenantId, deviceId: state.device.deviceId, timezone: BELL_TIMEZONE }),
      signal: AbortSignal.timeout(5000),
    });
>>>>>>> origin/main
    const result = { sent: true, ok: res.ok, status: res.status, latencyMs: Date.now() - started };
    await store.saveBellState(state.tenantId, { device: { lastPushAt: new Date().toISOString(), lastPushStatus: result.ok ? 'ok' : `http_${res.status}` } });
    return result;
  } catch (error) {
<<<<<<< HEAD
    const result = { sent: true, ok: false, error: 'Endpoint request failed', latencyMs: Date.now() - started };
    await store.saveBellState(state.tenantId, { device: { lastPushAt: new Date().toISOString(), lastPushStatus: 'failed', lastError: result.error } });
=======
    const result = {
      sent: true,
      ok: false,
      error: `Could not reach the endpoint. Check that the URL is correct and the device is online (expected ${ENDPOINT_EXAMPLE}).`,
      latencyMs: Date.now() - started,
    };
    await store.saveBellState(state.tenantId, { device: { lastPushAt: new Date().toISOString(), lastPushStatus: 'failed', lastError: error instanceof Error ? error.message : String(error) } });
>>>>>>> origin/main
    return result;
  }
}

export async function getDeviceStatus(tenantId, now = new Date()) {
  const state = await ensureDeviceKey(tenantId);
  const bell = await getBellStatus(tenantId, now);
  const mutedEvents = Array.isArray(state.rules?.mutedEvents) ? state.rules.mutedEvents : [];
  const events = Object.entries(bell.schedule?.days || {}).flatMap(([day, list]) =>
    (Array.isArray(list) ? list : []).map((event) => ({ ...event, day, key: eventKey({ ...event, day }), muted: mutedEvents.includes(eventKey({ ...event, day })) })),
  ).sort((a, b) => DAY_KEYS.indexOf(a.day) - DAY_KEYS.indexOf(b.day) || String(a.startTime).localeCompare(String(b.startTime)));
  const upcoming = (bell.upcoming || []).map((event) => ({ ...event, key: eventKey(event), muted: mutedEvents.includes(eventKey(event)) }));
  const nextRing = state.masterEnabled
    ? upcoming.find((e) => !e.muted && (e.type === 'period_start' || e.type === 'break_start')) || null
    : null;
  const online = timeWithin(state.device.lastPollAt, ONLINE_WINDOW_MS) || (state.device.lastPushStatus === 'ok' && timeWithin(state.device.lastPushAt, ONLINE_WINDOW_MS));
  return {
    timezone: BELL_TIMEZONE,
    deviceKey: state.device.deviceKey,
    endpointUrl: state.device.endpointUrl || '',
    endpointEnabled: !!state.device.endpointEnabled,
    online,
    device: bell.device,
    active: bell.active,
    schedule: bell.schedule,
    synchronized: bell.synchronized,
    pending: bell.pending,
    masterEnabled: state.masterEnabled !== false,
    mutedEvents,
    command: state.command,
    events,
    upcoming,
    nextRing,
  };
}

<<<<<<< HEAD
=======
export function selfOrigins(extra = []) {
  const candidates = [
    env.appBaseUrl,
    env.apiBaseUrl,
    ...env.corsOrigins,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
    process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '',
    ...extra,
  ];
  const origins = new Set();
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const value = String(candidate).trim();
      const parsed = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
      origins.add(parsed.origin.toLowerCase());
    } catch {
      continue;
    }
  }
  return [...origins];
}

export function selfHostnames() {
  const hosts = new Set(['localhost']);
  for (const origin of selfOrigins()) {
    const parsed = new URL(origin);
    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (host) hosts.add(host);
  }
  return hosts;
}

>>>>>>> origin/main
export async function saveDeviceEndpoint(tenantId, body, actor) {
  const rawUrl = String(body?.endpointUrl || '').trim();
  let endpointUrl = '';
  if (rawUrl) {
    try {
<<<<<<< HEAD
      const target = await resolvePublicEndpoint(rawUrl);
      endpointUrl = target.url.toString();
    } catch {
      return { status: 422, error: 'Endpoint must be a valid HTTP(S) URL resolving only to public IP addresses' };
=======
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return endpointError('Only http:// and https:// URLs are allowed.');
      if (parsed.username || parsed.password) return endpointError('Do not include a username or password in the URL.');
      if (parsed.hash || parsed.search) return endpointError('Do not include query parameters or a #fragment in the URL.');
      if (parsed.port && ![80, 443].includes(Number(parsed.port))) return endpointError('Use the default port (80 for http, 443 for https) with no custom port.');

      const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();

      if (selfOrigins().includes(parsed.origin.toLowerCase()) || selfHostnames().has(host)) {
        return endpointError('That address is the Smart Bell server itself.');
      }

      if (net.isIP(host)) {
        if (isBlockedIp(host)) {
          return endpointError('That IP is a private, loopback, link-local, or reserved address.');
        }
      } else {
        let addresses;
        try {
          addresses = await lookup(host, { all: true });
        } catch {
          return endpointError('The hostname could not be resolved. Check the domain name and try again.');
        }
        if (!addresses.length || addresses.some((addr) => isBlockedIp(addr.address))) {
          return endpointError('The hostname resolves to a private or loopback address.');
        }
      }
      endpointUrl = parsed.toString();
    } catch {
      return endpointError('Enter a valid URL.');
>>>>>>> origin/main
    }
  }
  const state = await ensureDeviceKey(tenantId);
  const endpointEnabled = body?.endpointEnabled === undefined ? !!endpointUrl : !!body.endpointEnabled && !!endpointUrl;
  await store.saveBellState(tenantId, { device: { endpointUrl, endpointEnabled } });
  await store.recordAudit({ tenantId, actor, action: 'device_endpoint_saved', entityType: 'device', entityId: state.device.deviceId, after: { endpointUrl, endpointEnabled } });
  return { status: 200, device: await getDeviceStatus(tenantId) };
}

export async function testDeviceEndpoint(tenantId, actor) {
  const state = await ensureDeviceKey(tenantId);
  const push = await pushToEndpoint(state, { type: 'ping', sentAt: new Date().toISOString() });
  await store.recordAudit({ tenantId, actor, action: 'device_endpoint_tested', entityType: 'device', entityId: state.device.deviceId, detail: { ok: push.ok, reason: push.reason || push.error || '' } });
  return { status: push.ok ? 200 : 502, push, device: await getDeviceStatus(tenantId) };
}

export async function issueDeviceCommand(tenantId, body, actor) {
  const action = String(body?.action || 'ring');
  if (!COMMANDS.has(action)) return { status: 400, error: 'Invalid command action' };
  const state = await ensureDeviceKey(tenantId);
  const now = Date.now();
  const durationMs = action === 'ring'
    ? Math.min(60000, Math.max(500, Number(body?.durationMs) || 3000))
    : 0;
  const command = {
    id: `cmd-${randomUUID().slice(0, 8)}`,
    action,
    durationMs,
    issuedAt: new Date(now).toISOString(),
    issuedBy: actor,
    expiresAt: new Date(now + 60000).toISOString(),
    status: 'pending',
    ackAt: null,
    lastError: '',
  };
  await store.saveBellState(tenantId, { command });
  const push = await pushToEndpoint(await store.getBellState(tenantId), {
    type: 'command',
    command,
    activeChecksum: state.active.checksum || '',
    masterEnabled: state.masterEnabled !== false,
    mutedEvents: state.rules?.mutedEvents || [],
  });
  let finalStatus = 'pending';
  if (push.sent) finalStatus = push.ok ? 'dispatched' : 'failed';
  const saved = await store.saveBellState(tenantId, { command: { ...command, status: finalStatus, lastError: push.ok ? '' : (push.error || push.reason || '') } });
  await store.recordAudit({ tenantId, actor, action: 'device_command_issued', entityType: 'device', entityId: state.device.deviceId, after: { commandId: command.id, action, status: finalStatus }, detail: { push: push.ok ? 'sent' : (push.reason || push.error || 'failed') } });
  return { status: 200, command: saved.command, push, device: await getDeviceStatus(tenantId) };
}

export async function devicePoll(tenantId, body = {}) {
  const state = await ensureDeviceKey(tenantId);
  const now = Date.now();
  const patch = { device: { lastPollAt: new Date(now).toISOString() } };
  if (body?.wifi) patch.device.wifi = String(body.wifi).slice(0, 100);
  if (body?.firmwareVersion) patch.device.firmwareVersion = String(body.firmwareVersion).slice(0, 60);
  if (['on', 'off', 'unknown'].includes(body?.relayState)) patch.device.relayState = body.relayState;
  if (body?.rtcSync !== undefined) patch.device.rtcSync = !!body.rtcSync;
  let command = state.command || null;
  if (command && command.status !== 'none') {
    if (command.expiresAt && new Date(command.expiresAt).getTime() < now && ['pending', 'dispatched'].includes(command.status)) {
      patch.command = { status: 'expired' };
      command = { ...command, status: 'expired' };
    } else if (['pending', 'dispatched'].includes(command.status)) {
      patch.command = { status: 'dispatched' };
      command = { ...command, status: 'dispatched' };
    }
  }
  const saved = await store.saveBellState(tenantId, patch);
  const bell = await getBellStatus(tenantId);
  const dayIndex = new Intl.DateTimeFormat('en-US', { timeZone: BELL_TIMEZONE, weekday: 'long' }).format(new Date(now)).toLowerCase();
  const day = DAY_KEYS.indexOf(dayIndex);
  const todayEvents = (bell.schedule?.days?.[dayIndex] || []).map((event) => ({ ...event, day: dayIndex, key: eventKey({ ...event, day: dayIndex }), muted: (saved.rules?.mutedEvents || []).includes(eventKey({ ...event, day: dayIndex })) }));
  return {
    ok: true,
    serverTime: new Date(now).toISOString(),
    timezone: BELL_TIMEZONE,
    dayOfWeek: day + 1,
    device: saved.device,
    active: saved.active,
    masterEnabled: saved.masterEnabled !== false,
    mutedEvents: saved.rules?.mutedEvents || [],
    command: command && command.status !== 'none' ? command : null,
    todayEvents,
    scheduleChecksum: bell.schedule?.checksum || '',
  };
}

export async function deviceAck(tenantId, body = {}, actor = 'esp32') {
  const state = await store.getBellState(tenantId);
  const patch = { device: { lastPollAt: new Date().toISOString() } };
  if (body?.checksum && body.checksum === state.active.checksum && body.ok !== false) {
    patch.device.lastSyncChecksum = body.checksum;
    patch.device.lastSyncVersion = state.active.version;
    patch.device.lastSyncAt = new Date().toISOString();
    patch.device.pendingChecksum = '';
    patch.device.pendingVersion = null;
    patch.device.status = 'synced';
    patch.device.retryCount = 0;
    patch.device.lastError = '';
  }
  if (body?.commandId && state.command?.id === body.commandId) {
    patch.command = { status: body.ok === false ? 'failed' : 'delivered', ackAt: new Date().toISOString(), lastError: body.ok === false ? String(body.error || 'Device command failed').slice(0, 200) : '' };
  }
  await store.saveBellState(tenantId, patch);
  await store.recordAudit({ tenantId, actor, action: 'device_command_ack', entityType: 'device', entityId: state.device.deviceId, detail: { commandId: body?.commandId || '', ok: body?.ok !== false } });
  return { ok: true, device: await getDeviceStatus(tenantId) };
}

export async function deviceHeartbeat(tenantId, body = {}) {
  const state = await ensureDeviceKey(tenantId);
  const patch = { device: { lastPollAt: new Date().toISOString() } };
  if (body?.wifi) patch.device.wifi = String(body.wifi).slice(0, 100);
  if (body?.firmwareVersion) patch.device.firmwareVersion = String(body.firmwareVersion).slice(0, 60);
  if (['on', 'off', 'unknown'].includes(body?.relayState)) patch.device.relayState = body.relayState;
  if (body?.rtcSync !== undefined) patch.device.rtcSync = !!body.rtcSync;
  await store.saveBellState(tenantId, patch);
  return { ok: true, serverTime: new Date().toISOString(), online: true, device: (await store.getBellState(tenantId)).device };
}

export async function setMasterEnabled(tenantId, body, actor) {
  const enabled = body?.enabled === undefined ? true : !!body.enabled;
  const state = await ensureDeviceKey(tenantId);
  await store.saveBellState(tenantId, { masterEnabled: enabled });
  await store.recordAudit({ tenantId, actor, action: 'device_master_changed', entityType: 'device', entityId: state.device.deviceId, after: { enabled } });
  return { status: 200, device: await getDeviceStatus(tenantId) };
}

export async function setMutedEvent(tenantId, body, actor) {
  const key = String(body?.key || '').trim();
  if (!key) return { status: 400, error: 'Event key is required' };
  const muted = !!body?.muted;
  const state = await ensureDeviceKey(tenantId);
  const current = Array.isArray(state.rules?.mutedEvents) ? state.rules.mutedEvents : [];
  const next = muted ? [...new Set([...current, key])] : current.filter((k) => k !== key);
  await store.saveBellState(tenantId, { rules: { mutedEvents: next } });
  await store.recordAudit({ tenantId, actor, action: muted ? 'bell_event_muted' : 'bell_event_unmuted', entityType: 'device', entityId: state.device.deviceId, after: { key, muted } });
  return { status: 200, device: await getDeviceStatus(tenantId) };
}
