import mongoose from 'mongoose';

const BellStateSchema = new mongoose.Schema({
  tenantId: { type: String, required: true, unique: true },
  active: {
    timetableId: { type: String, default: null },
    versionId: { type: String, default: null },
    version: { type: Number, default: null },
    name: { type: String, default: '' },
    checksum: { type: String, default: '' },
    activatedAt: { type: Date, default: null },
    activatedBy: { type: String, default: null },
  },
  device: {
    deviceId: { type: String, default: 'SIM-ESP32-01' },
    firmwareVersion: { type: String, default: '0.1.0-dev' },
    lastSyncChecksum: { type: String, default: '' },
    lastSyncVersion: { type: Number, default: null },
    lastSyncAt: { type: Date, default: null },
    pendingChecksum: { type: String, default: '' },
    pendingVersion: { type: Number, default: null },
    status: { type: String, enum: ['synced', 'pending', 'offline', 'failed'], default: 'synced' },
    rtcSync: { type: Boolean, default: true },
    retryCount: { type: Number, default: 0 },
    lastError: { type: String, default: '' },
  },
}, { timestamps: true });

export const BellState = mongoose.model('BellState', BellStateSchema);
