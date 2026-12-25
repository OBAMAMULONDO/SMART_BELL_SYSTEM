import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { store } from '../services/store.js';
import { getDeviceStatus } from '../services/deviceService.js';
import { getBellStatus } from '../services/bellService.js';
import { buildWorkspace } from '../services/versioningService.js';
import { calculateProgress, validateWorkspace } from '../services/schedulingEngine.js';

export const onboardingRouter = Router();
onboardingRouter.use(requireAuth);

const STATUSES = new Set(['welcome', 'in_progress', 'paused', 'completed', 'skipped']);
const RECORD_KEYS = ['timetableIds', 'classIds', 'subjectIds', 'teacherIds', 'roomIds'];

function cleanPatch(body) {
  const patch = {};
  if (STATUSES.has(body?.status)) patch.status = body.status;
  for (const key of ['section', 'stepKey']) {
    if (typeof body?.[key] === 'string') patch[key] = body[key].slice(0, 120);
  }
  for (const key of ['completedSteps', 'skippedSteps']) {
    if (Array.isArray(body?.[key])) patch[key] = body[key].filter((x) => typeof x === 'string' && x.length <= 120).slice(0, 300);
  }
  for (const key of ['welcomeAccepted', 'welcomeDismissed']) {
    if (typeof body?.[key] === 'boolean') patch[key] = body[key];
  }
  if (body?.verification && typeof body.verification === 'object' && !Array.isArray(body.verification)) {
    const entries = Object.entries(body.verification).slice(0, 300);
    patch.verification = Object.fromEntries(entries.map(([k, v]) => [String(k).slice(0, 120), v && typeof v === 'object' ? v : { verifiedAt: v }]));
  }
  if (body?.createdRecords && typeof body.createdRecords === 'object') {
    patch.createdRecords = {};
    for (const key of RECORD_KEYS) {
      if (Array.isArray(body.createdRecords[key])) {
        patch.createdRecords[key] = body.createdRecords[key].filter((x) => typeof x === 'string' && x.length <= 120).slice(0, 100);
      }
    }
  }
  for (const key of ['startedAt', 'completedAt', 'skippedAt']) {
    if (body?.[key] === null) patch[key] = null;
    else if (typeof body?.[key] === 'string' || typeof body?.[key] === 'number') {
      const d = new Date(body[key]);
      if (!Number.isNaN(d.getTime())) patch[key] = d.toISOString();
    }
  }
  return patch;
}

onboardingRouter.get('/onboarding/progress', async (req, res) => {
  const progress = await store.getOnboardingProgress(req.user.tenantId, req.user.userId);
  res.json({ progress });
});

onboardingRouter.put('/onboarding/progress', async (req, res) => {
  const patch = cleanPatch(req.body || {});
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'No valid onboarding progress fields provided' });
  const progress = await store.saveOnboardingProgress(req.user.tenantId, req.user.userId, patch);
  res.json({ progress });
});

onboardingRouter.post('/onboarding/reset', async (_req, res) => {
  await store.deleteOnboardingProgress(req.user.tenantId, req.user.userId);
  const progress = await store.getOnboardingProgress(req.user.tenantId, req.user.userId);
  res.json({ progress });
});

onboardingRouter.get('/onboarding/context', async (req, res) => {
  const tenantId = req.user.tenantId;
  const [timetables, versions, subjects, teachers, qualifications, requirements, bell, device, integration] = await Promise.all([
    store.listTimetables(tenantId),
    store.listVersions(tenantId),
    store.listSubjects(tenantId),
    store.listTeachers(tenantId),
    store.listQualifications(tenantId),
    store.listRequirements(tenantId),
    getBellStatus(tenantId),
    getDeviceStatus(tenantId),
    store.getIntegration(tenantId, 'gemini').catch(() => null),
  ]);
  let workspace = null;
  let progress = null;
  let conflicts = [];
  const first = timetables[0];
  try {
    if (first) {
      workspace = await buildWorkspace(tenantId, first);
      progress = calculateProgress(workspace);
      conflicts = validateWorkspace(workspace).conflicts || [];
    }
  } catch {
    workspace = null;
  }
  res.json({
    counts: {
      timetables: timetables.length,
      publishedTimetables: timetables.filter((t) => !t.archived && t.status === 'published' && t.publishedVersion).length,
      versions: versions.length,
      subjects: subjects.length,
      teachers: teachers.length,
      qualifications: qualifications.length,
      requirements: requirements.length,
      classes: workspace?.classes?.length || first?.classes?.length || 0,
      rooms: workspace?.rooms?.length || first?.rooms?.length || 0,
      curricula: workspace?.curricula?.length || first?.curricula?.length || 0,
      days: workspace?.days?.length || first?.days?.length || 0,
      periods: workspace?.periods?.length || first?.periods?.length || 0,
      breaks: workspace?.breaks?.length || first?.breaks?.length || 0,
      activities: workspace?.activities?.length || first?.activities?.length || 0,
      occurrences: workspace?.occurrences?.length || first?.occurrences?.length || 0,
      blockingConflicts: conflicts.filter((c) => c.severity === 'blocking').length,
      warningConflicts: conflicts.filter((c) => c.severity === 'warning').length,
    },
    bell: {
      activeTimetableId: bell.active?.timetableId || null,
      activeName: bell.active?.name || '',
      activeVersion: bell.active?.version || null,
      timezone: bell.timezone,
      eventsCount: device.events?.length || 0,
      masterEnabled: device.masterEnabled,
      mutedEventsCount: device.mutedEvents?.length || 0,
      deviceOnline: device.online,
      endpointUrl: device.endpointUrl,
      endpointEnabled: device.endpointEnabled,
    },
    integration: { provider: 'gemini', configured: !!integration?.encryptedKey && integration?.isEnabled !== false },
    progress,
  });
});
