import { Router } from 'express';
import { sendApiError } from '../utils/httpError.js';
import crypto from 'crypto';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { tenantRateLimit } from '../middleware/rateLimit.js';
import { store } from '../services/store.js';
import { posthog } from '../config/posthog.js';
import { encryptSecret, decryptSecret } from '../utils/crypto.js';
import { getSchedule, getTodayBells, putOverride, updateDefault } from '../services/scheduleService.js';

export const mcpRouter = Router();

function maskHint(h) { return h ? `••••${h}` : 'not-set'; }
function payloadHash(obj) { return crypto.createHash('sha256').update(JSON.stringify(obj||{})).digest('hex').slice(0,16); }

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
