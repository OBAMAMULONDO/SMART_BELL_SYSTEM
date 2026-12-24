import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { posthog } from '../config/posthog.js';
import { createSession, deleteSession, getSession, setSessionCookie } from '../middleware/auth.js';
import { store } from '../services/store.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

export const authRouter = Router();

const emailLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Try again shortly.' },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
      mapUser: (d) => ({ provider: 'google', providerId: d.sub, email: d.email || '', name: d.name || d.email || 'Google User', role: 'admin', tenantId: 'default-tenant' }),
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
      mapUser: (d) => ({ provider: 'github', providerId: String(d.id), email: d.email || '', name: d.name || d.login || 'GitHub User', role: 'admin', tenantId: 'default-tenant' }),
    };
  }
  return null;
}

const stateStore = new Map(); // state -> {provider,next,created}

function sessionFromUser(user) {
  return {
    userId: String(user._id || user.providerId),
    tenantId: user.tenantId || 'default-tenant',
    role: user.role || 'admin',
    name: user.name || user.email,
    provider: user.provider,
    providerId: user.providerId,
    email: user.email,
  };
}

// Link the stable user id to its person profile; PII goes on the person, not on events.
function identifyUser(session) {
  if (!posthog || !session?.userId) return;
  posthog.identify({
    distinctId: String(session.userId),
    properties: {
      email: session.email,
      name: session.name,
      role: session.role,
      provider: session.provider,
      tenant_id: session.tenantId,
    },
  });
}

function publicUser(session) {
  return { id: session.userId, name: session.name, email: session.email, role: session.role, provider: session.provider };
}

authRouter.get('/auth/:provider/start', (req, res) => {
  const provider = req.params.provider;
  const cfg = oauthConfig(provider);
  if (!cfg) return res.status(404).json({ error: 'Unknown provider' });
  if (!cfg.clientId || !cfg.clientSecret) {
    return res.redirect(`${env.appBaseUrl}/login?error=oauth_not_configured`);
  }
  const next = safeNext(req.query.next, env.appBaseUrl);
  const state = Buffer.from(`${provider}:${Date.now()}:${Math.random()}`).toString('base64url');
  stateStore.set(state, { provider, next, created: Date.now() });
  const u = new URL(cfg.authUrl);
  u.searchParams.set('client_id', cfg.clientId);
  u.searchParams.set('redirect_uri', cfg.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('scope', cfg.scope);
  u.searchParams.set('state', state);
  if (provider === 'google') { u.searchParams.set('access_type', 'offline'); u.searchParams.set('prompt', 'consent'); }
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
  const stateData = state ? stateStore.get(String(state)) : null;
  const next = safeNext(stateData?.next || req.query.next, env.appBaseUrl);
  if (error) return res.redirect(`${env.appBaseUrl}/login?error=${encodeURIComponent(String(error))}`);
  if (!code || !stateData || stateData.provider !== provider) {
    return res.redirect(`${env.appBaseUrl}/login?error=invalid_oauth_state`);
  }
  try {
    const token = await exchangeCode(cfg, String(code));
    const profile = await fetchUser(cfg, token);
    const user = cfg.mapUser(profile);
    if (!user.providerId || !user.email) throw new Error('oauth_profile_incomplete');
    const saved = await store.upsertUser(user);
    const oauthSession = sessionFromUser(saved);
    const sessionToken = createSession(oauthSession);
    setSessionCookie(res, sessionToken);
    identifyUser(oauthSession);
    posthog?.capture({ distinctId: oauthSession.userId, event: 'user_logged_in', properties: { provider } });
    stateStore.delete(String(state));
    return res.redirect(new URL(next, env.appBaseUrl).toString());
  } catch (e) {
    return res.redirect(`${env.appBaseUrl}/login?error=${encodeURIComponent(e.message || 'oauth_failed')}`);
  }
});

authRouter.post('/auth/register', emailLimiter, async (req, res) => {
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
    role: 'admin',
    tenantId: 'default-tenant',
    passwordHash,
    passwordSalt,
  });
  if (!saved) return res.status(409).json({ error: 'An account with this email already exists' });
  const session = sessionFromUser(saved);
  setSessionCookie(res, createSession(session));
  identifyUser(session);
  posthog?.capture({ distinctId: session.userId, event: 'user_signed_up', properties: { provider: 'local' } });
  res.status(201).json({ user: publicUser(session), ok: true });
});

authRouter.post('/auth/login', emailLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!EMAIL_RE.test(email) || !password) return res.status(400).json({ error: 'Enter your email and password' });
  const user = await store.getUserByProvider('local', email);
  if (!user || !(await verifyPassword(password, user.passwordSalt, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const session = sessionFromUser(user);
  setSessionCookie(res, createSession(session));
  identifyUser(session);
  posthog?.capture({ distinctId: session.userId, event: 'user_logged_in', properties: { provider: 'local' } });
  res.json({ user: publicUser(session), ok: true });
});

authRouter.get('/auth/me', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.cookies?.sb_session;
  const session = token ? getSession(String(token)) : null;
  if (!session) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ user: publicUser(session) });
});

authRouter.post('/auth/logout', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.cookies?.sb_session;
  if (token) deleteSession(token);
  res.clearCookie('sb_session', { path: '/' });
  res.json({ ok: true });
});
