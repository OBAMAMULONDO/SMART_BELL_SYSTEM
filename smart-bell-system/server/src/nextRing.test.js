import assert from 'node:assert/strict';
import mongoose from 'mongoose';

if (!process.env.SCHEDULING_TEST_MONGO) process.env.MONGODB_URI = '';

const { getNextRing, kigaliParts, kigaliDayStartIso, ringEventKey } = await import('./services/bellService.js');
const { store } = await import('./services/store.js');
const { createApp } = await import('./index.js');

const days = {
  wednesday: [
    { eventId: 'w1', type: 'period_start', title: 'Period 1', startTime: '05:13', endTime: '05:14', enabled: true },
    { eventId: 'w2', type: 'period_end', title: 'Period 7 End', startTime: '10:14', endTime: '10:14', enabled: true },
  ],
  thursday: [
    { eventId: 't1', type: 'period_start', title: 'Period 1', startTime: '05:13', endTime: '05:14', enabled: true },
  ],
};

const atKigali = (hour, minute, second = 0) => new Date(Date.UTC(2026, 11, 30, hour - 2, minute, second));
const results = [];
function check(name, fn) {
  fn();
  results.push(name);
}

check('kigaliParts reports h23 midnight and date rollover', () => {
  const parts = kigaliParts(new Date('2026-12-30T22:00:00.000Z'));
  assert.equal(parts.weekday, 'thursday');
  assert.equal(parts.dateKey, '2026-12-31');
  assert.equal(parts.hhmmss, '00:00:00');
  assert.equal(parts.nowSeconds, 0);
});

check('kigaliDayStartIso derives day start from Africa/Kigali without fixed offset', () => {
  assert.equal(kigaliDayStartIso('2026-12-30'), '2026-12-29T22:00:00.000Z');
  assert.equal(kigaliDayStartIso('2026-12-31'), '2026-12-30T22:00:00.000Z');
});

check('getNextRing rolls over to tomorrow when all of today elapsed', () => {
  const next = getNextRing(days, atKigali(12, 23, 0), { masterEnabled: true });
  assert.equal(next.startTime, '05:13');
  assert.equal(next.day, 'thursday');
  assert.equal(next.dayOffset, 1);
  assert.equal(next.secondsUntil, 16 * 3600 + 50 * 60);
  assert.equal(next.key, 'thursday|05:13|period_start|Period 1');
});

check('getNextRing returns today next event with second-accurate countdown', () => {
  const next = getNextRing(days, atKigali(5, 12, 30), { masterEnabled: true });
  assert.equal(next.day, 'wednesday');
  assert.equal(next.dayOffset, 0);
  assert.equal(next.secondsUntil, 30);
});

check('getNextRing includes event at exact start second and excludes it once past', () => {
  const atStart = getNextRing(days, atKigali(5, 13, 0), { masterEnabled: true });
  assert.equal(atStart.startTime, '05:13');
  assert.equal(atStart.secondsUntil, 0);
  const afterStart = getNextRing(days, atKigali(5, 13, 1), { masterEnabled: true });
  assert.equal(afterStart.startTime, '10:14');
  assert.equal(afterStart.dayOffset, 0);
  assert.equal(afterStart.secondsUntil, 5 * 3600 + 59);
});

check('getNextRing respects muted events and master power', () => {
  const muted = [ringEventKey({ day: 'thursday', startTime: '05:13', type: 'period_start', title: 'Period 1' })];
  assert.equal(getNextRing(days, atKigali(12, 23, 0), { masterEnabled: true, mutedEvents: muted }), null);
  assert.equal(getNextRing(days, atKigali(12, 23, 0), { masterEnabled: false }), null);
});

const app = await createApp();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const headers = { 'content-type': 'application/json' };
const reg = await fetch(`${base}/api/auth/register`, {
  method: 'POST',
  headers,
  body: JSON.stringify({ name: 'Next Ring Admin', email: `next-ring+${Date.now()}@example.test`, password: 'next-ring-pass-1234' }),
});
const auth = await reg.json();
headers.authorization = `Bearer ${auth.accessToken}`;

const tenantId = auth.user.tenantId;
const checksum = `checksum-next-ring-${Date.now()}`;
const version = await store.saveVersion({
  tenantId,
  timetableId: `tt-${tenantId}`,
  version: 1,
  checksum,
  bellEvents: { timezone: 'Africa/Kigali', days },
});
await store.saveBellState(tenantId, {
  active: { timetableId: `tt-${tenantId}`, versionId: version._id, version: 1, name: 'Next Ring Test', checksum },
  masterEnabled: true,
});

const statusRes = await fetch(`${base}/api/status`, { headers });
const statusBody = await statusRes.json();
check('/api/status nextBell and nextRing roll over to tomorrow', () => {
  assert.equal(statusRes.status, 200, JSON.stringify(statusBody));
  assert.equal(statusBody.nextBell, statusBody.nextRing?.startTime);
  assert.ok(statusBody.nextRing, 'expected nextRing');
  assert.equal(statusBody.nextRing.dayOffset >= 0, true);
  assert.equal(typeof statusBody.serverTime, 'string');
  assert.match(statusBody.kigaliTime, /^\d{2}:\d{2}:\d{2}$/);
  assert.match(statusBody.kigaliDate, /^\d{4}-\d{2}-\d{2}$/);
  const computed = getNextRing(days, new Date(statusBody.serverTime), { masterEnabled: true });
  assert.equal(statusBody.nextRing.startTime, computed.startTime);
  assert.equal(statusBody.nextRing.day, computed.day);
  assert.equal(statusBody.nextRing.dayOffset, computed.dayOffset);
  assert.equal(statusBody.nextRing.key, computed.key);
});

console.log(`nextRing.test.js: ${results.length} checks passed`);
server.close();
await mongoose.disconnect();
