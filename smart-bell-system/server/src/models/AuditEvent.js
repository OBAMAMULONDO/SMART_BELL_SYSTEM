import mongoose from 'mongoose';

const AuditEventSchema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  actor: { type: String, default: 'system' },
  actorId: { type: String, default: '' },
  action: { type: String, required: true },
  entityType: { type: String, default: '' },
  entityId: { type: String, default: '' },
  before: { type: mongoose.Schema.Types.Mixed, default: null },
  after: { type: mongoose.Schema.Types.Mixed, default: null },
  detail: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });

AuditEventSchema.index({ tenantId: 1, createdAt: -1 });
AuditEventSchema.index({ tenantId: 1, entityType: 1, entityId: 1, createdAt: -1 });

export const AuditEvent = mongoose.model('AuditEvent', AuditEventSchema);
