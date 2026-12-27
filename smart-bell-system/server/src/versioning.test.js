import assert from 'node:assert/strict';
import mongoose from 'mongoose';

if (!process.env.VERSIONING_TEST_MONGO) process.env.MONGODB_URI = '';
const { store } = await import('./services/store.js');
const { createApp } = await import('./index.js');
if (process.env.VERSIONING_TEST_MONGO) await mongoose.connect(process.env.MONGODB_URI);
if (process.env.VERSIONING_TEST_MONGO && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
const app = await createApp();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
const headers = { 'content-type': 'application/json' };

async function req(method, path, body) {
  const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = {};
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json, res };
}

const email = `versioning+${Date.now()}@example.test`;
const reg = await req('POST', '/api/auth/register', { name: 'Versioning Admin', email, password: 'versioning-pass-1234' });
assert.equal(reg.status, 201, JSON.stringify(reg.body));
<<<<<<< HEAD
await store.setUserRole(reg.body.user.id, 'admin');
const adminLogin = await req('POST', '/api/auth/login', { email, password: 'versioning-pass-1234' });
headers.authorization = `Bearer ${adminLogin.body.accessToken}`;
=======
headers.authorization = `Bearer ${reg.body.accessToken}`;
>>>>>>> origin/main

const get = (p) => req('GET', p);
const post = (p, b) => req('POST', p, b);
const put = (p, b) => req('PUT', p, b);

const results = [];
const check = (name, fn) => { fn(); results.push(name); };

const subjects = await post('/api/timetables/subjects', { name: 'Mathematics', code: '', curriculumId: 'curr-reb', color: '#2563EB' });
assert.equal(subjects.status, 201);
const teachers = await post('/api/timetables/teachers', { fullName: 'Amina Uwase', code: 'T-AMINA', email: 'amina@example.test', qualifications: [{ subjectId: subjects.body.subject._id }] });
assert.equal(teachers.status, 201);

const seed = {
  name: 'Main School timetable',
  academicPeriod: 'Term 1 2026',
  mode: 'regular',
  startTime: '07:00',
  endTime: '14:40',
  autoCalculate: false,
  days: [1, 2, 3, 4, 5].map((d) => ({ id: `day-${d}`, dayOfWeek: d, label: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][d - 1], enabled: true })),
  periods: [
    { id: 'p1', name: 'Period 1', startTime: '07:00', endTime: '07:40', durationMinutes: 40, enabled: true, order: 0 },
    { id: 'p2', name: 'Period 2', startTime: '07:40', endTime: '08:20', durationMinutes: 40, enabled: true, order: 1 },
    { id: 'p3', name: 'Period 3', startTime: '08:20', endTime: '09:00', durationMinutes: 40, enabled: true, order: 2 },
    { id: 'p4', name: 'Period 4', startTime: '09:15', endTime: '09:55', durationMinutes: 40, enabled: true, order: 3 },
    { id: 'p5', name: 'Period 5', startTime: '09:55', endTime: '10:35', durationMinutes: 40, enabled: true, order: 4 },
  ],
  breaks: [
    { id: 'brk-morning', title: 'Morning Break', afterPeriodId: 'p3', startTime: '09:00', endTime: '09:15', durationMinutes: 15, autoAdjust: false },
  ],
  curricula: [{ id: 'curr-reb', name: 'REB', type: 'REB' }],
  classes: [{ id: 'cls-1', name: 'Class 10-A', curriculumId: 'curr-reb', status: 'active' }],
  rooms: [{ id: 'r1', name: 'Room 101', capacity: 40, type: 'Lecture', isActive: true }],
};

const created = await post('/api/timetables/versions', seed);
assert.equal(created.status, 201, JSON.stringify(created.body));
const ttId = created.body.timetable._id;

const withActivity = await put(`/api/timetables/versions/${ttId}`, {
  expectedVersion: created.body.timetable.version,
  activities: [{ id: 'act-math', name: 'Mathematics', classId: 'cls-1', subjectId: subjects.body.subject._id, teacherId: teachers.body.teacher._id, roomId: 'r1', length: 1, quantity: 2, color: '#2563EB', enabled: true }],
  occurrences: [{ id: 'occ-1', activityId: 'act-math', classId: 'cls-1', subjectId: subjects.body.subject._id, teacherId: teachers.body.teacher._id, roomId: 'r1', dayId: 'day-1', startPeriodId: 'p1', duration: 1, startTime: '07:00', endTime: '07:40' }],
});
assert.equal(withActivity.status, 200, JSON.stringify(withActivity.body));
let ws = withActivity.body.workspace;

check('1. bell events reflect actual configured period and break times', () => {
  const bellEvents = created.body.workspace;
  assert.equal(bellEvents.periods.find((p) => p.id === 'p1').startTime, '07:00');
  assert.equal(bellEvents.breaks.find((b) => b.id === 'brk-morning').startTime, '09:00');
});

const reloaded = await get(`/api/timetables/versions/${ttId}`);
check('2. loading an existing timetable returns saved data, not samples', () => {
  assert.equal(reloaded.status, 200);
  assert.equal(reloaded.body.timetable.name, 'Main School timetable');
  assert.equal(reloaded.body.workspace.occurrences.length, 1);
  assert.equal(reloaded.body.workspace.occurrences[0].startTime, '07:00');
});

const sameTime = await post(`/api/timetables/versions/${ttId}/validate`, {
  workspace: ws,
  excludeId: 'occ-1',
  candidate: { ...ws.occurrences[0], dayId: 'day-2' },
});
check('3. same-time move Monday 07:00 → Tuesday 07:00 is allowed', () => {
  assert.equal(sameTime.body.blocking.length, 0, JSON.stringify(sameTime.body.conflicts));
});

const wrongTime = await post(`/api/timetables/versions/${ttId}/validate`, {
  workspace: ws,
  excludeId: 'occ-1',
  candidate: { ...ws.occurrences[0], startPeriodId: 'p4' },
});
check('4. incompatible-time move 07:00 → 09:15 is rejected with IMPOSSIBLE_TIMING', () => {
  assert.ok(wrongTime.body.conflicts.some((c) => c.code === 'IMPOSSIBLE_TIMING'), JSON.stringify(wrongTime.body.conflicts));
  assert.notEqual(wrongTime.body.blocking.length, 0);
});

const timePreview = await post(`/api/timetables/versions/${ttId}/time-change`, { occurrenceId: 'occ-1', newStartTime: '09:15', newEndTime: '09:55' });
const timeApplied = await post(`/api/timetables/versions/${ttId}/time-change`, { occurrenceId: 'occ-1', newStartTime: '09:15', newEndTime: '09:55', confirm: true });
check('5. explicit time change requires preview and confirmation, then updates timing', () => {
  assert.equal(timePreview.status, 200);
  assert.equal(timePreview.body.requiresConfirmation, true);
  assert.equal(timeApplied.status, 200, JSON.stringify(timeApplied.body));
  assert.equal(timeApplied.body.workspace.occurrences[0].startTime, '09:15');
});

const backToP1 = await post(`/api/timetables/versions/${ttId}/time-change`, { occurrenceId: 'occ-1', newStartTime: '07:00', newEndTime: '07:40', confirm: true });
assert.equal(backToP1.status, 200);
ws = backToP1.body.workspace;

const periodPreview = await post(`/api/timetables/versions/${ttId}/period-change`, { periodId: 'p1', periods: ws.periods.map((p) => p.id === 'p1' ? { ...p, startTime: '07:10', endTime: '07:50' } : p) });
const periodApplied = await post(`/api/timetables/versions/${ttId}/period-change`, { periodId: 'p1', periods: ws.periods.map((p) => p.id === 'p1' ? { ...p, startTime: '07:10', endTime: '07:50' } : p), confirm: true });
check('6. shared period change previews impact and updates all affected occurrences', () => {
  assert.equal(periodPreview.status, 200);
  assert.ok(periodPreview.body.preview.affected.some((a) => a.occurrenceId === 'occ-1'), JSON.stringify(periodPreview.body.preview.affected));
  assert.equal(periodApplied.status, 200, JSON.stringify(periodApplied.body));
  assert.equal(periodApplied.body.workspace.occurrences[0].startTime, '07:10');
});

const restoreP1 = await post(`/api/timetables/versions/${ttId}/period-change`, { periodId: 'p1', periods: periodApplied.body.workspace.periods.map((p) => p.id === 'p1' ? { ...p, startTime: '07:00', endTime: '07:40' } : p), confirm: true });
assert.equal(restoreP1.status, 200);
ws = restoreP1.body.workspace;

const breakOccupied = await post(`/api/timetables/versions/${ttId}/validate`, {
  workspace: ws,
  candidate: { ...ws.occurrences[0], startPeriodId: 'p3', duration: 2 },
});
check('7. break occupation is blocked', () => {
  assert.ok(breakOccupied.body.conflicts.some((c) => c.code === 'BREAK_BOUNDARY'), JSON.stringify(breakOccupied.body.conflicts));
});

const pubV1 = await post(`/api/timetables/versions/${ttId}/publish`, { expectedVersion: ws.version });
assert.equal(pubV1.status, 200, JSON.stringify(pubV1.body));
const bellV1 = await post('/api/bell/activate', { timetableId: ttId, version: 1 });
assert.equal(bellV1.status, 200, JSON.stringify(bellV1.body));
check('8. publishing creates immutable version with checksum and bell events', () => {
  assert.equal(pubV1.body.version.version, 1);
  assert.ok(pubV1.body.checksum.length > 20);
  assert.equal(pubV1.body.version.bellEvents.days.monday.length, 12);
  assert.equal(bellV1.body.bell.active.version, 1);
});

const draftEdit = await put(`/api/timetables/versions/${ttId}`, {
  expectedVersion: pubV1.body.timetable.version,
  activities: [...ws.activities, { id: 'act-phys', name: 'Physics', classId: 'cls-1', roomId: 'r1', length: 1, quantity: 1, color: '#7C3AED', enabled: true }],
  occurrences: [...ws.occurrences, { id: 'occ-2', activityId: 'act-phys', classId: 'cls-1', dayId: 'day-1', startPeriodId: 'p2', duration: 1, startTime: '07:40', endTime: '08:20' }],
});
assert.equal(draftEdit.status, 200, JSON.stringify(draftEdit.body));
const bellStillV1 = await get('/api/bell/status');
check('9. editing draft after publishing does not affect active bell schedule', () => {
  assert.equal(bellStillV1.body.active.version, 1);
  assert.equal(bellStillV1.body.schedule.checksum, pubV1.body.checksum);
});

const pubV2 = await post(`/api/timetables/versions/${ttId}/publish`, { expectedVersion: draftEdit.body.timetable.version });
assert.equal(pubV2.status, 200, JSON.stringify(pubV2.body));
await post('/api/bell/activate', { timetableId: ttId, version: 2 });
const activateV1Again = await post('/api/bell/activate', { timetableId: ttId, version: 1 });
const today = await get('/api/bell/today');
const legacyToday = await get('/api/today');
check('10. multiple published versions exist; only explicitly activated version reaches bell', () => {
  assert.equal(pubV2.body.version.version, 2);
  assert.equal(activateV1Again.body.bell.active.version, 1);
  assert.equal(today.body.source, 'published');
  assert.equal(today.body.checksum, pubV1.body.checksum);
  assert.ok(Array.isArray(legacyToday.body));
});

const badSync = await post('/api/bell/sync', { ok: true, checksum: 'invalid-checksum' });
const lastSynced = badSync.body.bell.device.lastSyncChecksum;
const goodSync = await post('/api/bell/sync', { ok: true, checksum: pubV1.body.checksum, rtcSync: true });
check('11. checksum mismatch preserves last synchronized schedule; valid ack marks synced', () => {
  assert.equal(badSync.status, 409);
  assert.equal(badSync.body.bell.device.status, 'failed');
  assert.equal(goodSync.status, 200);
  assert.equal(goodSync.body.bell.device.status, 'synced');
  assert.equal(goodSync.body.bell.device.lastSyncChecksum, pubV1.body.checksum);
  assert.ok(lastSynced === '' || lastSynced === pubV1.body.checksum);
});

const audit = await get('/api/audit?limit=200');
check('12. audit history records creation, edits, publish, activation and sync', () => {
  const actions = audit.body.events.map((e) => e.action);
  for (const expected of ['timetable_created', 'timetable_edited', 'timetable_published', 'active_bell_timetable_changed', 'device_synchronized']) {
    assert.ok(actions.includes(expected), `${expected} missing from ${actions.join(',')}`);
  }
});

const renamed = await post(`/api/timetables/versions/${ttId}/rename`, { name: 'Renamed Timetable' });
const duplicated = await post(`/api/timetables/versions/${ttId}/duplicate`, {});
const archived = await post(`/api/timetables/versions/${duplicated.body.timetable._id}/archive`, { archived: true });
check('13. rename, duplicate and archive work on saved timetables', () => {
  assert.equal(renamed.body.timetable.name, 'Renamed Timetable');
  assert.notEqual(duplicated.body.timetable._id, ttId);
  assert.equal(archived.body.timetable.archived, true);
});

const excelPayload = {
  name: 'Excel Imported Timetable',
  academicPeriod: 'Term 1 2026',
  startTime: '07:00',
  endTime: '08:20',
  autoCalculate: false,
  days: [{ id: 'day-1', dayOfWeek: 1, label: 'Monday', enabled: true }],
  periods: [{ id: 'p1', name: 'Period 1', startTime: '07:00', endTime: '07:40', order: 0, enabled: true }],
  breaks: [],
  classes: [{ id: 'cls-xls', name: 'Class 11-XLS', code: '', curriculumId: null, status: 'active' }],
  rooms: [{ id: 'r-xls', name: 'Room X', capacity: 30, type: 'Lecture', isActive: true }],
  subjects: [{ id: 'subj-xls', name: 'Excel Subject' }],
  teachers: [{ id: 'tchr-xls', fullName: 'Excel Teacher' }],
  qualifications: [{ teacherId: 'tchr-xls', subjectId: 'subj-xls' }],
  occurrences: [{ id: 'occ-xls', classId: 'cls-xls', subjectId: 'subj-xls', teacherId: 'tchr-xls', roomId: 'r-xls', dayId: 'day-1', startPeriodId: 'p1', duration: 1, startTime: '07:00', endTime: '07:40' }],
};
const importPreview = await post('/api/timetables/versions/import', excelPayload);
const importSaved = await post('/api/timetables/versions/import', { ...excelPayload, confirm: true });
const bellAfterImport = await get('/api/bell/status');
check('14. Excel timetable import previews conflicts, saves draft with actual times, never changes active bell', () => {
  assert.equal(importPreview.status, 200);
  assert.equal(importPreview.body.requiresConfirmation, true);
  assert.equal(importSaved.status, 201, JSON.stringify(importSaved.body));
  assert.equal(importSaved.body.workspace.occurrences[0].startTime, '07:00');
  assert.equal(bellAfterImport.body.active.version, 1);
  assert.equal(bellAfterImport.body.schedule.checksum, pubV1.body.checksum);
});

console.log(`versioning.test.js: ${results.length} checks passed`);
console.log(results.map((r) => `  - ${r}`).join('\n'));
server.close();
if (process.env.VERSIONING_TEST_MONGO && mongoose.connection.readyState === 1) {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
