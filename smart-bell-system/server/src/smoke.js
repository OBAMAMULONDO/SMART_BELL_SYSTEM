import { createApp } from './index.js';
import { env } from './config/env.js';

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
  const cookie = (reg.res.headers.get('set-cookie') || '').split(';')[0];
  const authHeaders = { ...headers, cookie };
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
  const logout = await post('/api/auth/logout', {}, authHeaders);
  const afterLogout = await get('/api/schedule', authHeaders);

  const oauthGateOk = env.googleClientId ? oauthStart.status === 302 : oauthLocation.includes('oauth_not_configured');
  const ok = unauthSchedule.status === 401 && oauthGateOk
    && reg.status === 201 && me.status === 200 && me.body.user?.provider === 'local'
    && wrongLogin.status === 401 && login.status === 200
    && logout.status === 200 && afterLogout.status === 401
    && [health,sched,upd,ov,today,aiSave,assist,apply].every(r => r.status >=200 && r.status < 300);
  console.log(JSON.stringify({ ok, unauthStatus: unauthSchedule.status, oauthRedirect: oauthLocation.split('?')[0], oauthError: new URL(oauthLocation).searchParams.get('error'), registeredUser: me.body.user?.email, badPasswordStatus: wrongLogin.status, loginStatus: login.status, dbMode: health.body.dbMode, scheduleCount:sched.body.defaultPeriods?.length, updated:upd.body.startTime, override:ov.body.customStart, todayCount: today.body?.length, aiConfigured: aiSave.body.configured, assistMode: assist.body.mode, draftAction: assist.body.drafts?.[0]?.action, applyOk: apply.body.ok, afterLogoutStatus: afterLogout.status }, null, 2));
  server.close();
  process.exit(ok ? 0 : 1);
}
run().catch((e)=>{ console.error(e); process.exit(1); });
