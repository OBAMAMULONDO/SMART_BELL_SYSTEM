import { createApp } from './index.js';
import { env } from './config/env.js';

async function run() {
  const app = await createApp();
  const server = app.listen(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const headers = { 'content-type': 'application/json', 'x-tenant-id': 'default-tenant' };

  const get = async (p) => { const r = await fetch(base+p,{headers}); return { status:r.status, body: await r.json() }; };
  const put = async (p, body) => { const r = await fetch(base+p,{method:'PUT',headers,body:JSON.stringify(body)}); return { status:r.status, body: await r.json() }; };
  const post = async (p, body) => { const r = await fetch(base+p,{method:'POST',headers,body:JSON.stringify(body)}); return { status:r.status, body: await r.json() }; };

  const oauthStart = await fetch(`${base}/api/auth/google/start?next=/dashboard`, { redirect: 'manual' });
  const oauthCallback = await fetch(new URL(oauthStart.headers.get('location'), base), { redirect: 'manual' });
  const dest = oauthCallback.headers.get('location') || '';
  const sessionToken = new URL(dest).searchParams.get('session') || '';
  const me = await fetch(`${base}/api/auth/me`, { headers: { authorization: `Bearer ${sessionToken}` } });
  const meBody = await me.json();

  const health = await get('/api/health');
  const sched = await get('/api/schedule');
  const upd = await put('/api/schedule/default/1', { startTime:'07:00', endTime:'07:40' });
  const ov = await put('/api/schedule/override', { dayOfWeek:2, periodNumber:1, customStart:'07:15', customEnd:'07:45', isMuted:false });
  const today = await get('/api/today');
  const aiSave = await post('/api/ai/integration', { provider:'openai', apiKey:'sk-test-local-12345678', enabled:true });
  const assist = await post('/api/ai/assist', { prompt:'mute period 3 on day 2', provider:'openai' });
  const apply = assist.body.drafts?.[0] ? await post('/api/ai/apply', { draft: assist.body.drafts[0] }) : { status:0, body:{} };

  const ok = [me,health,sched,upd,ov,today,aiSave,assist,apply].every(r => r.status >=200 && r.status < 300)
    && dest.startsWith(`${env.appBaseUrl}/dashboard`)
    && meBody.user?.provider === 'google';
  console.log(JSON.stringify({ ok, oauthRedirect: dest.split('?')[0], oauthUser: meBody.user?.name, dbMode: health.body.dbMode, health:health.status, scheduleCount:sched.body.defaultPeriods?.length, updated:upd.body.startTime, override:ov.body.customStart, todayCount: today.body?.length, aiConfigured: aiSave.body.configured, assistMode: assist.body.mode, draftAction: assist.body.drafts?.[0]?.action, applyOk: apply.body.ok }, null, 2));
  server.close();
  process.exit(ok ? 0 : 1);
}
run().catch((e)=>{ console.error(e); process.exit(1); });
