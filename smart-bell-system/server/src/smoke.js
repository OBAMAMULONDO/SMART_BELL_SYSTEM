import { createApp } from './index.js';
import { env } from './config/env.js';
import { store } from './services/store.js';

async function run() {
  const app = await createApp();
  const server = app.listen(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const headers = { 'content-type': 'application/json', 'x-tenant-id': 'default-tenant' };

  const get = async (p, h = headers) => { const r = await fetch(base+p,{headers:h}); return { status:r.status, body: await r.json() }; };
  const put = async (p, body, h = headers) => { const r = await fetch(base+p,{method:'PUT',headers:h,body:JSON.stringify(body)}); return { status:r.status, body: await r.json() }; };
  const post = async (p, body, h = headers) => { const r = await fetch(base+p,{method:'POST',headers:h,body:JSON.stringify(body)}); return { status:r.status, body: await r.json(), res: r }; };

  const unauthSchedule = await get('/api/schedule');
  const oauthStart = await fetch(`${base}/api/auth/google/start?next=/dashboard`, { redirect: 'manual' });
  const oauthLocation = oauthStart.headers.get('location') || '';

  const email = `smoke+${Date.now()}@example.test`;
  const reg = await post('/api/auth/register', { name: 'Smoke Admin', email, password: 'smoke-pass-1234' });
<<<<<<< HEAD
  await store.setUserRole(reg.body.user.id, 'admin');
  const bootstrapLogin = await post('/api/auth/login', { email, password: 'smoke-pass-1234' });
  const accessToken = bootstrapLogin.body.accessToken;
=======
  const accessToken = reg.body.accessToken;
>>>>>>> origin/main
  const authHeaders = { ...headers, authorization: `Bearer ${accessToken}` };
  const me = await get('/api/auth/me', authHeaders);
  const wrongLogin = await post('/api/auth/login', { email, password: 'wrong-password' });
  const login = await post('/api/auth/login', { email, password: 'smoke-pass-1234' });

  const health = await get('/api/health', authHeaders);
  const sched = await get('/api/schedule', authHeaders);
  const upd = await put('/api/schedule/default/1', { startTime:'07:00', endTime:'07:40' }, authHeaders);
  const ov = await put('/api/schedule/override', { dayOfWeek:2, periodNumber:1, customStart:'07:15', customEnd:'07:45', isMuted:false }, authHeaders);
  const today = await get('/api/today', authHeaders);
  const aiSave = await post('/api/ai/integration', { provider:'openai', apiKey:'sk-test-local-12345678', enabled:true }, authHeaders);
  const assist = await post('/api/ai/assist', { prompt:'mute period 3 on day 2', provider:'openai' }, authHeaders);
  const apply = assist.body.drafts?.[0] ? await post('/api/ai/apply', { draft: assist.body.drafts[0] }, authHeaders) : { status:0, body:{} };
  const unauthTimetables = await get('/api/timetables');
  const ttCreate = await post('/api/timetables', { name: 'Regular Weekly Schedule', mode: 'regular', days: [1,2,3,4,5,6], startTime: '07:00', endTime: '17:00' }, authHeaders);
  const tt = ttCreate.body.timetable;
  const ttDraft = await put(`/api/timetables/${tt._id}`, {
    ...tt,
    periods: [
      { id: 'p1', name: 'Period 1', durationMinutes: 40, enabled: true, order: 0 },
      { id: 'p2', name: 'Period 2', durationMinutes: 40, enabled: true, order: 1 },
    ],
    breaks: [{ id: 'b1', title: 'Morning Break', afterPeriodId: 'p1', durationMinutes: 15, autoAdjust: true }],
    entries: [{ id: 'e1', dayId: 'day-1', periodId: 'p1', title: 'Assembly', category: 'Activity', enabled: true }],
  }, authHeaders);
  const calculated = ttDraft.body.timetable;
  const conflictPreview = await post('/api/timetables/preview', {
    timetable: { ...calculated, autoCalculate: false, periods: calculated.periods.map((p, i) => i === 1 ? { ...p, startTime: '07:30', endTime: '08:10' } : p) },
  }, authHeaders);
  const ttPublish = await post(`/api/timetables/${tt._id}/publish`, {}, authHeaders);
  const ttReload = await get(`/api/timetables/${tt._id}`, authHeaders);
  const logout = await post('/api/auth/logout', {}, authHeaders);
  const afterLogout = await get('/api/schedule', authHeaders);

  const oauthGateOk = env.googleClientId ? oauthStart.status === 302 : oauthLocation.includes('oauth_not_configured');
  const ok = unauthSchedule.status === 401 && unauthTimetables.status === 401 && oauthGateOk
    && reg.status === 201 && me.status === 200 && me.body.user?.provider === 'local'
    && wrongLogin.status === 401 && login.status === 200
    && [health,sched,upd,ov,today,aiSave,assist,apply].every(r => r.status >=200 && r.status < 300)
    && ttCreate.status === 201 && ttDraft.status === 200
    && calculated.periods[0]?.startTime === '07:00' && calculated.breaks[0]?.startTime === '07:40' && calculated.periods[1]?.startTime === '07:55'
    && (conflictPreview.body.conflicts || []).some((c) => c.severity === 'blocking')
    && ttPublish.status === 200 && ttPublish.body.timetable?.status === 'published'
    && ttReload.body.timetable?.status === 'published' && ttReload.body.timetable?.entries?.length === 1
    && logout.status === 200 && afterLogout.status === 401;
  console.log(JSON.stringify({ ok, unauthStatus: unauthSchedule.status, unauthTimetablesStatus: unauthTimetables.status, oauthRedirect: oauthLocation.split('?')[0], oauthError: new URL(oauthLocation).searchParams.get('error'), registeredUser: me.body.user?.email, badPasswordStatus: wrongLogin.status, loginStatus: login.status, scheduleCount:sched.body.defaultPeriods?.length, updated:upd.body.startTime, override:ov.body.customStart, todayCount: today.body?.length, aiConfigured: aiSave.body.configured, assistMode: assist.body.mode, draftAction: assist.body.drafts?.[0]?.action, applyOk: apply.body.ok, timetableId: tt._id, timetablePeriods: calculated.periods?.length, breakStart: calculated.breaks?.[0]?.startTime, period2Start: calculated.periods?.[1]?.startTime, conflictCount: conflictPreview.body.conflicts?.length, publishStatus: ttPublish.body.timetable?.status, reloadStatus: ttReload.body.timetable?.status, afterLogoutStatus: afterLogout.status }, null, 2));
  server.close();
  process.exit(ok ? 0 : 1);
}
run().catch((e)=>{ console.error(e); process.exit(1); });
