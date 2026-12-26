import mongoose from 'mongoose';

const AiUsageBucketSchema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  userId: { type: String, required: true },
  windowStart: { type: Date, required: true },
  requestCount: { type: Number, default: 0 },
  toolCalls: { type: Number, default: 0 },
}, { timestamps: true });
AiUsageBucketSchema.index({ tenantId: 1, userId: 1, windowStart: 1 }, { unique: true });

const AiActionAuditLogSchema = new mongoose.Schema({
  tenantId: { type: String, required: true, index: true },
  userId: { type: String, required: true },
  toolName: { type: String, required: true },
  payloadHash: { type: String, default: '' },
  status: { type: String, default: 'draft' },
  detail: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

export const AiUsageBucket = mongoose.model('AiUsageBucket', AiUsageBucketSchema);
export const AiActionAuditLog = mongoose.model('AiActionAuditLog', AiActionAuditLogSchema);
