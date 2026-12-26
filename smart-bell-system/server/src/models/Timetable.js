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

const CurriculumSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  type: { type: String, default: 'Custom' },
  isActive: { type: Boolean, default: true },
}, { _id: false });

const ClassSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  code: { type: String, default: '' },
  curriculumId: { type: String, default: null },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
}, { _id: false });

const RoomSchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  capacity: { type: Number, default: null },
  type: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
}, { _id: false });

const ActivitySchema = new mongoose.Schema({
  id: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  classId: { type: String, default: '' },
  subjectId: { type: String, default: null },
  teacherId: { type: String, default: null },
  roomId: { type: String, default: null },
  length: { type: Number, default: 1 },
  quantity: { type: Number, default: 0 },
  color: { type: String, default: '#059669' },
  enabled: { type: Boolean, default: true },
}, { _id: false });

const OccurrenceSchema = new mongoose.Schema({
  id: { type: String, required: true },
  activityId: { type: String, required: true },
  classId: { type: String, required: true },
  subjectId: { type: String, default: null },
  teacherId: { type: String, default: null },
  roomId: { type: String, default: null },
  dayId: { type: String, required: true },
  startPeriodId: { type: String, required: true },
  duration: { type: Number, default: 1 },
  startTime: { type: String, default: '' },
  endTime: { type: String, default: '' },
  overrides: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date },
}, { _id: false });

const TimetableSchema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  academicPeriod: { type: String, default: '' },
  mode: { type: String, enum: ['regular', 'exam', 'half-day', 'holiday'], default: 'regular' },
  curricula: { type: [CurriculumSchema], default: [] },
  days: { type: [DaySchema], default: [] },
  periods: { type: [PeriodSchema], default: [] },
  breaks: { type: [BreakSchema], default: [] },
  classes: { type: [ClassSchema], default: [] },
  rooms: { type: [RoomSchema], default: [] },
  activities: { type: [ActivitySchema], default: [] },
  occurrences: { type: [OccurrenceSchema], default: [] },
  entries: { type: [EntrySchema], default: [] },
  startTime: { type: String, default: '07:00' },
  endTime: { type: String, default: '17:00' },
  autoCalculate: { type: Boolean, default: true },
  status: { type: String, enum: ['draft', 'published'], default: 'draft' },
  version: { type: Number, default: 1 },
  publishedAt: { type: Date, default: null },
  publishedVersion: { type: Number, default: null },
  publishedBy: { type: String, default: null },
  publishedChecksum: { type: String, default: '' },
  archived: { type: Boolean, default: false },
  archivedAt: { type: Date, default: null },
  sourceVersion: { type: Number, default: null },
}, { timestamps: true });

TimetableSchema.index({ tenantId: 1, updatedAt: -1 });
TimetableSchema.index({ tenantId: 1, archived: 1 });

export const Timetable = mongoose.model('Timetable', TimetableSchema);
