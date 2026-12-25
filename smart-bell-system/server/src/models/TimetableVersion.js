import mongoose from 'mongoose';

const TimetableVersionSchema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  timetableId: { type: String, required: true },
  version: { type: Number, required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  academicPeriod: { type: String, default: '' },
  mode: { type: String, default: 'regular' },
  status: { type: String, default: 'published', immutable: true },
  checksum: { type: String, required: true },
  bellEvents: { type: mongoose.Schema.Types.Mixed, default: {} },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  publishedAt: { type: Date, required: true },
  publishedBy: { type: String, required: true },
  restorationOf: { type: Number, default: null },
}, { timestamps: true, versionKey: false });

TimetableVersionSchema.index({ tenantId: 1, timetableId: 1, version: 1 }, { unique: true });
TimetableVersionSchema.index({ tenantId: 1, publishedAt: -1 });

export const TimetableVersion = mongoose.model('TimetableVersion', TimetableVersionSchema);
