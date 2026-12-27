import assert from 'node:assert/strict';
import mongoose from 'mongoose';

if (!process.env.AUTH_TEST_MONGO) process.env.MONGODB_URI = '';
<<<<<<< HEAD
const { store } = await import('./services/store.js');
=======
>>>>>>> origin/main
const { createApp } = await import('./index.js');
if (process.env.AUTH_TEST_MONGO) await mongoose.connect(process.env.AUTH_TEST_MONGO_URI || process.env.MONGODB_URI);
if (process.env.AUTH_TEST_MONGO && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
const app = await createApp();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;

const results = [];
const check = (name, fn) => { fn(); results.push(name); };

async function req(method, path, body, extraHeaders = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = {};
  try { json = await res.json(); } catch {}
  return { status: res.status, body: json, res };
}

const cookiesOf = (res) => {
  const out = {};
  for (const value of res.headers.getSetCookie?.() || []) {
    const [pair] = value.split(';');
    const i = pair.indexOf('=');
    out[decodeURIComponent(pair.slice(0, i))] = decodeURIComponent(pair.slice(i + 1));
  }
  return out;
};

const suffix = Date.now();
const email = `auth+${suffix}@example.test`;
const reg = await req('POST', '/api/auth/register', { name: 'Auth Admin', email, password: 'AuthPass123!' });
assert.equal(reg.status, 201, JSON.stringify(reg.body));
<<<<<<< HEAD
assert.equal(reg.body.user.role, 'user');
await store.setUserRole(reg.body.user.id, 'admin');
const bootstrapLogin = await req('POST', '/api/auth/login', { email, password: 'AuthPass123!' });
assert.equal(bootstrapLogin.status, 200);
const regCookies = cookiesOf(reg.res);
const bearer = { authorization: `Bearer ${bootstrapLogin.body.accessToken}` };
=======
const regCookies = cookiesOf(reg.res);
const bearer = { authorization: `Bearer ${reg.body.accessToken}` };
>>>>>>> origin/main
const csrfHeaders = {
  cookie: `sb_refresh=${regCookies.sb_refresh}; sb_csrf=${regCookies.sb_csrf}`,
  'x-csrf-token': regCookies.sb_csrf,
};

<<<<<<< HEAD
check('1. registration creates a non-admin account and issues short-lived tokens', () => {
  assert.ok(reg.body.accessToken.split('.').length === 3);
  assert.equal(reg.body.user.role, 'user');
=======
check('1. register issues short-lived access token and hashed HttpOnly refresh cookie', () => {
  assert.ok(reg.body.accessToken.split('.').length === 3);
>>>>>>> origin/main
  assert.ok(regCookies.sb_refresh);
  assert.ok(regCookies.sb_csrf);
  const setCookie = reg.res.headers.getSetCookie?.().join('; ') || '';
  assert.ok(setCookie.includes('sb_refresh=') && setCookie.includes('HttpOnly'));
});

check('2. Bearer access token authenticates; token-less requests are rejected', async () => {
  const me = await req('GET', '/api/auth/me', undefined, bearer);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, email);
  const bad = await req('GET', '/api/auth/me');
  assert.equal(bad.status, 401);
});

const noCsrf = await req('POST', '/api/timetables/versions', { name: 'CSRF Blocked' }, { cookie: csrfHeaders.cookie });
check('3. cookie-auth mutations require CSRF token', () => {
  assert.equal(noCsrf.status, 403);
  assert.match(noCsrf.body.error, /CSRF/);
});

const created = await req('POST', '/api/timetables/versions', { name: 'CSRF Allowed' }, csrfHeaders);
check('4. cookie-auth mutation succeeds with matching CSRF header', () => {
  assert.equal(created.status, 201);
});

const refreshed = await req('POST', '/api/auth/refresh', {}, csrfHeaders);
assert.equal(refreshed.status, 200, JSON.stringify(refreshed.body));
const refreshedCookies = cookiesOf(refreshed.res);
check('5. refresh rotates refresh token and issues a new access token', () => {
  assert.notEqual(refreshedCookies.sb_refresh, regCookies.sb_csrf);
  assert.notEqual(refreshed.body.accessToken, reg.body.accessToken);
  assert.equal(refreshed.body.user.email, email);
});

<<<<<<< HEAD
const oldAccess = await req('GET', '/api/auth/me', undefined, { authorization: `Bearer ${reg.body.accessToken}` });
=======
const oldAccess = await req('GET', '/api/auth/me', undefined, bearer);
>>>>>>> origin/main
check('6. rotating the refresh token invalidates the previous access session', () => {
  assert.equal(oldAccess.status, 401);
});

const reuse = await req('POST', '/api/auth/refresh', {}, {
  cookie: `sb_refresh=${regCookies.sb_refresh}; sb_csrf=${regCookies.sb_csrf}`,
  'x-csrf-token': regCookies.sb_csrf,
});
const afterReuse = await req('GET', '/api/auth/me', undefined, { authorization: `Bearer ${refreshed.body.accessToken}` });
check('7. refresh token reuse revokes the entire session family', () => {
  assert.equal(reuse.status, 401);
  assert.equal(reuse.body.code, 'refresh_token_reuse_detected');
  assert.equal(afterReuse.status, 401);
});

const login = await req('POST', '/api/auth/login', { email, password: 'AuthPass123!' });
assert.equal(login.status, 200, JSON.stringify(login.body));
const loginCookies = cookiesOf(login.res);
const loginBearer = { authorization: `Bearer ${login.body.accessToken}` };
const sessions = await req('GET', '/api/auth/sessions', undefined, loginBearer);
check('8. active sessions are listed without exposing token hashes', () => {
  assert.equal(sessions.status, 200);
<<<<<<< HEAD
  assert.equal(sessions.body.sessions.length, 2);
=======
  assert.equal(sessions.body.sessions.length, 1);
>>>>>>> origin/main
  assert.ok(!JSON.stringify(sessions.body).includes('tokenHash'));
});

const otherEmail = `other+${suffix}@example.test`;
const otherReg = await req('POST', '/api/auth/register', { name: 'Other Admin', email: otherEmail, password: 'OtherPass123!' });
assert.equal(otherReg.status, 201);
<<<<<<< HEAD
const deniedRegistrationAdminRoute = await req('PUT', '/api/schedule/default/1', { startTime: '07:00', endTime: '07:40' }, { authorization: `Bearer ${otherReg.body.accessToken}` });
check('9. a newly registered account cannot use admin-only routes', () => {
  const denied = deniedRegistrationAdminRoute;
  assert.equal(denied.status, 403);
});
const otherBearer = { authorization: `Bearer ${otherReg.body.accessToken}` };
const otherCatalog = await req('GET', '/api/timetables/catalog', undefined, otherBearer);
check('10. tenant isolation prevents cross-user data leakage', () => {
=======
const otherBearer = { authorization: `Bearer ${otherReg.body.accessToken}` };
const otherCatalog = await req('GET', '/api/timetables/catalog', undefined, otherBearer);
check('9. tenant isolation prevents cross-user data leakage', () => {
>>>>>>> origin/main
  assert.equal(otherCatalog.status, 200);
  assert.equal(otherCatalog.body.timetables.length, 0);
  assert.notEqual(otherReg.body.user.tenantId, login.body.user.tenantId);
});

const badLogin = await req('POST', '/api/auth/login', { email, password: 'wrong-password' });
<<<<<<< HEAD
check('11. progressive failure delay still returns 401 for invalid credentials', () => {
=======
check('10. progressive failure delay still returns 401 for invalid credentials', () => {
>>>>>>> origin/main
  assert.equal(badLogin.status, 401);
});

const revoke = await req('DELETE', `/api/auth/sessions/${sessions.body.sessions[0].id}`, {}, {
  ...loginBearer,
  cookie: `sb_csrf=${loginCookies.sb_csrf}`,
  'x-csrf-token': loginCookies.sb_csrf,
});
const afterRevoke = await req('GET', '/api/auth/me', undefined, loginBearer);
<<<<<<< HEAD
check('12. explicit session revocation invalidates its access token', () => {
=======
check('11. explicit session revocation invalidates its access token', () => {
>>>>>>> origin/main
  assert.equal(revoke.status, 200);
  assert.equal(afterRevoke.status, 401);
});

const auditLogin = await req('POST', '/api/auth/login', { email, password: 'AuthPass123!' });
assert.equal(auditLogin.status, 200);
const audit = await req('GET', '/api/audit?limit=100', undefined, { authorization: `Bearer ${auditLogin.body.accessToken}` });
<<<<<<< HEAD
check('13. security events are written to the audit log', () => {
=======
check('12. security events are written to the audit log', () => {
>>>>>>> origin/main
  const actions = (audit.body.events || []).map((e) => e.action);
  assert.ok(actions.includes('user_signed_up'));
  assert.ok(actions.includes('session_refreshed'));
  assert.ok(actions.includes('refresh_token_reuse_detected'));
  assert.ok(actions.includes('user_logged_in'));
  assert.ok(actions.includes('session_revoked'));
});

console.log(`auth.test.js: ${results.length} checks passed`);
for (const r of results) console.log('  -', r);
server.closeAllConnections?.();
server.close();
if (process.env.AUTH_TEST_MONGO && mongoose.connection.readyState === 1) await mongoose.disconnect();
