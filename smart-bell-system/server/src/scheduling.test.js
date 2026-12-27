import assert from 'node:assert/strict';
import mongoose from 'mongoose';

if (!process.env.SCHEDULING_TEST_MONGO) process.env.MONGODB_URI = '';

const { store } = await import('./services/store.js');
const { createApp } = await import('./index.js');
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

const email = `scheduling+${Date.now()}@example.test`;
const reg = await req('POST', '/api/auth/register', { name: 'Scheduling Admin', email, password: 'scheduling-pass-1234' });
assert.equal(reg.status, 201);
<<<<<<< HEAD
await store.setUserRole(reg.body.user.id, 'admin');
const adminLogin = await req('POST', '/api/auth/login', { name: 'Scheduling Admin', email, password: 'scheduling-pass-1234' });
headers.authorization = `Bearer ${adminLogin.body.accessToken}`;
=======
headers.authorization = `Bearer ${reg.body.accessToken}`;
>>>>>>> origin/main

const get = (p) => req('GET', p);
const post = (p, b) => req('POST', p, b);
const put = (p, b) => req('PUT', p, b);
const del = (p) => req('DELETE', p);

const results = [];
function check(name, fn) {
  fn();
  results.push(name);
}

let ws = (await get('/api/timetables/workspace')).body.workspace;
ws.curricula = [{ id: 'curr-tvet', name: 'TVET', type: 'TVET' }, { id: 'curr-reb', name: 'REB', type: 'REB' }];
ws.classes = ['10-A', '10-B', '10-C', '10-D', '10-E'].map((name, i) => ({ id: `cls-${i + 1}`, name: `Class ${name}`, curriculumId: 'curr-reb', status: 'active' }));
ws.rooms = [{ id: 'r1', name: 'Room 101', capacity: 40, type: 'Lecture', isActive: true }, { id: 'r2', name: 'Lab A', capacity: 30, type: 'Lab', isActive: true }];
let saved = await put('/api/timetables/workspace', { expectedVersion: ws.version, curricula: ws.curricula, classes: ws.classes, rooms: ws.rooms });
assert.equal(saved.status, 200, JSON.stringify(saved.body));
ws = saved.body.workspace;

const tvet = await post('/api/timetables/subjects', { name: 'Electrical Installation', code: 'TVET-EL-101', curriculumId: 'curr-tvet', color: '#059669' });
assert.equal(tvet.status, 201);
const reb = await post('/api/timetables/subjects', { name: 'Mathematics', code: '', curriculumId: 'curr-reb', color: '#2563EB' });
assert.equal(reb.status, 201);
const rebPhysics = await post('/api/timetables/subjects', { name: 'Physics', code: '', curriculumId: 'curr-reb', color: '#7C3AED' });
assert.equal(rebPhysics.status, 201);
const dupCode = await post('/api/timetables/subjects', { name: 'Another Electrical', code: 'TVET-EL-101', curriculumId: 'curr-tvet' });
const reusedName = await post('/api/timetables/subjects', { name: 'Mathematics', code: '', curriculumId: 'curr-tvet' });

check('coded TVET subject and code-less REB subject can coexist; duplicate code rejected; name reused across curricula', () => {
  assert.ok(tvet.body.subject.code === 'TVET-EL-101');
  assert.equal(reb.body.subject.code, '');
  assert.equal(dupCode.status, 409);
  assert.equal(reusedName.status, 201);
});

const teacherA = await post('/api/timetables/teachers', {
  fullName: 'Alice Umutoni',
  qualifications: [reb.body.subject._id, rebPhysics.body.subject._id],
  availability: { unavailableDays: ['day-5'], maxPerDay: 5, maxPerWeek: 25 },
});
const teacherB = await post('/api/timetables/teachers', { fullName: 'Bob Niyonzima', qualifications: [reb.body.subject._id] });
assert.equal(teacherA.status, 201);
assert.equal(teacherB.status, 201);
const dupQual = await put(`/api/timetables/teachers/${teacherA.body.teacher._id}/qualifications`, {
  qualifications: [reb.body.subject._id, rebPhysics.body.subject._id, rebPhysics.body.subject._id],
});
check('teacher can qualify for multiple subjects and duplicate relationships are prevented', () => {
  assert.equal(teacherA.body.qualifications.filter((q) => q.teacherId === teacherA.body.teacher._id).length, 2);
  assert.equal(dupQual.body.qualifications.filter((q) => q.teacherId === teacherA.body.teacher._id).length, 2);
});

const matches = await get(`/api/timetables/workspace/matches?subjectId=${rebPhysics.body.subject._id}&classId=cls-4&dayId=day-1&startPeriodId=p1&duration=1`);
check('qualified teacher retrieval ranks available teacher and separates unqualified teachers', () => {
  assert.ok(matches.body.teachers.qualified.some((t) => t.fullName === 'Alice Umutoni' && t.status === 'available'));
  assert.ok(matches.body.teachers.unqualified.some((t) => t.fullName === 'Bob Niyonzima'));
});

const unqualified = await post('/api/timetables/workspace/validate', {
  candidate: { activityId: 'probe', classId: 'cls-4', subjectId: rebPhysics.body.subject._id, teacherId: teacherB.body.teacher._id, dayId: 'day-1', startPeriodId: 'p1', duration: 1 },
});
check('unqualified subject assignment is rejected', () => {
  assert.equal(unqualified.body.allowed, false);
  assert.ok(unqualified.body.conflicts.some((c) => c.code === 'TEACHER_NOT_QUALIFIED' && c.severity === 'blocking'));
});

const unavailableDay = await post('/api/timetables/workspace/validate', {
  candidate: { activityId: 'probe', classId: 'cls-4', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, dayId: 'day-5', startPeriodId: 'p1', duration: 1 },
});
check('teacher unavailability is enforced on unavailable days', () => {
  assert.equal(unavailableDay.body.allowed, false);
  assert.ok(unavailableDay.body.conflicts.some((c) => c.code === 'TEACHER_UNAVAILABLE_DAY'));
});

const reqs = await put('/api/timetables/requirements/cls-4', {
  requirements: [{ subjectId: reb.body.subject._id, requiredPeriodsPerWeek: 5 }, { subjectId: rebPhysics.body.subject._id, requiredPeriodsPerWeek: 3 }],
});
assert.equal(reqs.status, 200);

const actMath = { id: 'act-math', name: 'Mathematics 10-E', classId: 'cls-4', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r1', length: 1, quantity: 5, color: '#2563EB', enabled: true };
const actPhys = { id: 'act-phys', name: 'Physics 10-E', classId: 'cls-4', subjectId: rebPhysics.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r2', length: 2, quantity: 2, color: '#7C3AED', enabled: true };
ws = (await put('/api/timetables/workspace', { expectedVersion: ws.version, activities: [actMath, actPhys] })).body.workspace;

const breakCross = await post('/api/timetables/workspace/validate', {
  candidate: { activityId: 'act-phys', dayId: 'day-1', startPeriodId: 'p3', duration: 2 },
});
check('activity length spans consecutive periods and cannot cross a break', () => {
  assert.equal(breakCross.body.allowed, false);
  assert.ok(breakCross.body.conflicts.some((c) => c.code === 'BREAK_BOUNDARY'));
});

const occurrences = [
  { id: 'occ-1', activityId: 'act-math', classId: 'cls-4', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r1', dayId: 'day-1', startPeriodId: 'p1', duration: 1 },
  { id: 'occ-2', activityId: 'act-phys', classId: 'cls-4', subjectId: rebPhysics.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r2', dayId: 'day-1', startPeriodId: 'p2', duration: 2 },
];
saved = await put('/api/timetables/workspace', { expectedVersion: ws.version, occurrences });
assert.equal(saved.status, 200, JSON.stringify(saved.body));
ws = saved.body.workspace;
const progress = (await get('/api/timetables/workspace/progress')).body;
check('progress reflects actual scheduled periods (length × occurrences)', () => {
  assert.equal(progress.totalRequired, 9);
  assert.equal(progress.totalScheduled, 3);
  assert.equal(progress.activities.find((a) => a.id === 'act-phys').scheduled, 2);
});

const teacherView = (await get(`/api/timetables/workspace/view?type=teacher&id=${teacherA.body.teacher._id}`)).body.occurrences;
const roomView = (await get('/api/timetables/workspace/view?type=room&id=r1')).body.occurrences;
check('resource views are generated from the same stored occurrences', () => {
  assert.equal(teacherView.length, 2);
  assert.equal(roomView.length, 1);
  assert.equal(roomView[0].id, 'occ-1');
});

const staleVersion = await put('/api/timetables/workspace', { expectedVersion: ws.version - 1, occurrences: [] });
check('optimistic concurrency prevents lost updates', () => assert.equal(staleVersion.status, 409));

const duplicateTeacherCrossClass = await post('/api/timetables/workspace/validate', {
  candidate: { activityId: 'act-math', classId: 'cls-5', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r1', dayId: 'day-1', startPeriodId: 'p2', duration: 1 },
});
check('teacher double-booking across different classes is rejected globally', () => {
  assert.equal(duplicateTeacherCrossClass.body.allowed, false);
  assert.ok(duplicateTeacherCrossClass.body.conflicts.some((c) => c.code === 'TEACHER_DOUBLE_BOOKING'));
});

const roomConflict = await post('/api/timetables/workspace/validate', {
  candidate: { activityId: 'act-math', classId: 'cls-5', subjectId: reb.body.subject._id, teacherId: teacherB.body.teacher._id, roomId: 'r2', dayId: 'day-1', startPeriodId: 'p2', duration: 1 },
});
check('room double-booking across different classes is rejected globally', () => {
  assert.equal(roomConflict.body.allowed, false);
  assert.ok(roomConflict.body.conflicts.some((c) => c.code === 'ROOM_DOUBLE_BOOKING'));
});

const occupiedMatch = await get(`/api/timetables/workspace/matches?subjectId=${reb.body.subject._id}&classId=cls-5&dayId=day-1&startPeriodId=p2&duration=1`);
check('occupied qualified teacher is shown as blocked with reason', () => {
  const alice = occupiedMatch.body.teachers.qualified.find((t) => t.fullName === 'Alice Umutoni');
  assert.equal(alice.status, 'blocked');
  assert.match(alice.reason, /already teaching/);
});

const fiveClassOccurrences = [
  ...occurrences,
  { id: 'occ-3', activityId: 'act-math', classId: 'cls-5', subjectId: reb.body.subject._id, teacherId: teacherB.body.teacher._id, roomId: 'r1', dayId: 'day-1', startPeriodId: 'p2', duration: 1 },
  { id: 'occ-4', activityId: 'act-math', classId: 'cls-1', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r1', dayId: 'day-2', startPeriodId: 'p1', duration: 1 },
  { id: 'occ-5', activityId: 'act-math', classId: 'cls-2', subjectId: reb.body.subject._id, teacherId: teacherB.body.teacher._id, roomId: 'r2', dayId: 'day-2', startPeriodId: 'p1', duration: 1 },
  { id: 'occ-6', activityId: 'act-math', classId: 'cls-3', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r1', dayId: 'day-3', startPeriodId: 'p1', duration: 1 },
];
saved = await put('/api/timetables/workspace', { expectedVersion: ws.version, occurrences: fiveClassOccurrences });
assert.equal(saved.status, 200, JSON.stringify(saved.body));
ws = saved.body.workspace;
check('five-class shared teacher pool can be saved without any teacher double-booking', () => {
  assert.equal(ws.occurrences.length, 6);
  assert.equal(saved.body.conflicts.filter((c) => c.severity === 'blocking').length, 0);
});

const mathOverflow = await post('/api/timetables/workspace/validate', {
  candidate: { activityId: 'act-math', dayId: 'day-4', startPeriodId: 'p1', duration: 1 },
});
check('activity weekly quantity limit is enforced', () => {
  assert.equal(mathOverflow.body.allowed, false);
  assert.ok(mathOverflow.body.conflicts.some((c) => c.code === 'QUANTITY_EXCEEDED'));
});

const crossClassEdit = await put('/api/timetables/workspace', {
  expectedVersion: ws.version,
  occurrences: [...fiveClassOccurrences, { id: 'occ-7', activityId: 'act-math', classId: 'cls-5', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r2', dayId: 'day-2', startPeriodId: 'p1', duration: 1 }],
});
check('editing Class 10-A triggers cross-class revalidation and blocks teacher conflict with another class', () => {
  assert.equal(crossClassEdit.status, 422);
  assert.ok(crossClassEdit.body.conflicts.some((c) => c.code === 'TEACHER_DOUBLE_BOOKING'));
});

const archiveInUse = await del(`/api/timetables/subjects/${reb.body.subject._id}`);
const archivedTeacher = await post('/api/timetables/workspace/validate', {
  candidate: { activityId: 'act-math', dayId: 'day-4', startPeriodId: 'p1', duration: 1 },
});
check('deleting an in-use subject deactivates instead of removing it and prevents new assignments', () => {
  assert.equal(archiveInUse.body.deactivated, true);
  assert.ok(archiveInUse.body.usage.occurrences > 0);
  assert.equal(archivedTeacher.body.allowed, false);
  assert.ok(archivedTeacher.body.conflicts.some((c) => c.code === 'SUBJECT_INACTIVE'));
});

const curriculumMismatch = await post('/api/timetables/workspace/validate', {
  classes: ws.classes.map((c) => c.id === 'cls-1' ? { ...c, curriculumId: 'curr-tvet' } : c),
  occurrences: [...fiveClassOccurrences, { id: 'occ-curr', activityId: 'act-math', classId: 'cls-1', subjectId: reb.body.subject._id, teacherId: teacherA.body.teacher._id, roomId: 'r1', dayId: 'day-4', startPeriodId: 'p1', duration: 1 }],
});
check('curriculum-aware subject restrictions are enforced when configured', () => {
  assert.equal(curriculumMismatch.body.conflicts.some((c) => c.code === 'SUBJECT_CURRICULUM_MISMATCH'), true);
});

console.log(JSON.stringify({ ok: true, checks: results.length, passed: results }, null, 2));
server.close();
await mongoose.disconnect().catch(() => {});
