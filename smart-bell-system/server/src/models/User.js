import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  provider: { type: String, required: true },
  providerId: { type: String, required: true },
  email: { type: String, default: '', lowercase: true, trim: true },
  name: { type: String, default: '' },
  role: { type: String, default: 'admin' },
  tenantId: { type: String, default: 'default-tenant' },
  passwordHash: { type: String, default: '' },
  passwordSalt: { type: String, default: '' },
}, { timestamps: true });
UserSchema.index({ provider: 1, providerId: 1 }, { unique: true });
UserSchema.index({ email: 1 }, { unique: true, sparse: true });

export const User = mongoose.model('User', UserSchema);
