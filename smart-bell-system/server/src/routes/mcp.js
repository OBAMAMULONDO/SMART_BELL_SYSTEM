import { Router } from 'express';
import { sendApiError } from '../utils/httpError.js';
import crypto from 'crypto';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { tenantRateLimit } from '../middleware/rateLimit.js';
import { store } from '../services/store.js';
import { posthog } from '../config/posthog.js';
import { encryptSecret, decryptSecret } from '../utils/crypto.js';
import { getSchedule, getTodayBells, putOverride, updateDefault } from '../services/scheduleService.js';

import { listToolSchemas } from '../services/aiMcpService.js';
import { buildWorkspace, loadTimetableVersioned, createTimetableVersioned } from '../services/versioningService.js';
import { validateWorkspace } from '../services/schedulingEngine.js';

export const mcpRouter = Router();

function maskHint(h) { return h ? `••••${h}` : 'not-set'; }
function payloadHash(obj) { return crypto.createHash('sha256').update(JSON.stringify(obj||{})).digest('hex').slice(0,16); }
const actor = (req) => String(req.user?.email || req.user?.id || req.user?.name || 'system');

mcpRouter.get('/ai/integration', requireAuth, requireAdmin, async (req, res) => {
  const provider = String(req.query.provider || 'openai');
  const integ = await store.getIntegration(req.user.tenantId, provider);
  res.json({ provider, configured: !!integ, enabled: integ?.isEnabled ?? false, keyHint: integ ? maskHint(integ.keyHint) : null, updatedAt: integ?.updatedAt || null });
});

mcpRouter.post('/ai/integration', requireAuth, requireAdmin, async (req, res) => {
  const { provider = 'openai', apiKey, enabled = true } = req.body || {};
  if (!apiKey || String(apiKey).length < 8) return res.status(400).json({ error: 'apiKey is required' });
  const enc = encryptSecret(String(apiKey));
  const saved = await store.saveIntegration(req.user.tenantId, provider, { ...enc, isEnabled: !!enabled, updatedBy: req.user.userId });
  await store.addAudit({ tenantId: req.user.tenantId, userId: req.user.userId, toolName: 'save_integration', payloadHash: payloadHash({ provider }), status: 'applied', detail: { provider } });
  posthog?.capture({ event: 'ai_integration_saved', properties: { provider, enabled: !!saved.isEnabled } });
  res.json({ provider, configured: true, enabled: saved.isEnabled, keyHint: maskHint(saved.keyHint) });
});

const allowedTools = new Set(['get_active_timetable','get_period_overrides','get_bell_health','draft_timetable_change','toggle_period_mute','create_day_override']);

async function runTool(toolName, args, ctx) {
  switch (toolName) {
    case 'get_active_timetable': {
      const s = await getSchedule(ctx.tenantId); return { defaultPeriods: s.defaultPeriods };
    }
    case 'get_period_overrides': {
      const s = await getSchedule(ctx.tenantId); return { dayOverrides: s.dayOverrides };
    }
    case 'get_bell_health': {
      const today = await getTodayBells(ctx.tenantId); return { nextBells: today.times.slice(0,5), dayOfWeek: today.dayOfWeek };
    }
    case 'draft_timetable_change': {
      const { scope, dayOfWeek, periodNumber, patch } = args || {};
      if (!periodNumber || !patch) throw new Error('periodNumber and patch required');
      if (scope === 'all') return { type: 'draft', action: 'update_default', periodNumber: Number(periodNumber), patch };
      return { type: 'draft', action: 'upsert_override', dayOfWeek: Number(dayOfWeek), periodNumber: Number(periodNumber), patch };
    }
    case 'toggle_period_mute': {
      const { dayOfWeek, periodNumber, isMuted } = args || {};
      if (!dayOfWeek || !periodNumber) throw new Error('dayOfWeek and periodNumber required');
      return { type: 'draft', action: 'upsert_override', dayOfWeek: Number(dayOfWeek), periodNumber: Number(periodNumber), patch: { isMuted: !!isMuted } };
    }
    case 'create_day_override': {
      const { dayOfWeek, periodNumber, customStart, customEnd, isMuted } = args || {};
      if (!dayOfWeek || !periodNumber) throw new Error('dayOfWeek and periodNumber required');
      return { type: 'draft', action: 'upsert_override', dayOfWeek: Number(dayOfWeek), periodNumber: Number(periodNumber), patch: { customStart, customEnd, isMuted: !!isMuted } };
    }
    default: throw new Error('Tool not allowed');
  }
}

function mockPlan(prompt) {
  const p = String(prompt || '').toLowerCase();
  if (p.includes('mute') && p.match(/period\s*(\d+)/)) {
    const periodNumber = Number(p.match(/period\s*(\d+)/)[1]);
    const day = (p.match(/day\s*([1-7])/) || [,'1'])[1];
    return { reply: `Drafted mute for period ${periodNumber} on day ${day}. Review the diff then Approve & Apply.`, toolCalls: [{ name:'toggle_period_mute', args:{ dayOfWeek:Number(day), periodNumber, isMuted:true } }] };
  }
  if (p.match(/shift|change|set/) && p.match(/period\s*(\d+)/) && p.match(/(\d{2}:\d{2}).*(\d{2}:\d{2})/)) {
    const periodNumber = Number(p.match(/period\s*(\d+)/)[1]);
    const times = p.match(/(\d{2}:\d{2}).*?(\d{2}:\d{2})/);
    const scope = p.includes('all day') || p.includes('all days') ? 'all' : 'day';
    const day = Number((p.match(/day\s*([1-7])/) || [,'1'])[1]);
    return { reply: `Drafted time change for period ${periodNumber}. Review the diff then Approve & Apply.`, toolCalls: [{ name:'draft_timetable_change', args:{ scope, dayOfWeek:day, periodNumber, patch:{ startTime: times[1], endTime: times[2], customStart: times[1], customEnd: times[2] } } }] };
  }
  return { reply: 'I can help with Smart Bell timetables, overrides, mute toggles, and device/docs questions. Try: "mute period 3 on day 2" or "change period 2 to 08:15-08:55 all days".', toolCalls: [{ name:'get_active_timetable', args:{} }] };
}

mcpRouter.post('/ai/assist', requireAuth, requireAdmin, tenantRateLimit({ limit: 20 }), async (req, res) => {
  const { prompt, contextRoute = '', provider = 'openai' } = req.body || {};
  if (!prompt || String(prompt).trim().length < 2) return res.status(400).json({ error: 'prompt required' });
  // system/dev scope guard: only bell/timetable/docs intents get tool access; others get safe redirect.
  const allowedTopic = /(bell|timetable|schedule|period|chamber|override|mute|ring|relay|esp32|rtc|import|excel|doc|help|status)/i.test(prompt);
  const integ = await store.getIntegration(req.user.tenantId, provider);
  const hasKey = !!integ?.encryptedKey && integ.isEnabled;
  // BYOK allowed in non-dev when tenant has saved encrypted key (per instruction). No key => mock fallback.
  let plan;
  let mode = 'mock';
  if (!allowedTopic) {
    plan = { reply: 'I can only assist with Smart Bell system setup, timetable/override changes, device status, and project docs.', toolCalls: [] };
  } else if (hasKey) {
    // Bounded/mock-safe execution: we validate key decryptability but do not leak it; real provider call is adapter-ready.
    try { decryptSecret(integ); mode = 'byok-configured'; } catch { return res.status(400).json({ error: 'Stored key could not be decrypted' }); }
    plan = mockPlan(prompt); // provider adapter hook point; mock keeps system safe/deterministic
    plan.reply = `[BYOK ${provider} configured] ` + plan.reply;
  } else {
    plan = mockPlan(prompt);
  }
  const results = [];
  const drafts = [];
  for (const call of (plan.toolCalls || []).slice(0, 3)) {
    if (!allowedTools.has(call.name)) continue;
    const out = await runTool(call.name, call.args || {}, { tenantId: req.user.tenantId, userId: req.user.userId });
    results.push({ tool: call.name, output: out });
    if (out?.type === 'draft') drafts.push(out);
    await store.addAudit({ tenantId: req.user.tenantId, userId: req.user.userId, toolName: call.name, payloadHash: payloadHash(call.args), status: out?.type === 'draft' ? 'draft' : 'read', detail: { args: call.args || {}, contextRoute } });
  }
  posthog?.capture({ event: 'ai_assist_requested', properties: { mode, provider, allowed_topic: allowedTopic, tool_call_count: results.length, draft_count: drafts.length } });
  res.json({ reply: plan.reply, mode, drafts, toolResults: results });
});

mcpRouter.post('/ai/apply', requireAuth, requireAdmin, tenantRateLimit({ limit: 20 }), async (req, res) => {
  const { draft } = req.body || {};
  if (!draft || !draft.action) return res.status(400).json({ error: 'draft required' });
  try {
    let result;
    if (draft.action === 'update_default') {
      const patch = { ...draft.patch };
      // normalize field names from chat
      if (patch.customStart && !patch.startTime) patch.startTime = patch.customStart;
      if (patch.customEnd && !patch.endTime) patch.endTime = patch.customEnd;
      result = await updateDefault(req.user.tenantId, Number(draft.periodNumber), patch);
    } else if (draft.action === 'upsert_override') {
      result = await putOverride(req.user.tenantId, { dayOfWeek: draft.dayOfWeek, periodNumber: draft.periodNumber, isMuted: !!draft.patch?.isMuted, customStart: draft.patch?.customStart || draft.patch?.startTime, customEnd: draft.patch?.customEnd || draft.patch?.endTime });
    } else {
      return res.status(400).json({ error: 'Unsupported draft action' });
    }
    await store.addAudit({ tenantId: req.user.tenantId, userId: req.user.userId, toolName: draft.action, payloadHash: payloadHash(draft), status: 'approved', detail: draft });
    posthog?.capture({ event: 'ai_draft_applied', properties: { action: draft.action } });
    res.json({ ok: true, result });
  } catch (e) {
    await store.addAudit({ tenantId: req.user.tenantId, userId: req.user.userId, toolName: draft.action || 'unknown', payloadHash: payloadHash(draft), status: 'rejected', detail: { error: e.message } });
    res.status(400).json({ error: e.message });
  }
});

mcpRouter.get('/ai/audit', requireAuth, requireAdmin, async (req, res) => {
  res.json({ items: await store.listAudit(req.user.tenantId) });
});

mcpRouter.get('/ai/tools', requireAuth, requireAdmin, async (_req, res) => {
  res.json({ tools: listToolSchemas() });
});

mcpRouter.post('/ai/tools/execute', requireAuth, requireAdmin, tenantRateLimit({ limit: 30 }), async (req, res) => {
  const { name, args = {}, idempotencyKey } = req.body || {};
  if (!name || typeof name !== 'string') return res.status(400).json({ error: 'Tool name is required' });
  const tool = listToolSchemas().find(t => t.name === name);
  if (!tool) return res.status(400).json({ error: 'Unknown or disallowed tool' });
  const opKey = idempotencyKey ? `mcp:${name}:${idempotencyKey}` : null;
  if (opKey) {
    const existing = await store.getIdempotency(req.user.tenantId, req.user.id || req.user.userId, opKey);
    if (existing?.result) return res.status(existing.status || 200).json(existing.result);
  }
  try {
    const result = await executeTool(name, args, req);
    const payload = result?.error ? errTool(name, result.error, result) : okTool(name, result);
    await store.addAudit({ tenantId: req.user.tenantId, userId: req.user.id || req.user.userId, toolName: name, payloadHash: payloadHash(args), status: result?.error ? 'rejected' : 'applied', detail: { args, result: result?.error ? { error: result.error } : { ok: true } } });
    if (opKey) await store.setIdempotency(req.user.tenantId, req.user.id || req.user.userId, opKey, payload, result?.error ? 400 : 200, name);
    return res.status(result?.error ? 400 : 200).json(payload);
  } catch (e) {
    await store.addAudit({ tenantId: req.user.tenantId, userId: req.user.id || req.user.userId, toolName: name, payloadHash: payloadHash(args), status: 'rejected', detail: { error: e.message } });
    return sendApiError(res, e, 400);
  }
});



function okTool(name, result) { return { tool: name, ok: true, result }; }
function errTool(name, error, extra={}) { return { tool: name, ok: false, error: String(error?.message || error), ...extra }; }

async function getWorkspaceByIdOrDefault(tenantId, timetableId) {
  const loaded = timetableId ? await loadTimetableVersioned(tenantId, timetableId) : null;
  if (timetableId && !loaded) return null;
  if (loaded) return { timetable: loaded.timetable, workspace: loaded.workspace, validation: loaded.validation, versions: loaded.versions };
  const tt = await store.ensureWorkspace(tenantId);
  const workspace = await buildWorkspace(tenantId, tt);
  return { timetable: tt, workspace, validation: validateWorkspace(workspace), versions: await store.listVersions(tenantId, String(tt._id)) };
}

function findByName(arr, value, keys=['name','fullName','code','title']) {
  const needle = String(value||'').trim().toLowerCase(); if (!needle) return null;
  return (arr||[]).find(x => keys.some(k => String(x?.[k]||'').trim().toLowerCase() === needle))
    || (arr||[]).find(x => keys.some(k => String(x?.[k]||'').trim().toLowerCase().includes(needle))) || null;
}

function normalizePreview(workspace) {
  const days = (workspace.days||[]).filter(d=>d.enabled!==false).sort((a,b)=>a.dayOfWeek-b.dayOfWeek);
  const periods = (workspace.periods||[]).slice().sort((a,b)=>a.order-b.order).filter(p=>p.enabled!==false);
  const byId = (arr,id) => (arr||[]).find(x=>String(x.id||x._id)===String(id));
  const label = (occ) => ({
    id: occ.id,
    day: byId(days, occ.dayId)?.label || occ.dayId,
    dayId: occ.dayId,
    period: byId(periods, occ.startPeriodId)?.name || occ.startPeriodId,
    startPeriodId: occ.startPeriodId,
    startTime: occ.startTime,
    endTime: occ.endTime,
    duration: occ.duration || 1,
    class: byId(workspace.classes, occ.classId)?.name || occ.classId,
    classId: occ.classId,
    subject: byId(workspace.subjects, occ.subjectId)?.name || occ.subjectId,
    subjectId: occ.subjectId,
    teacher: byId(workspace.teachers, occ.teacherId)?.fullName || occ.teacherId,
    teacherId: occ.teacherId,
    room: byId(workspace.rooms, occ.roomId)?.name || '',
    roomId: occ.roomId || null,
  });
  return {
    days: days.map(d=>({id:d.id,label:d.label,dayOfWeek:d.dayOfWeek})),
    periods: periods.map(p=>({id:p.id,name:p.name,startTime:p.startTime,endTime:p.endTime})),
    breaks: (workspace.breaks||[]).map(b=>({id:b.id,title:b.title,afterPeriodId:b.afterPeriodId,startTime:b.startTime,endTime:b.endTime})),
    occurrences: (workspace.occurrences||[]).map(label),
    unscheduled: (workspace.activities||[]).filter(a => !(workspace.occurrences||[]).some(o=>o.activityId===a.id)).map(a=>({
      activityId:a.id,
      class: byId(workspace.classes,a.classId)?.name || a.classId,
      subject: byId(workspace.subjects,a.subjectId)?.name || a.subjectId,
      teacher: byId(workspace.teachers,a.teacherId)?.fullName || a.teacherId,
      reason: 'No scheduled occurrence found for this activity',
    })),
  };
}

async function executeTool(name, args, req) {
  const tenantId = req.user.tenantId;
  const a = args || {};
  switch (name) {
    case 'get_timetable_context': {
      const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId);
      if (!ctx) return { error:'Timetable not found' };
      const { workspace, timetable } = ctx;
      return { timetable: { _id:timetable._id, name:timetable.name, academicPeriod:timetable.academicPeriod, mode:timetable.mode, status:timetable.status, version:timetable.version, publishedVersion:timetable.publishedVersion||null }, days:workspace.days, periods:workspace.periods, breaks:workspace.breaks, boundaries:{ startTime:workspace.startTime, endTime:workspace.endTime, autoCalculate:workspace.autoCalculate }, counts:{ classes:workspace.classes.length, teachers:workspace.teachers.length, subjects:workspace.subjects.length, rooms:workspace.rooms.length, activities:workspace.activities.length, occurrences:workspace.occurrences.length } };
    }
    case 'get_classes': {
      const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' };
      let classes = ctx.workspace.classes||[]; if (Array.isArray(a.names) && a.names.length) { const set = new Set(a.names.map(v=>String(v).toLowerCase())); classes = classes.filter(c=>set.has(String(c.name).toLowerCase())||set.has(String(c.code||'').toLowerCase())); }
      return { classes };
    }
    case 'get_teachers': return { teachers: (await getWorkspaceByIdOrDefault(tenantId, a.timetableId))?.workspace.teachers || [] };
    case 'get_subjects': return { subjects: (await getWorkspaceByIdOrDefault(tenantId, a.timetableId))?.workspace.subjects || [] };
    case 'get_teacher_qualifications': return { qualifications: (await getWorkspaceByIdOrDefault(tenantId, a.timetableId))?.workspace.qualifications || [] };
    case 'get_rooms': return { rooms: (await getWorkspaceByIdOrDefault(tenantId, a.timetableId))?.workspace.rooms || [] };
    case 'get_period_plan': { const ctx = await getWorkspaceByIdOrDefault(tenantId,a.timetableId); if(!ctx) return {error:'Timetable not found'}; const w=ctx.workspace; return { days:w.days, periods:w.periods, breaks:w.breaks, startTime:w.startTime, endTime:w.endTime, autoCalculate:w.autoCalculate }; }
    case 'get_existing_timetable': { const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' }; return { timetable:ctx.timetable, workspace: a.includePreview===false ? undefined : ctx.workspace, preview: a.includePreview===false ? undefined : normalizePreview(ctx.workspace), validation: ctx.validation }; }
    case 'get_scheduling_requirements': { const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' }; let reqs = ctx.workspace.requirements||[]; if (Array.isArray(a.classNames)&&a.classNames.length){ const ids = new Set(ctx.workspace.classes.filter(c=>a.classNames.some(n=>String(n).toLowerCase()===String(c.name).toLowerCase())).map(c=>String(c.id))); reqs=reqs.filter(r=>ids.has(String(r.classId))); } return { requirements:reqs }; }
    case 'get_timetable_conflicts': { const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' }; const v=validateWorkspace(ctx.workspace); return { conflicts:v.conflicts, blocking:v.blocking, progress:v.progress }; }
    case 'get_teacher_workloads': { const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' }; const v=validateWorkspace(ctx.workspace); return { progress:v.progress }; }
    case 'create_timetable_draft': {
      const created = await createTimetableVersioned(tenantId, { name:a.name || `AI Timetable Draft ${new Date().toLocaleDateString('en-GB')}`, academicPeriod:a.academicPeriod||'', mode:a.mode||'regular', startTime:a.startTime||'07:00', endTime:a.endTime||'17:00', periods:a.periods, breaks:a.breaks, days:a.days }, actor(req));
      return { timetable: { _id: created.timetable._id, name: created.timetable.name, status: created.timetable.status, version: created.timetable.version }, workspace: created.workspace, message:'Draft timetable created. Not published.' };
    }
    case 'generate_class_timetable':
    case 'generate_multiple_class_timetables':
    case 'generate_school_timetable': {
      const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' };
      let classIds = [];
      if (name === 'generate_school_timetable') classIds = (ctx.workspace.classes||[]).filter(c=>c.status!=='inactive').map(c=>String(c.id));
      else if (name === 'generate_class_timetable') {
        const c = a.classId ? (ctx.workspace.classes||[]).find(x=>String(x.id)===String(a.classId)) : findByName(ctx.workspace.classes, a.className, ['name','code']);
        if (!c) return { error:'Class not found' }; classIds=[String(c.id)];
      } else {
        const ids = Array.isArray(a.classIds) ? a.classIds.map(String) : [];
        const byNames = Array.isArray(a.classNames) ? ctx.workspace.classes.filter(c=>a.classNames.some(n=>String(n).toLowerCase()===String(c.name).toLowerCase() || String(n).toLowerCase()===String(c.code||'').toLowerCase())).map(c=>String(c.id)) : [];
        classIds = Array.from(new Set([...ids, ...byNames]));
      }
      if (!classIds.length) return { error:'No classes selected' };
      const result = await generateForClasses(tenantId, { timetableId: ctx.timetable._id, classIds, replaceExisting: !!a.replaceExisting }, actor(req));
      return result;
    }
    case 'preview_timetable': { const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' }; return { timetable:{ _id:ctx.timetable._id, name:ctx.timetable.name, status:ctx.timetable.status, version:ctx.timetable.version }, preview: normalizePreview(ctx.workspace), progress: validateWorkspace(ctx.workspace).progress }; }
    case 'validate_timetable': { const ctx = await getWorkspaceByIdOrDefault(tenantId, a.timetableId); if (!ctx) return { error:'Timetable not found' }; return validateWorkspace(ctx.workspace); }
    case 'get_timetable_generation_status': { const { getGenerationJob } = await import('../services/aiMcpService.js'); return { job: getGenerationJob(tenantId) }; }
    default:
      return { error:`Unknown tool: ${name}` };
  }
}
