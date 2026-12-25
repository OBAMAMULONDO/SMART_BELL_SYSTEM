import mongoose from 'mongoose';

const AiIntegrationSchema = new mongoose.Schema({
  tenantId: { type: String, required: true, index: true },
  provider: { type: String, required: true },
  encryptedKey: { type: String, required: true },
  iv: { type: String, required: true },
  authTag: { type: String, required: true },
  keyHint: { type: String, required: true },
  isEnabled: { type: Boolean, default: true },
  updatedBy: { type: String, default: '' },
}, { timestamps: true });
AiIntegrationSchema.index({ tenantId: 1, provider: 1 }, { unique: true });

export const AiIntegration = mongoose.model('AiIntegration', AiIntegrationSchema);
