import { Router } from 'express';
<<<<<<< HEAD
import { randomBytes } from 'node:crypto';
=======
>>>>>>> origin/main
import { env } from '../config/env.js';
import { posthog } from '../config/posthog.js';
import {
  CSRF_COOKIE, REFRESH_COOKIE, clearAuthCookies, createAuthSession,
  publicClaims, requireAuth, rotateRefreshToken, setAuthCookies,hashRefreshToken
} from '../middleware/auth.js';
import { authLimiter, refreshLimiter, } from '../middleware/security.js';
import { store } from '../services/store.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

export const authRouter = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const failures = new Map();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const metaOf = (req) => ({ userAgent: String(req.headers['user-agent'] || '').slice(0, 240), ip: String(req.ip || req.socket?.remoteAddress || '') });
const actorOf = (req, user) => String(user?.email || user?.name || req.body?.email || 'system');

function failureKey(req, email) {
  return `${String(req.ip || req.socket?.remoteAddress || '')}:${String(email || '').toLowerCase()}`;
}

async function progressiveDelay(req, email) {
  const k = failureKey(req, email);
  const count = Number(failures.get(k) || 0) + 1;
  failures.set(k, count);
  const delay = Math.min(150 * (2 ** Math.min(count - 1, 6)), 5000);
  if (delay > 150) await sleep(delay);
}

async function auditAuth(req, user, action, entityId, detail = {}) {
  await store.recordAudit({
    tenantId: user?.tenantId || 'default-tenant',
    actor: actorOf(req, user),
    action,
    entityType: 'session',
    entityId: String(entityId || ''),
    detail: { ...metaOf(req), ...detail },
  });
}

function safeNext(next, appBaseUrl) {
  if (!next || typeof next !== 'string') return '/dashboard';
  if (next.startsWith('/') && !next.startsWith('//')) return next;
  try {
    const u = new URL(next);
    const base = new URL(appBaseUrl);
    if (u.origin === base.origin) return u.pathname + u.search + u.hash;
  } catch {}
  return '/dashboard';
}

function oauthConfig(provider) {
  if (provider === 'google') {
    return {
      clientId: env.googleClientId,
      clientSecret: env.googleClientSecret,
      redirectUri: env.googleRedirectUri,
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      userUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
      scope: 'openid email profile',
      mapUser: (d) => ({ provider: 'google', providerId: d.sub, email: d.email || '', name: d.name || d.email || 'Google User', role: 'user', tenantId: 'default-tenant' }),
    };
  }
  if (provider === 'github') {
    return {
      clientId: env.githubClientId,
      clientSecret: env.githubClientSecret,
      redirectUri: env.githubRedirectUri,
      authUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      userUrl: 'https://api.github.com/user',
      scope: 'read:user user:email',
      mapUser: (d) => ({ provider: 'github', providerId: String(d.id), email: d.email || '', name: d.name || d.login || 'GitHub User', role: 'user', tenantId: 'default-tenant' }),
    };
  }
  return null;
}

const stateStore = new Map();
<<<<<<< HEAD
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function stateCookieName(state) {
  return `sb_oauth_${state}`;
}

function stateCookieOptions(provider) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: `/api/auth/${provider}/callback`,
  };
}

=======

>>>>>>> origin/main
function identifyUser(bundle) {
  if (!posthog || !bundle?.claims?.sub) return;
  posthog.identify({
    distinctId: String(bundle.claims.sub),
    properties: {
      email: bundle.claims.email,
      name: bundle.claims.name,
      role: bundle.claims.role,
      provider: bundle.claims.provider,
      tenant_id: bundle.claims.tid,
    },
  });
}

function authResponse(res, bundle, status = 200) {
  setAuthCookies(res, bundle.refreshToken, bundle.csrfToken);
  res.status(status).json({
    user: publicClaims(bundle.claims),
    accessToken: bundle.accessToken,
    csrfToken: bundle.csrfToken,
    ok: true,
  });
}

authRouter.get('/auth/csrf', (req, res) => {
  res.json({ csrfToken: req.cookies?.[CSRF_COOKIE] || '' });
});

authRouter.get('/auth/:provider/start', (req, res) => {
  const provider = req.params.provider;
  const cfg = oauthConfig(provider);
  if (!cfg) return res.status(404).json({ error: 'Unknown provider' });
  if (!cfg.clientId || !cfg.clientSecret) {
    return res.redirect(`${env.appBaseUrl}/login?error=oauth_not_configured`);
  }
  const next = safeNext(req.query.next, env.appBaseUrl);
  const state = randomBytes(32).toString('base64url');
  for (const [key, value] of stateStore) {
    if (Date.now() - value.created > OAUTH_STATE_TTL_MS) stateStore.delete(key);
  }
  stateStore.set(state, { provider, next, created: Date.now() });
  const u = new URL(cfg.authUrl);
  u.searchParams.set('client_id', cfg.clientId);
  u.searchParams.set('redirect_uri', cfg.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', cfg.scope);
  u.searchParams.set('state', state);
  if (provider === 'google') { u.searchParams.set('access_type', 'offline'); u.searchParams.set('prompt', 'consent'); }
  res.cookie(stateCookieName(state), state, { ...stateCookieOptions(provider), maxAge: OAUTH_STATE_TTL_MS });
  res.redirect(u.toString());
});

async function exchangeCode(cfg, code) {
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    code,
    redirect_uri: cfg.redirectUri,
    grant_type: 'authorization_code',
  });
  const r = await fetch(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'Accept': 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const data = await r.json();
  if (!r.ok || !data.access_token) throw new Error(data.error_description || data.error || 'OAuth token exchange failed');
  return data.access_token;
}

async function fetchUser(cfg, accessToken) {
  const r = await fetch(cfg.userUrl, { headers: { 'Accept': 'application/json', 'Authorization': `Bearer ${accessToken}`, 'User-Agent': 'smart-bell-system' } });
  const data = await r.json();
  if (!r.ok) throw new Error('Failed to fetch OAuth profile');
  return data;
}

authRouter.get('/auth/:provider/callback', async (req, res) => {
  const provider = req.params.provider;
  const cfg = oauthConfig(provider);
  if (!cfg) return res.status(404).send('Unknown provider');
  if (!cfg.clientId || !cfg.clientSecret) {
    return res.redirect(`${env.appBaseUrl}/login?error=oauth_not_configured`);
  }
  const { code, state, error } = req.query;
  const stateValue = typeof state === 'string' && /^[A-Za-z0-9_-]{43}$/.test(state) ? state : '';
  const stateData = stateValue ? stateStore.get(stateValue) : null;
  const cookieName = stateValue ? stateCookieName(stateValue) : '';
  const stateCookie = cookieName ? req.cookies?.[cookieName] : '';
  if (cookieName) res.clearCookie(cookieName, stateCookieOptions(provider));
  const expiredState = stateData && Date.now() - stateData.created > OAUTH_STATE_TTL_MS;
  if (expiredState) stateStore.delete(stateValue);
  if (!stateData || stateData.provider !== provider || expiredState || stateCookie !== stateValue) {
    return res.redirect(`${env.appBaseUrl}/login?error=invalid_oauth_state`);
  }
  stateStore.delete(stateValue);
  const next = safeNext(stateData.next, env.appBaseUrl);
  if (error) return res.redirect(`${env.appBaseUrl}/login?error=${encodeURIComponent(String(error))}`);
  if (!code) return res.redirect(`${env.appBaseUrl}/login?error=invalid_oauth_state`);
  try {
    const token = await exchangeCode(cfg, String(code));
    const profile = await fetchUser(cfg, token);
    const user = cfg.mapUser(profile);
    if (!user.providerId || !user.email) throw new Error('oauth_profile_incomplete');
    const saved = await store.upsertUser(user);
    const bundle = await createAuthSession(saved, metaOf(req));
    setAuthCookies(res, bundle.refreshToken, bundle.csrfToken);
    identifyUser(bundle);
    await auditAuth(req, saved, 'user_logged_in', bundle.session._id, { provider });
    posthog?.capture({ distinctId: bundle.claims.sub, event: 'user_logged_in', properties: { provider } });
<<<<<<< HEAD
=======
    stateStore.delete(String(state));
>>>>>>> origin/main
    return res.redirect(new URL(next, env.appBaseUrl).toString());
  } catch (e) {
    return res.redirect(`${env.appBaseUrl}/login?error=${encodeURIComponent(e.message || 'oauth_failed')}`);
  }
});

authRouter.post('/auth/register', authLimiter, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!name || name.length < 2) return res.status(400).json({ error: 'Enter your name' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (await store.getUserByEmail(email)) return res.status(409).json({ error: 'An account with this email already exists' });
  const { passwordSalt, passwordHash } = await hashPassword(password);
  const saved = await store.createLocalUser({
    provider: 'local',
    providerId: email,
    email,
    name,
    role: 'user',
    tenantId: 'default-tenant',
    passwordHash,
    passwordSalt,
  });
  if (!saved) return res.status(409).json({ error: 'An account with this email already exists' });
  const bundle = await createAuthSession(saved, metaOf(req));
  identifyUser(bundle);
  await auditAuth(req, saved, 'user_signed_up', bundle.session._id, { provider: 'local' });
  posthog?.capture({ distinctId: bundle.claims.sub, event: 'user_signed_up', properties: { provider: 'local' } });
  authResponse(res, bundle, 201);
});

authRouter.post('/auth/login', authLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!EMAIL_RE.test(email) || !password) return res.status(400).json({ error: 'Enter your email and password' });
  const user = await store.getUserByProvider('local', email);
  if (!user || !(await verifyPassword(password, user.passwordSalt, user.passwordHash))) {
    await progressiveDelay(req, email);
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  failures.delete(failureKey(req, email));
  const bundle = await createAuthSession(user, metaOf(req));
  identifyUser(bundle);
  await auditAuth(req, user, 'user_logged_in', bundle.session._id, { provider: 'local' });
  posthog?.capture({ distinctId: bundle.claims.sub, event: 'user_logged_in', properties: { provider: 'local' } });
  authResponse(res, bundle);
});

authRouter.post('/auth/refresh', refreshLimiter, async (req, res) => {
  const token = String(req.cookies?.[REFRESH_COOKIE] || req.body?.refreshToken || '');
  if (!token) return res.status(401).json({ error: 'Refresh token required', code: 'missing_refresh_token' });
  const result = await rotateRefreshToken(token, metaOf(req));
  if (result.status !== 200) {
    clearAuthCookies(res);
    if (result.code === 'refresh_token_reuse_detected') {
      await store.recordAudit({ tenantId: String(result.tenantId || 'default-tenant'), actor: 'system', action: 'refresh_token_reuse_detected', entityType: 'session', entityId: '', detail: metaOf(req) });
    }
    return res.status(result.status).json({ error: result.error, code: result.code });
  }
  const user = await store.getUserById(result.claims.sub);
  if (user) identifyUser(result);
  await auditAuth(req, user || { tenantId: result.claims.tid, email: result.claims.email }, 'session_refreshed', result.session._id, { familyId: result.familyId });
  authResponse(res, result);
});

authRouter.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicClaims(req.user) });
});

authRouter.get('/auth/sessions', requireAuth, async (req, res) => {
  const sessions = await store.listAuthSessions(req.user.userId);
  res.json({
    sessions: sessions.map((s) => ({
      id: String(s._id),
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt || null,
      idleExpiresAt: s.idleExpiresAt,
      absoluteExpiresAt: s.absoluteExpiresAt,
      userAgent: s.userAgent || '',
      ip: s.ip || '',
      current: String(s._id) === String(req.user.sid),
    })),
  });
});

authRouter.delete('/auth/sessions/:id', requireAuth, async (req, res) => {
  const record = await store.getAuthSession(req.params.id);
  if (!record || String(record.userId) !== String(req.user.userId)) {
    return res.status(404).json({ error: 'Session not found' });
  }
  await store.revokeAuthSession(req.params.id);
  await auditAuth(req, req.user, 'session_revoked', req.params.id, {});
  res.json({ ok: true });
});

authRouter.post('/auth/logout', async (req, res) => {
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const cookieToken = String(req.cookies?.[REFRESH_COOKIE] || '');
  if (cookieToken) {
    const record = await store.getAuthSessionByHash(hashRefreshToken(cookieToken));
    if (record && !record.revokedAt && !record.familyRevokedAt) {
      await store.revokeAuthSessionFamily(String(record.familyId));
      await auditAuth(req, req.user, 'user_logged_out', record._id, {});
    }
  }
  if (bearer && req.headers.authorization) {
    const { verifyAccessToken } = await import('../middleware/auth.js');
    const claims = verifyAccessToken(bearer);
    if (claims) await store.revokeAuthSession(String(claims.sid));
  }
  clearAuthCookies(res);
  res.json({ ok: true });
});
