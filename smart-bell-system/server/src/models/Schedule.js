import mongoose from 'mongoose';

const DefaultPeriodSchema = new mongoose.Schema({
  tenantId: { type: String, required: true, index: true },
  periodNumber: { type: Number, required: true },
  label: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  ringStart: { type: Boolean, default: true },
  ringEnd: { type: Boolean, default: true },
  enabled: { type: Boolean, default: true },
}, { timestamps: true });
DefaultPeriodSchema.index({ tenantId: 1, periodNumber: 1 }, { unique: true });

const DayOverrideSchema = new mongoose.Schema({
  tenantId: { type: String, required: true, index: true },
  dayOfWeek: { type: Number, required: true },
  periodNumber: { type: Number, required: true },
  customStart: { type: String, default: null },
  customEnd: { type: String, default: null },
  isMuted: { type: Boolean, default: false },
}, { timestamps: true });
DayOverrideSchema.index({ tenantId: 1, dayOfWeek: 1, periodNumber: 1 }, { unique: true });

export const DefaultPeriod = mongoose.model('DefaultPeriod', DefaultPeriodSchema);
export const DayOverride = mongoose.model('DayOverride', DayOverrideSchema);
