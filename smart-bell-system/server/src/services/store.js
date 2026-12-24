import mongoose from 'mongoose';
import { dbMode } from '../config/db.js';
import { DefaultPeriod, DayOverride } from '../models/Schedule.js';
import { AiIntegration } from '../models/AiIntegration.js';
import { AiUsageBucket, AiActionAuditLog } from '../models/AiAudit.js';
import { User } from '../models/User.js';
import { Timetable } from '../models/Timetable.js';

const mem = {
  defaults: [],
  overrides: [],
  integrations: [],
  users: [],
  usage: [],
  audit: [],
  timetables: [],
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
    if (dbMode === 'mongo') return User.findOneAndUpdate({ provider: user.provider, providerId: user.providerId }, { $set: user }, { upsert: true, new: true, setDefaultsOnInsert: true }).lean();
    const v = { ...mem.users.find(u=>u.provider===user.provider&&u.providerId===user.providerId), ...user };
    upsert(mem.users,(u)=>u.provider===user.provider&&u.providerId===user.providerId,v); return v;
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
      try { return await User.create(user).then((d) => d.toObject()); }
      catch (e) { if (e?.code === 11000) return null; throw e; }
    }
    const normalized = String(user.email || '').toLowerCase();
    if (mem.users.some((u) => String(u.email || '').toLowerCase() === normalized)) return null;
    const record = { _id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`, ...user };
    mem.users.push(record);
    return record;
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
};
