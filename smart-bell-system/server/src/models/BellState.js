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
    deviceKey: { type: String, default: '' },
    endpointUrl: { type: String, default: '' },
    endpointEnabled: { type: Boolean, default: false },
    lastPollAt: { type: Date, default: null },
    lastPushAt: { type: Date, default: null },
    lastPushStatus: { type: String, default: '' },
    relayState: { type: String, enum: ['unknown', 'on', 'off'], default: 'unknown' },
    wifi: { type: String, default: 'unknown' },
  },
  masterEnabled: { type: Boolean, default: true },
  rules: {
    mutedEvents: { type: [String], default: [] },
  },
  command: {
    id: { type: String, default: '' },
    action: { type: String, enum: ['none', 'ring', 'on', 'off', 'stop'], default: 'none' },
    durationMs: { type: Number, default: 0 },
    issuedAt: { type: Date, default: null },
    issuedBy: { type: String, default: '' },
    expiresAt: { type: Date, default: null },
    status: { type: String, enum: ['none', 'pending', 'dispatched', 'delivered', 'failed', 'expired'], default: 'none' },
    ackAt: { type: Date, default: null },
    lastError: { type: String, default: '' },
  },
}, { timestamps: true });

export const BellState = mongoose.model('BellState', BellStateSchema);
