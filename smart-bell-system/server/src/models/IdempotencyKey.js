import mongoose from 'mongoose';

const IdempotencyKeySchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  tenantId: { type: String, required: true },
  userId: { type: String, required: true },
  operationId: { type: String, default: '' },
  status: { type: Number, default: 200 },
  result: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });

IdempotencyKeySchema.index({ tenantId: 1, userId: 1, createdAt: -1 });

export const IdempotencyKey = mongoose.model('IdempotencyKey', IdempotencyKeySchema);
