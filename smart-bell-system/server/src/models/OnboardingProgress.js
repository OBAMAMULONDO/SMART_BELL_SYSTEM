import mongoose from 'mongoose';

const OnboardingProgressSchema = new mongoose.Schema({
  tenantId: { type: String, required: true },
  userId: { type: String, required: true },
  version: { type: Number, default: 1 },
  status: { type: String, enum: ['welcome', 'in_progress', 'paused', 'completed', 'skipped'], default: 'welcome' },
  section: { type: String, default: '' },
  stepKey: { type: String, default: '' },
  completedSteps: { type: [String], default: [] },
  skippedSteps: { type: [String], default: [] },
  verification: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdRecords: {
    timetableIds: { type: [String], default: [] },
    classIds: { type: [String], default: [] },
    subjectIds: { type: [String], default: [] },
    teacherIds: { type: [String], default: [] },
    roomIds: { type: [String], default: [] },
  },
  welcomeAccepted: { type: Boolean, default: false },
  welcomeDismissed: { type: Boolean, default: false },
  startedAt: { type: Date, default: null },
  lastActivityAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  skippedAt: { type: Date, default: null },
}, { timestamps: true });

OnboardingProgressSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

export const OnboardingProgress = mongoose.model('OnboardingProgress', OnboardingProgressSchema);
