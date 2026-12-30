import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';

if (!process.env.SCHEDULING_TEST_MONGO) process.env.MONGODB_URI = '';

const { store } = await import('./services/store.js');
const { dispatchDueBells } = await import('./services/bellScheduler.js');

const received = [];
const failingEndpoints = new Set();
const webhook = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => {
    const payload = JSON.parse(body || '{}');
    received.push(payload);
    const fail = failingEndpoints.has(payload.tenantId);
    failingEndpoints.delete(payload.tenantId);
    res.writeHead(fail ? 500 : 200, { 'content-type': 'application/json' });
    res.end(fail ? '{"ok":false}' : '{"ok":true}');
  });
});
await new Promise((resolve) => webhook.listen(0, '127.0.0.1', resolve));
const endpointUrl = `http://127.0.0.1:${webhook.address().port}/ring`;

const bellEvents = {
  timezone: 'Africa/Kigali',
  days: {
    wednesday: [
      { eventId: 'ev-1', type: 'period_start', title: 'Period 1', startTime: '07:00', endTime: '07:30', enabled: true },
      { eventId: 'ev-2', type: 'period_end', title: 'Period 1 End', startTime: '07:30', endTime: '07:30', enabled: true },
      { eventId: 'ev-3', type: 'break_start', title: 'Morning Break', startTime: '07:30', endTime: '07:45', enabled: true },
      { eventId: 'ev-4', type: 'break_end', title: 'Morning Break End', startTime: '07:45', endTime: '07:45', enabled: true },
      { eventId: 'ev-5', type: 'period_start', title: 'Period 2', startTime: '07:45', endTime: '08:15', enabled: true },
      { eventId: 'ev-6', type: 'period_end', title: 'Period 2 End', startTime: '08:15', endTime: '08:15', enabled: true },
    ],
  },
};

async function setupTenant() {
  const id = `bell-dispatch-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const checksum = `checksum-${id}`;
  const version = await store.saveVersion({
    tenantId: id,
    timetableId: `tt-${id}`,
    version: 1,
    checksum,
    bellEvents,
  });
  await store.saveBellState(id, {
    active: { timetableId: `tt-${id}`, versionId: version._id, version: 1, name: 'Bell Dispatch Test', checksum },
    device: { endpointUrl, endpointEnabled: true, lastSyncChecksum: checksum },
    masterEnabled: true,
  });
  return id;
}

const atKigali = (hour, minute, second = 0) => new Date(Date.UTC(2026, 11, 30, hour - 2, minute, second));
const cronWindow = { minLeadSeconds: 30, maxLeadSeconds: 120 };
const results = [];
function check(name, fn) {
  fn();
  results.push(name);
}

for (let phase = 0; phase < 60; phase += 1) {
  const id = await setupTenant();
  received.length = 0;
  const pings = [atKigali(6, 58, phase), atKigali(6, 59, phase), atKigali(7, 0, phase)];
  const dispatched = [];
  for (const now of pings) dispatched.push(...(await dispatchDueBells(now, cronWindow)).dispatched);
  const event = dispatched.filter((d) => d.startTime === '07:00' && d.event.includes('period_start'));
  check(`07:00 bell dispatched once at phase ${phase}s with 30-120s lead`, () => {
    assert.equal(event.length, 1, `expected one 07:00 dispatch at phase ${phase}, got ${event.length}`);
    assert.ok(event[0].remainingSeconds >= 30 && event[0].remainingSeconds <= 120, `lead ${event[0].remainingSeconds} outside [30,120]`);
    assert.equal(received.filter((p) => p.tenantId === id && p.event.startTime === '07:00' && p.event.type === 'period_start').length, 1);
  });
}

const tenantId = await setupTenant();
received.length = 0;
for (let total = 6 * 60 + 55; total <= 8 * 60 + 20; total += 1) {
  await dispatchDueBells(atKigali(Math.floor(total / 60), total % 60, 0), cronWindow);
}
check('30-minute period and 15-minute break gaps all dispatched once at :00 pings', () => {
  const own = received.filter((p) => p.tenantId === tenantId);
  for (const startTime of ['07:00', '07:30', '07:45', '08:15']) {
    const hits = own.filter((p) => p.event.startTime === startTime);
    assert.ok(hits.length >= 1, `no dispatch at ${startTime}`);
    for (const hit of hits) assert.ok(hit.leadSeconds >= 30 && hit.leadSeconds <= 120);
  }
  assert.equal(own.length, 6);
});

const freshScheduler = await import('./services/bellScheduler.js?dedupe-check=1');
received.length = 0;
const repeat = await freshScheduler.dispatchDueBells(atKigali(6, 59, 0), cronWindow);
check('durable dedupe prevents double dispatch from a separate module instance', () => {
  assert.equal(repeat.dispatched.filter((d) => d.tenantId === tenantId).length, 0);
  assert.equal(received.length, 0);
});

const audits = await store.listAuditEvents(tenantId, { action: 'scheduled_bell_dispatched' }, 200);
check('audit entries carry real remainingSeconds as leadSeconds', () => {
  assert.equal(audits.length, 6);
  for (const audit of audits) {
    assert.equal(audit.detail.leadSeconds, audit.detail.remainingSeconds);
    assert.ok(audit.detail.leadSeconds >= 30 && audit.detail.leadSeconds <= 120);
  }
});

process.env.CRON_SECRET = 'bell-dispatch-cron-secret';
const { createApp } = await import('./index.js');
const app = await createApp();
const api = app.listen(0);
const apiBase = `http://127.0.0.1:${api.address().port}`;
const unauthorized = await fetch(`${apiBase}/api/cron/dispatch-due`);
const authorized = await fetch(`${apiBase}/api/cron/dispatch-due`, {
  headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
});
const cronBody = await authorized.json();
check('cron route requires secret and passes the 30-120s lead window', () => {
  assert.equal(unauthorized.status, 401);
  assert.equal(authorized.status, 200);
  assert.equal(cronBody.minLeadSeconds, 30);
  assert.equal(cronBody.maxLeadSeconds, 120);
});

const jitterId = await setupTenant();
received.length = 0;
for (const now of [atKigali(6, 58, 20), atKigali(6, 59, 45), atKigali(7, 0, 45)]) {
  await dispatchDueBells(now, cronWindow);
}
check('jittered ping gaps still dispatch the 07:00 bell exactly once', () => {
  const hits = received.filter((p) => p.tenantId === jitterId && p.event.startTime === '07:00' && p.event.type === 'period_start');
  assert.equal(hits.length, 1);
  assert.ok(hits[0].leadSeconds >= 30 && hits[0].leadSeconds <= 120);
});

const retryId = await setupTenant();
received.length = 0;
failingEndpoints.add(retryId);
const firstAttempt = await dispatchDueBells(atKigali(6, 58, 20), cronWindow);
const secondAttempt = await dispatchDueBells(atKigali(6, 59, 20), cronWindow);
const thirdAttempt = await dispatchDueBells(atKigali(7, 0, 20), cronWindow);
check('failed push retries on the next ping and dedupes after success', () => {
  const bell = (res) => res.dispatched.filter((d) => d.tenantId === retryId && d.startTime === '07:00' && d.event.includes('period_start'));
  assert.equal(bell(firstAttempt).length + bell(secondAttempt).length + bell(thirdAttempt).length, 2);
  assert.equal(bell(firstAttempt)[0].ok, false);
  assert.equal(bell(secondAttempt)[0].ok, true);
  assert.equal(bell(thirdAttempt).length, 0);
  assert.equal(received.filter((p) => p.tenantId === retryId).length, 2);
});
const retryAudits = await store.listAuditEvents(retryId, { action: 'scheduled_bell_dispatched' }, 500);
check('only the successful push writes a dispatched audit entry', () => {
  assert.equal(retryAudits.length, 1);
});

const cronPost = await fetch(`${apiBase}/api/cron/dispatch-due`, {
  method: 'POST',
  headers: { 'x-cron-secret': process.env.CRON_SECRET },
});
const cronPostSlash = await fetch(`${apiBase}/api/cron/dispatch-due/`, {
  method: 'POST',
  headers: { 'x-cron-secret': process.env.CRON_SECRET },
});
const cronPostQuery = await fetch(`${apiBase}/api/cron/dispatch-due?secret=${process.env.CRON_SECRET}`, {
  method: 'POST',
});
check('POST cron auth bypasses CSRF for header secrets and rejects query secrets', () => {
  assert.equal(cronPost.status, 200);
  assert.equal(cronPostSlash.status, 200);
  assert.equal(cronPostQuery.status, 401);
});

process.env.BELL_CRON_MIN_LEAD_SECONDS = '';
process.env.BELL_CRON_MAX_LEAD_SECONDS = 'not-a-number';
const cronBadEnv = await fetch(`${apiBase}/api/cron/dispatch-due`, {
  headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
});
const badEnvBody = await cronBadEnv.json();
check('invalid cron lead-window env values fall back to safe defaults', () => {
  assert.equal(cronBadEnv.status, 200);
  assert.equal(badEnvBody.minLeadSeconds, 30);
  assert.equal(badEnvBody.maxLeadSeconds, 120);
});

process.env.BELL_CRON_MIN_LEAD_SECONDS = ' 45 ';
process.env.BELL_CRON_MAX_LEAD_SECONDS = '150';
const cronCustomEnv = await fetch(`${apiBase}/api/cron/dispatch-due`, {
  headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
});
const customEnvBody = await cronCustomEnv.json();
check('valid cron lead-window env values are accepted', () => {
  assert.equal(cronCustomEnv.status, 200);
  assert.equal(customEnvBody.minLeadSeconds, 45);
  assert.equal(customEnvBody.maxLeadSeconds, 150);
});

const concurrentId = await setupTenant();
received.length = 0;
const concurrentNow = atKigali(6, 58, 20);
const [concurrentA, concurrentB] = await Promise.all([
  dispatchDueBells(concurrentNow, cronWindow),
  dispatchDueBells(concurrentNow, cronWindow),
]);
check('concurrent dispatches send the 07:00 bell only once', () => {
  const combined = [...concurrentA.dispatched, ...concurrentB.dispatched]
    .filter((d) => d.tenantId === concurrentId && d.startTime === '07:00' && d.event.includes('period_start'));
  const ok = combined.filter((d) => d.ok);
  assert.equal(ok.length, 1);
  assert.equal(received.filter((p) => p.tenantId === concurrentId && p.event.startTime === '07:00' && p.event.type === 'period_start').length, 1);
});

console.log(JSON.stringify({ ok: true, checks: results.length, passed: results.slice(-5) }, null, 2));
api.close();
webhook.close();
await mongoose.disconnect().catch(() => {});
