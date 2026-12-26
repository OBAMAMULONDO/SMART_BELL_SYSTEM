import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';

const id = (prefix) => `${prefix}-${randomUUID().slice(0, 12)}`;

const AvailabilitySchema = new mongoose.Schema({
  unavailableDays: { type: [String], default: [] },
  unavailableSlots: { type: [{ dayId: String, periodId: String }], default: [] },
  preferredSlots: { type: [{ dayId: String, periodId: String }], default: [] },
  maxPerDay: { type: Number, default: null },
  maxPerWeek: { type: Number, default: null },
  minPerDay: { type: Number, default: null },
}, { _id: false });

const SubjectSchema = new mongoose.Schema({
  _id: { type: String, default: () => id('subj') },
  tenantId: { type: String, required: true, index: true },
  curriculumId: { type: String, default: null },
  name: { type: String, required: true, trim: true },
  code: { type: String, default: '' },
  abbreviation: { type: String, default: '' },
  description: { type: String, default: '' },
  category: { type: String, default: '' },
  educationLevel: { type: String, default: '' },
  color: { type: String, default: '#059669' },
  isActive: { type: Boolean, default: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

SubjectSchema.index({ tenantId: 1, curriculumId: 1, name: 1 });
SubjectSchema.index({ tenantId: 1, code: 1 }, { unique: true, partialFilterExpression: { code: { $type: 'string', $gt: '' } } });

const TeacherSchema = new mongoose.Schema({
  _id: { type: String, default: () => id('tchr') },
  tenantId: { type: String, required: true, index: true },
  fullName: { type: String, required: true, trim: true },
  code: { type: String, default: '' },
  email: { type: String, default: '' },
  availability: { type: AvailabilitySchema, default: {} },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

TeacherSchema.index({ tenantId: 1, isActive: 1 });

const TeacherSubjectQualificationSchema = new mongoose.Schema({
  _id: { type: String, default: () => id('qual') },
  tenantId: { type: String, required: true, index: true },
  teacherId: { type: String, required: true },
  subjectId: { type: String, required: true },
  qualificationLevel: { type: String, default: '' },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  notes: { type: String, default: '' },
}, { timestamps: true });

TeacherSubjectQualificationSchema.index({ tenantId: 1, teacherId: 1, subjectId: 1 }, { unique: true });
TeacherSubjectQualificationSchema.index({ tenantId: 1, subjectId: 1 });

const ClassSubjectRequirementSchema = new mongoose.Schema({
  _id: { type: String, default: () => id('req') },
  tenantId: { type: String, required: true, index: true },
  classId: { type: String, required: true },
  subjectId: { type: String, required: true },
  requiredPeriodsPerWeek: { type: Number, required: true, min: 0 },
  preferredPeriodsPerWeek: { type: Number, default: null },
  isRequired: { type: Boolean, default: true },
}, { timestamps: true });

ClassSubjectRequirementSchema.index({ tenantId: 1, classId: 1, subjectId: 1 }, { unique: true });

export const Subject = mongoose.model('Subject', SubjectSchema);
export const Teacher = mongoose.model('Teacher', TeacherSchema);
export const TeacherSubjectQualification = mongoose.model('TeacherSubjectQualification', TeacherSubjectQualificationSchema);
export const ClassSubjectRequirement = mongoose.model('ClassSubjectRequirement', ClassSubjectRequirementSchema);
