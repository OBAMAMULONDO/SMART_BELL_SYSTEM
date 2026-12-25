import mongoose from 'mongoose';

const AuthSessionSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  tenantId: { type: String, required: true },
  familyId: { type: String, required: true },
  tokenHash: { type: String, required: true, unique: true },
  replacedBy: { type: String, default: '' },
  revokedAt: { type: Date, default: null },
  familyRevokedAt: { type: Date, default: null },
  idleExpiresAt: { type: Date, required: true },
  absoluteExpiresAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  lastUsedAt: { type: Date, default: null },
  userAgent: { type: String, default: '' },
  ip: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
}, { timestamps: true });

AuthSessionSchema.index({ userId: 1, createdAt: -1 });
AuthSessionSchema.index({ familyId: 1 });

export const AuthSession = mongoose.model('AuthSession', AuthSessionSchema);
