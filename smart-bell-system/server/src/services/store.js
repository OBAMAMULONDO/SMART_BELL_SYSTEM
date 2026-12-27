import mongoose from 'mongoose';
import { dbMode } from '../config/db.js';
import { DefaultPeriod, DayOverride } from '../models/Schedule.js';
import { AiIntegration } from '../models/AiIntegration.js';
import { AiUsageBucket, AiActionAuditLog } from '../models/AiAudit.js';
import { User } from '../models/User.js';
import { Timetable } from '../models/Timetable.js';
import { Subject, Teacher, TeacherSubjectQualification, ClassSubjectRequirement } from '../models/Scheduling.js';
import { TimetableVersion } from '../models/TimetableVersion.js';
import { BellState } from '../models/BellState.js';
import { OnboardingProgress } from '../models/OnboardingProgress.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { IdempotencyKey } from '../models/IdempotencyKey.js';
import { AuthSession } from '../models/AuthSession.js';
import { createTimetable, calculateTimes } from './timetableEngine.js';
import { normalizeWorkspace } from './schedulingEngine.js';

const mem = {
  defaults: [],
  overrides: [],
  integrations: [],
  users: [],
  usage: [],
  audit: [],
  timetables: [],
  versions: [],
  bellStates: [],
  onboarding: [],
  auditEvents: [],
  idempotency: [],
  authSessions: [],
  subjects: [],
  teachers: [],
  qualifications: [],
  requirements: [],
};

const key = (o) => JSON.stringify(o);

function upsert(arr, match, value) {
  const i = arr.findIndex((x) => match(x));
  if (i >= 0) arr[i] = { ...arr[i], ...value };
  else arr.push(value);
  return value;
}

export const store = {
  mode() { return dbMode; },
  async getDefaults(tenantId) {
    if (dbMode === 'mongo') return DefaultPeriod.find({ tenantId }).sort({ periodNumber: 1 }).lean();
    return mem.defaults.filter((d) => d.tenantId === tenantId).sort((a,b)=>a.periodNumber-b.periodNumber);
  },
  async upsertDefault(tenantId, periodNumber, patch) {
    if (dbMode === 'mongo') return DefaultPeriod.findOneAndUpdate({ tenantId, periodNumber }, { $set: { tenantId, periodNumber, ...patch } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    const v = { tenantId, periodNumber, ...mem.defaults.find(d=>d.tenantId===tenantId&&d.periodNumber===periodNumber), ...patch };
    upsert(mem.defaults, (d)=>d.tenantId===tenantId&&d.periodNumber===periodNumber, v); return v;
  },
  async bulkSetDefaults(tenantId, defaults) {
    if (dbMode === 'mongo') {
      const ops = defaults.map((d) => ({ updateOne: { filter: { tenantId, periodNumber: d.periodNumber }, update: { $set: { tenantId, ...d } }, upsert: true } }));
      if (ops.length) await DefaultPeriod.bulkWrite(ops);
      return this.getDefaults(tenantId);
    }
    mem.defaults = mem.defaults.filter((d)=>d.tenantId!==tenantId).concat(defaults.map((d)=>({tenantId,...d})));
    return this.getDefaults(tenantId);
  },
  async getOverrides(tenantId) {
    if (dbMode === 'mongo') return DayOverride.find({ tenantId }).sort({ dayOfWeek: 1, periodNumber: 1 }).lean();
    return mem.overrides.filter((d) => d.tenantId === tenantId).sort((a,b)=>a.dayOfWeek-b.dayOfWeek||a.periodNumber-b.periodNumber);
  },
  async upsertOverride(tenantId, dayOfWeek, periodNumber, patch) {
    if (dbMode === 'mongo') return DayOverride.findOneAndUpdate({ tenantId, dayOfWeek, periodNumber }, { $set: { tenantId, dayOfWeek, periodNumber, ...patch } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    const v = { tenantId, dayOfWeek, periodNumber, ...mem.overrides.find(d=>d.tenantId===tenantId&&d.dayOfWeek===dayOfWeek&&d.periodNumber===periodNumber), ...patch };
    upsert(mem.overrides,(d)=>d.tenantId===tenantId&&d.dayOfWeek===dayOfWeek&&d.periodNumber===periodNumber,v); return v;
  },
  async deleteOverride(tenantId, dayOfWeek, periodNumber) {
    if (dbMode === 'mongo') await DayOverride.deleteOne({ tenantId, dayOfWeek, periodNumber }); else mem.overrides = mem.overrides.filter((d)=>!(d.tenantId===tenantId&&d.dayOfWeek===dayOfWeek&&d.periodNumber===periodNumber));
  },
  async bulkSetOverrides(tenantId, overrides) {
    if (dbMode === 'mongo') {
      const ops = overrides.map((o) => ({ updateOne: { filter: { tenantId, dayOfWeek: o.dayOfWeek, periodNumber: o.periodNumber }, update: { $set: { tenantId, ...o } }, upsert: true } }));
      if (ops.length) await DayOverride.bulkWrite(ops);
      return this.getOverrides(tenantId);
    }
    for (const o of overrides) await this.upsertOverride(tenantId, o.dayOfWeek, o.periodNumber, o);
    return this.getOverrides(tenantId);
  },
  async getIntegration(tenantId, provider) {
    if (dbMode === 'mongo') return AiIntegration.findOne({ tenantId, provider }).lean();
    return mem.integrations.find((i)=>i.tenantId===tenantId&&i.provider===provider) || null;
  },
  async saveIntegration(tenantId, provider, data) {
    if (dbMode === 'mongo') return AiIntegration.findOneAndUpdate({ tenantId, provider }, { $set: { tenantId, provider, ...data } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    const v = { tenantId, provider, ...(mem.integrations.find(i=>i.tenantId===tenantId&&i.provider===provider)||{}), ...data, updatedAt:new Date().toISOString() };
    upsert(mem.integrations,(i)=>i.tenantId===tenantId&&i.provider===provider,v); return v;
  },
  async upsertUser(user) {
    const existing = await this.getUserByProvider(user.provider, user.providerId);
    const tenantId = existing?.tenantId && existing.tenantId !== 'default-tenant' ? existing.tenantId : user.tenantId;
<<<<<<< HEAD
    const incoming = { ...user, role: existing?.role || user.role || 'user', tenantId };
=======
    const incoming = { ...user, tenantId };
>>>>>>> origin/main
    if (dbMode === 'mongo') {
      const saved = await User.findOneAndUpdate({ provider: incoming.provider, providerId: incoming.providerId }, { $set: incoming }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
      if (!saved.tenantId || saved.tenantId === 'default-tenant') return this.setUserTenantId(String(saved._id));
      return saved;
    }
    const v = { ...existing, ...incoming };
    upsert(mem.users,(u)=>u.provider===user.provider&&u.providerId===user.providerId,v);
    if (!v.tenantId || v.tenantId === 'default-tenant') return this.setUserTenantId(String(v._id));
    return v;
  },
  async getUserById(id) {
    if (!id) return null;
    if (dbMode === 'mongo') {
      try { return User.findById(id).lean(); } catch { return User.findOne({ _id: String(id) }).lean(); }
    }
    return mem.users.find((u) => String(u._id) === String(id)) || null;
  },
<<<<<<< HEAD
  async setUserRole(id, role) {
    if (dbMode === 'mongo') return User.findByIdAndUpdate(id, { $set: { role } }, { new: true }).lean();
    const user = mem.users.find((item) => String(item._id) === String(id));
    if (user) user.role = role;
    return user || null;
  },
=======
>>>>>>> origin/main
  async setUserTenantId(id) {
    const tenantId = `tenant-${String(id)}`;
    if (dbMode === 'mongo') return User.findByIdAndUpdate(id, { $set: { tenantId } }, { new: true }).lean();
    const u = mem.users.find((x) => String(x._id) === String(id));
    if (u) u.tenantId = tenantId;
    return u || null;
  },
  async getUserByProvider(provider, providerId) {
    if (dbMode === 'mongo') return User.findOne({ provider, providerId }).lean();
    return mem.users.find((u) => u.provider === provider && u.providerId === providerId) || null;
  },
  async getUserByEmail(email) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) return null;
    if (dbMode === 'mongo') return User.findOne({ email: normalized }).lean();
    return mem.users.find((u) => String(u.email || '').toLowerCase() === normalized) || null;
  },
  async createLocalUser(user) {
    if (dbMode === 'mongo') {
      try {
        const saved = await User.create(user).then((d) => d.toObject());
        return this.setUserTenantId(String(saved._id));
      }
      catch (e) { if (e?.code === 11000) return null; throw e; }
    }
    const normalized = String(user.email || '').toLowerCase();
    if (mem.users.some((u) => String(u.email || '').toLowerCase() === normalized)) return null;
    const record = { _id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`, ...user };
    mem.users.push(record);
    return this.setUserTenantId(record._id);
  },
  async listTimetables(tenantId) {
    if (dbMode === 'mongo') return Timetable.find({ tenantId }).sort({ updatedAt: -1 }).lean();
    return mem.timetables.filter((t) => t.tenantId === tenantId).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  },
  async getTimetable(tenantId, id) {
    if (dbMode === 'mongo') return Timetable.findOne({ tenantId, _id: id }).lean().catch(() => null);
    return mem.timetables.find((t) => t.tenantId === tenantId && String(t._id) === String(id)) || null;
  },
  async saveTimetable(record) {
    if (dbMode === 'mongo') {
      const id = record._id || new mongoose.Types.ObjectId();
      const doc = await Timetable.findOneAndUpdate(
        { tenantId: record.tenantId, _id: id },
        { $set: { ...record, _id: id, updatedAt: new Date() } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
      return doc;
    }
    const id = String(record._id || `tt-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const now = new Date().toISOString();
    const value = { ...record, _id: id, updatedAt: now, createdAt: record.createdAt || now };
    upsert(mem.timetables, (t) => String(t._id) === id, value);
    return value;
  },
  async deleteTimetable(tenantId, id) {
    if (dbMode === 'mongo') {
      const result = await Timetable.deleteOne({ tenantId, _id: id });
      return result.deletedCount > 0;
    }
    const before = mem.timetables.length;
    mem.timetables = mem.timetables.filter((t) => !(t.tenantId === tenantId && String(t._id) === String(id)));
    return mem.timetables.length < before;
  },
  async deleteVersionsForTimetable(tenantId, timetableId) {
    if (dbMode === 'mongo') {
      const result = await TimetableVersion.deleteMany({ tenantId, timetableId: String(timetableId) });
      return result.deletedCount || 0;
    }
    const before = mem.versions.length;
    mem.versions = mem.versions.filter((v) => !(v.tenantId === tenantId && String(v.timetableId) === String(timetableId)));
    return before - mem.versions.length;
  },
  async listSubjects(tenantId) {
    if (dbMode === 'mongo') return Subject.find({ tenantId }).sort({ createdAt: 1 }).lean();
    return mem.subjects.filter((s) => s.tenantId === tenantId);
  },
  async getSubject(tenantId, id) {
    if (dbMode === 'mongo') return Subject.findOne({ tenantId, _id: id }).lean().catch(() => null);
    return mem.subjects.find((s) => s.tenantId === tenantId && String(s._id) === String(id)) || null;
  },
  async saveSubject(tenantId, data) {
    if (dbMode === 'mongo') {
      const id = data._id || `subj-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      return Subject.findOneAndUpdate({ tenantId, _id: id }, { $set: { tenantId, ...data, _id: id } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    }
    const id = String(data._id || `subj-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const value = { ...data, _id: id, tenantId, updatedAt: new Date().toISOString() };
    upsert(mem.subjects, (s) => String(s._id) === id, value);
    return value;
  },
  async deleteSubject(tenantId, id) {
    if (dbMode === 'mongo') return (await Subject.deleteOne({ tenantId, _id: id })).deletedCount > 0;
    const before = mem.subjects.length;
    mem.subjects = mem.subjects.filter((s) => !(s.tenantId === tenantId && String(s._id) === String(id)));
    return mem.subjects.length < before;
  },
  async listTeachers(tenantId) {
    if (dbMode === 'mongo') return Teacher.find({ tenantId }).sort({ fullName: 1 }).lean();
    return mem.teachers.filter((t) => t.tenantId === tenantId);
  },
  async getTeacher(tenantId, id) {
    if (dbMode === 'mongo') return Teacher.findOne({ tenantId, _id: id }).lean().catch(() => null);
    return mem.teachers.find((t) => t.tenantId === tenantId && String(t._id) === String(id)) || null;
  },
  async saveTeacher(tenantId, data) {
    if (dbMode === 'mongo') {
      const id = data._id || `tchr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      return Teacher.findOneAndUpdate({ tenantId, _id: id }, { $set: { tenantId, ...data, _id: id } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    }
    const id = String(data._id || `tchr-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    const value = { ...data, _id: id, tenantId, updatedAt: new Date().toISOString() };
    upsert(mem.teachers, (t) => String(t._id) === id, value);
    return value;
  },
  async listQualifications(tenantId) {
    if (dbMode === 'mongo') return TeacherSubjectQualification.find({ tenantId }).lean();
    return mem.qualifications.filter((q) => q.tenantId === tenantId);
  },
  async setTeacherQualifications(tenantId, teacherId, entries) {
    const clean = [];
    const seen = new Set();
    for (const e of entries || []) {
      const subjectId = String(e.subjectId || e);
      if (!subjectId || seen.has(subjectId)) continue;
      seen.add(subjectId);
      clean.push({ _id: e._id || `qual-${Date.now()}-${seen.size}-${Math.random().toString(36).slice(2, 8)}`, tenantId, teacherId: String(teacherId), subjectId, qualificationLevel: String(e.qualificationLevel || ''), status: e.status === 'inactive' ? 'inactive' : 'active', notes: String(e.notes || '') });
    }
    if (dbMode === 'mongo') {
      await TeacherSubjectQualification.deleteMany({ tenantId, teacherId });
      if (clean.length) await TeacherSubjectQualification.insertMany(clean);
      return this.listQualifications(tenantId);
    }
    mem.qualifications = mem.qualifications.filter((q) => !(q.tenantId === tenantId && String(q.teacherId) === String(teacherId)));
    mem.qualifications.push(...clean.map((q, i) => ({ ...q, _id: `qual-${Date.now()}-${i}-${Math.random().toString(36).slice(2)}` })));
    return this.listQualifications(tenantId);
  },
  async listRequirements(tenantId) {
    if (dbMode === 'mongo') return ClassSubjectRequirement.find({ tenantId }).lean();
    return mem.requirements.filter((r) => r.tenantId === tenantId);
  },
  async setClassRequirements(tenantId, classId, entries) {
    const clean = [];
    const seen = new Set();
    for (const e of entries || []) {
      const subjectId = String(e.subjectId || '');
      if (!subjectId || seen.has(subjectId)) continue;
      seen.add(subjectId);
      clean.push({ _id: e._id || `req-${Date.now()}-${seen.size}-${Math.random().toString(36).slice(2, 8)}`, tenantId, classId: String(classId), subjectId, requiredPeriodsPerWeek: Math.max(0, Math.floor(Number(e.requiredPeriodsPerWeek) || 0)), preferredPeriodsPerWeek: e.preferredPeriodsPerWeek == null ? null : Math.max(0, Math.floor(Number(e.preferredPeriodsPerWeek) || 0)), isRequired: e.isRequired !== false });
    }
    if (dbMode === 'mongo') {
      await ClassSubjectRequirement.deleteMany({ tenantId, classId });
      if (clean.length) await ClassSubjectRequirement.insertMany(clean);
      return this.listRequirements(tenantId);
    }
    mem.requirements = mem.requirements.filter((r) => !(r.tenantId === tenantId && String(r.classId) === String(classId)));
    mem.requirements.push(...clean.map((r, i) => ({ ...r, _id: `req-${Date.now()}-${i}-${Math.random().toString(36).slice(2)}` })));
    return this.listRequirements(tenantId);
  },
  async subjectUsage(tenantId, subjectId) {
    const sid = String(subjectId);
    const timetables = await this.listTimetables(tenantId);
    const qualifications = await this.listQualifications(tenantId);
    const requirements = await this.listRequirements(tenantId);
    const activities = timetables.flatMap((t) => (t.activities || []).filter((a) => String(a.subjectId) === sid));
    const occurrences = timetables.flatMap((t) => (t.occurrences || []).filter((o) => String(o.subjectId) === sid));
    return {
      activities: activities.length,
      occurrences: occurrences.length,
      qualifications: qualifications.filter((q) => String(q.subjectId) === sid).length,
      requirements: requirements.filter((r) => String(r.subjectId) === sid).length,
    };
  },
  async ensureWorkspace(tenantId) {
    let tt = (await this.listTimetables(tenantId))[0];
    if (!tt) {
      const base = createTimetable(tenantId, { name: 'School Timetable', academicPeriod: 'Academic Year 2026' });
      base.days = [
        { id: 'day-1', dayOfWeek: 1, label: 'Monday', enabled: true },
        { id: 'day-2', dayOfWeek: 2, label: 'Tuesday', enabled: true },
        { id: 'day-3', dayOfWeek: 3, label: 'Wednesday', enabled: true },
        { id: 'day-4', dayOfWeek: 4, label: 'Thursday', enabled: true },
        { id: 'day-5', dayOfWeek: 5, label: 'Friday', enabled: true },
      ];
      base.periods = Array.from({ length: 10 }, (_, i) => ({ id: `p${i + 1}`, name: `Period ${i + 1}`, startTime: '', endTime: '', durationMinutes: 40, enabled: true, order: i }));
      base.breaks = [
        { id: 'brk-morning', title: 'Morning Break', afterPeriodId: 'p3', startTime: '', endTime: '', durationMinutes: 20, autoAdjust: true },
        { id: 'brk-lunch', title: 'Lunch Break', afterPeriodId: 'p7', startTime: '', endTime: '', durationMinutes: 40, autoAdjust: true },
      ];
      base.classes = [
        { id: 'cls-l4swd', name: 'L4SWD', code: 'L4SWD', curriculumId: null, status: 'active' },
        { id: 'cls-l3swd', name: 'L3SWD', code: 'L3SWD', curriculumId: null, status: 'active' },
      ];
      tt = calculateTimes(base).timetable;
      tt = await this.saveTimetable(tt);
    }
    return tt;
  },
  async getWorkspace(tenantId) {
    const tt = await this.ensureWorkspace(tenantId);
    const [subjects, teachers, qualifications, requirements] = await Promise.all([
      this.listSubjects(tenantId), this.listTeachers(tenantId), this.listQualifications(tenantId), this.listRequirements(tenantId),
    ]);
    return normalizeWorkspace({ ...tt, subjects, teachers, qualifications, requirements });
  },
  async saveWorkspace(tenantId, patch, expectedVersion) {
    const current = await this.ensureWorkspace(tenantId);
    const { subjects, teachers, qualifications, requirements, ...timetableFields } = patch || {};
    const nextVersion = Number(current.version || 1) + 1;
    const next = { ...current, ...timetableFields, _id: current._id, tenantId, version: nextVersion };
    const calculated = calculateTimes(next).timetable;
    if (dbMode === 'mongo') {
      const filter = { tenantId, _id: current._id };
      if (expectedVersion != null) filter.version = Number(expectedVersion);
      const saved = await Timetable.findOneAndUpdate(filter, { $set: { ...calculated, updatedAt: new Date() } }, { new: true }).lean();
      if (!saved) return { conflict: true, current };
      return { conflict: false, workspace: await this.getWorkspace(tenantId), saved };
    }
    if (expectedVersion != null && Number(current.version) !== Number(expectedVersion)) return { conflict: true, current };
    const saved = await this.saveTimetable(calculated);
    return { conflict: false, workspace: await this.getWorkspace(tenantId), saved };
  },
  async addAudit(entry) {
    if (dbMode === 'mongo') return (await AiActionAuditLog.create(entry)).toObject();
    const v = { id: String(mem.audit.length+1), createdAt: new Date().toISOString(), ...entry }; mem.audit.push(v); return v;
  },
  async listAudit(tenantId) {
    if (dbMode === 'mongo') return AiActionAuditLog.find({ tenantId }).sort({ createdAt: -1 }).limit(20).lean();
    return mem.audit.filter(a=>a.tenantId===tenantId).slice(-20).reverse();
  },
  async hitUsage(tenantId, userId, limit) {
    const windowStart = new Date(Math.floor(Date.now()/60000)*60000);
    if (dbMode === 'mongo') {
      const doc = await AiUsageBucket.findOneAndUpdate({ tenantId, userId, windowStart }, { $inc: { requestCount: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
      return { allowed: doc.requestCount <= limit, requestCount: doc.requestCount, limit, windowStart };
    }
    const existing = mem.usage.find(u=>u.tenantId===tenantId&&u.userId===userId&&String(u.windowStart)===String(windowStart));
    if (existing) existing.requestCount += 1; else mem.usage.push({ tenantId,userId,windowStart,requestCount:1,toolCalls:0 });
    const doc = mem.usage.find(u=>u.tenantId===tenantId&&u.userId===userId&&String(u.windowStart)===String(windowStart));
    return { allowed: doc.requestCount <= limit, requestCount: doc.requestCount, limit, windowStart };
  },
  async listVersions(tenantId, timetableId = null) {
    const filter = timetableId ? { tenantId, timetableId: String(timetableId) } : { tenantId };
    if (dbMode === 'mongo') return TimetableVersion.find(filter).sort({ publishedAt: -1 }).lean();
    return mem.versions.filter((v) => v.tenantId === tenantId && (!timetableId || String(v.timetableId) === String(timetableId)))
      .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
  },
  async getVersion(tenantId, id) {
    if (dbMode === 'mongo') return TimetableVersion.findOne({ tenantId, _id: id }).lean().catch(() => null);
    return mem.versions.find((v) => v.tenantId === tenantId && String(v._id) === String(id)) || null;
  },
  async getVersionByNumber(tenantId, timetableId, version) {
    if (dbMode === 'mongo') return TimetableVersion.findOne({ tenantId, timetableId: String(timetableId), version: Number(version) }).lean();
    return mem.versions.find((v) => v.tenantId === tenantId && String(v.timetableId) === String(timetableId) && Number(v.version) === Number(version)) || null;
  },
  async saveVersion(record) {
    if (dbMode === 'mongo') return TimetableVersion.create(record).then((d) => d.toObject());
    const value = { ...record, _id: record._id || `ver-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, createdAt: new Date().toISOString() };
    if (mem.versions.some((v) => String(v._id) === String(value._id))) return null;
    mem.versions.push(value);
    return value;
  },
  async getBellState(tenantId) {
    const empty = {
      tenantId,
      active: { timetableId: null, versionId: null, version: null, name: '', checksum: '', activatedAt: null, activatedBy: null },
      device: { deviceId: 'SIM-ESP32-01', firmwareVersion: '0.1.0-dev', lastSyncChecksum: '', lastSyncVersion: null, lastSyncAt: null, pendingChecksum: '', pendingVersion: null, status: 'synced', rtcSync: true, retryCount: 0, lastError: '', deviceKey: '', endpointUrl: '', endpointEnabled: false, lastPollAt: null, lastPushAt: null, lastPushStatus: '', relayState: 'unknown', wifi: 'unknown' },
      masterEnabled: true,
      rules: { mutedEvents: [] },
      command: { id: '', action: 'none', durationMs: 0, issuedAt: null, issuedBy: '', expiresAt: null, status: 'none', ackAt: null, lastError: '' },
    };
    const merge = (doc) => doc ? {
      ...empty, ...doc,
      active: { ...empty.active, ...doc.active },
      device: { ...empty.device, ...doc.device },
      rules: { ...empty.rules, ...doc.rules },
      command: { ...empty.command, ...doc.command },
    } : empty;
    if (dbMode === 'mongo') return merge(await BellState.findOne({ tenantId }).lean());
    return merge(mem.bellStates.find((b) => b.tenantId === tenantId));
  },
  async saveBellState(tenantId, patch) {
    const current = await this.getBellState(tenantId);
    const value = {
      ...current,
      tenantId,
      active: { ...current.active, ...(patch.active || {}) },
      device: { ...current.device, ...(patch.device || {}) },
      rules: { ...current.rules, ...(patch.rules || {}) },
      command: { ...current.command, ...(patch.command || {}) },
      masterEnabled: patch.masterEnabled === undefined ? current.masterEnabled : !!patch.masterEnabled,
      updatedAt: new Date().toISOString(),
    };
    if (dbMode === 'mongo') return BellState.findOneAndUpdate({ tenantId }, { $set: value }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    upsert(mem.bellStates, (b) => b.tenantId === tenantId, value);
    return value;
  },
  async findTenantByDeviceKey(deviceKey) {
    if (!deviceKey) return null;
    if (dbMode === 'mongo') {
      const doc = await BellState.findOne({ 'device.deviceKey': deviceKey }).lean();
      return doc?.tenantId || null;
    }
    return mem.bellStates.find((b) => b.device?.deviceKey === deviceKey)?.tenantId || null;
  },
  async recordAudit(entry) {
    const value = { actor: 'system', actorId: '', entityType: '', entityId: '', before: null, after: null, detail: {}, ...entry, createdAt: new Date().toISOString() };
    if (dbMode === 'mongo') return AuditEvent.create({ ...value, createdAt: new Date(value.createdAt) }).then((d) => d.toObject());
    mem.auditEvents.push(value);
    return value;
  },
  async listAuditEvents(tenantId, filter = {}, limit = 100) {
    if (dbMode === 'mongo') return AuditEvent.find({ tenantId, ...filter }).sort({ createdAt: -1 }).limit(limit).lean();
    return mem.auditEvents.filter((a) => a.tenantId === tenantId
      && (!filter.entityType || a.entityType === filter.entityType)
      && (!filter.entityId || a.entityId === filter.entityId)
      && (!filter.action || a.action === filter.action))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, limit);
  },
  async getIdempotency(tenantId, userId, key) {
    const k = `${tenantId}:${userId}:${key}`;
    if (dbMode === 'mongo') return IdempotencyKey.findOne({ key: k }).lean();
    return mem.idempotency.find((r) => r.key === k) || null;
  },
  async setIdempotency(tenantId, userId, key, result, status = 200, operationId = '') {
    const k = `${tenantId}:${userId}:${key}`;
    const record = { key: k, tenantId, userId, operationId, status, result, createdAt: new Date().toISOString() };
    if (dbMode === 'mongo') {
      await IdempotencyKey.updateOne({ key: k }, { $setOnInsert: { ...record, createdAt: new Date(record.createdAt) } }, { upsert: true });
      return IdempotencyKey.findOne({ key: k }).lean();
    }
    upsert(mem.idempotency, (r) => r.key === k, record);
    return record;
  },
  async getOnboardingProgress(tenantId, userId) {
    const empty = {
      tenantId,
      userId: String(userId),
      version: 1,
      status: 'welcome',
      section: '',
      stepKey: '',
      completedSteps: [],
      skippedSteps: [],
      verification: {},
      createdRecords: { timetableIds: [], classIds: [], subjectIds: [], teacherIds: [], roomIds: [] },
      welcomeAccepted: false,
      welcomeDismissed: false,
      startedAt: null,
      lastActivityAt: null,
      completedAt: null,
      skippedAt: null,
    };
    const merge = (doc) => doc ? {
      ...empty, ...doc,
      completedSteps: Array.isArray(doc.completedSteps) ? doc.completedSteps : [],
      skippedSteps: Array.isArray(doc.skippedSteps) ? doc.skippedSteps : [],
      verification: doc.verification && typeof doc.verification === 'object' ? doc.verification : {},
      createdRecords: { ...empty.createdRecords, ...(doc.createdRecords || {}) },
    } : empty;
    if (dbMode === 'mongo') return merge(await OnboardingProgress.findOne({ tenantId, userId: String(userId) }).lean());
    return merge(mem.onboarding.find((p) => p.tenantId === tenantId && String(p.userId) === String(userId)));
  },
  async saveOnboardingProgress(tenantId, userId, patch) {
    const current = await this.getOnboardingProgress(tenantId, userId);
    const created = { ...current.createdRecords, ...(patch.createdRecords || {}) };
    for (const k of Object.keys(created)) if (!Array.isArray(created[k])) created[k] = [];
    const value = {
      ...current,
      ...patch,
      tenantId,
      userId: String(userId),
      completedSteps: Array.isArray(patch.completedSteps) ? patch.completedSteps : current.completedSteps,
      skippedSteps: Array.isArray(patch.skippedSteps) ? patch.skippedSteps : current.skippedSteps,
      verification: patch.verification && typeof patch.verification === 'object' ? patch.verification : current.verification,
      createdRecords: created,
      lastActivityAt: new Date().toISOString(),
    };
    if (dbMode === 'mongo') {
      return OnboardingProgress.findOneAndUpdate(
        { tenantId, userId: String(userId) },
        { $set: value },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
    }
    upsert(mem.onboarding, (p) => p.tenantId === tenantId && String(p.userId) === String(userId), value);
    return value;
  },
  async deleteOnboardingProgress(tenantId, userId) {
    if (dbMode === 'mongo') return (await OnboardingProgress.deleteOne({ tenantId, userId: String(userId) })).deletedCount > 0;
    const before = mem.onboarding.length;
    mem.onboarding = mem.onboarding.filter((p) => !(p.tenantId === tenantId && String(p.userId) === String(userId)));
    return mem.onboarding.length < before;
  },
  async createAuthSession(record) {
    const value = { revokedAt: null, familyRevokedAt: null, replacedBy: '', lastUsedAt: null, ...record, createdAt: new Date().toISOString() };
    if (dbMode === 'mongo') return AuthSession.create({ ...value, createdAt: new Date(value.createdAt) }).then((d) => d.toObject());
    const doc = { _id: `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, ...value };
    mem.authSessions.push(doc);
    return { ...doc };
  },
  async getAuthSession(id) {
    if (!id) return null;
    if (dbMode === 'mongo') {
      try { return AuthSession.findById(id).lean(); } catch { return AuthSession.findOne({ _id: String(id) }).lean(); }
    }
    return mem.authSessions.find((s) => String(s._id) === String(id)) || null;
  },
  async getAuthSessionByHash(tokenHash) {
    if (!tokenHash) return null;
    if (dbMode === 'mongo') return AuthSession.findOne({ tokenHash }).lean();
    return mem.authSessions.find((s) => s.tokenHash === tokenHash) || null;
  },
  async listAuthSessions(userId) {
    if (dbMode === 'mongo') return AuthSession.find({ userId, revokedAt: null, familyRevokedAt: null }).sort({ createdAt: -1 }).lean();
    return mem.authSessions.filter((s) => String(s.userId) === String(userId) && !s.revokedAt && !s.familyRevokedAt)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },
  async markAuthSessionRotated(id, replacedBy) {
    const now = new Date().toISOString();
    if (dbMode === 'mongo') {
      const res = await AuthSession.updateOne({ _id: id, revokedAt: null, familyRevokedAt: null }, { $set: { revokedAt: new Date(now), replacedBy, lastUsedAt: new Date(now) } });
      return res.modifiedCount === 1;
    }
    const s = mem.authSessions.find((x) => String(x._id) === String(id));
    if (!s || s.revokedAt || s.familyRevokedAt) return false;
    s.revokedAt = now;
    s.replacedBy = replacedBy;
    s.lastUsedAt = now;
    return true;
  },
  async revokeAuthSession(id) {
    const now = new Date().toISOString();
    if (dbMode === 'mongo') return AuthSession.updateOne({ _id: id }, { $set: { revokedAt: new Date(now) } });
    const s = mem.authSessions.find((x) => String(x._id) === String(id));
    if (s) s.revokedAt = now;
    return { modifiedCount: s ? 1 : 0 };
  },
  async revokeAuthSessionFamily(familyId) {
    const now = new Date().toISOString();
    if (dbMode === 'mongo') return AuthSession.updateMany({ familyId, familyRevokedAt: null }, { $set: { familyRevokedAt: new Date(now), revokedAt: new Date(now) } });
    for (const s of mem.authSessions) if (s.familyId === familyId && !s.familyRevokedAt) { s.familyRevokedAt = now; s.revokedAt = now; }
    return { modifiedCount: 1 };
  },
};
