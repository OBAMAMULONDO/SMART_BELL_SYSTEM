import mongoose from 'mongoose';

const DaySchema = new mongoose.Schema({
  id: { type: String, required: true },
  dayOfWeek: { type: Number, required: true, min: 1, max: 7 },
  label: { type: String, required: true },
  enabled: { type: Boolean, default: true },
}, { _id: false });

const PeriodSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  startTime: { type: String, default: '' },
  endTime: { type: String, default: '' },
  durationMinutes: { type: Number, default: 0 },
  enabled: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
}, { _id: false });

const BreakSchema = new mongoose.Schema({
  id: { type: String, required: true },
  title: { type: String, required: true },
  afterPeriodId: { type: String, default: null },
  startTime: { type: String, default: '' },
  endTime: { type: String, default: '' },
  durationMinutes: { type: Number, default: 0 },
  autoAdjust: { type: Boolean, default: true },
}, { _id: false });

const EntrySchema = new mongoose.Schema({
  id: { type: String, required: true },
  dayId: { type: String, required: true },
  periodId: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  category: { type: String, default: 'Lecture' },
  color: { type: String, default: '' },
  enabled: { type: Boolean, default: true },
}, { _id: false });

const TimetableSchema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  academicPeriod: { type: String, default: '' },
  mode: { type: String, enum: ['regular', 'exam', 'half-day', 'holiday'], default: 'regular' },
  days: { type: [DaySchema], default: [] },
  periods: { type: [PeriodSchema], default: [] },
  breaks: { type: [BreakSchema], default: [] },
  entries: { type: [EntrySchema], default: [] },
  startTime: { type: String, default: '07:00' },
  endTime: { type: String, default: '17:00' },
  autoCalculate: { type: Boolean, default: true },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  version: { type: Number, default: 1 },
  publishedAt: { type: Date, default: null },
}, { timestamps: true });

TimetableSchema.index({ tenantId: 1, updatedAt: -1 });

export const Timetable = mongoose.model('Timetable', TimetableSchema);
