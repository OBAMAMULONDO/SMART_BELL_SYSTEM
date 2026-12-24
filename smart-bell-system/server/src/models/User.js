import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  provider: { type: String, required: true },
  providerId: { type: String, required: true },
  email: { type: String, default: '' },
  name: { type: String, default: '' },
  role: { type: String, default: 'admin' },
  tenantId: { type: String, default: 'default-tenant' },
}, { timestamps: true });
UserSchema.index({ provider: 1, providerId: 1 }, { unique: true });

export const User = mongoose.model('User', UserSchema);
