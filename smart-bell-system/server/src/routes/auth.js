import { Router } from 'express';
import { env } from '../config/env.js';
import { createSession, deleteSession, getSession } from '../middleware/auth.js';
import { store } from '../services/store.js';

export const authRouter = Router();

function safeNext(next, appBaseUrl) {
  if (!next || typeof next !== 'string') return '/dashboard';
  if (next.startsWith('/')) return next;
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

authRouter.get('/auth/:provider/start', (req, res) => {
  const provider = req.params.provider;
  const cfg = oauthConfig(provider);
  if (!cfg) return res.status(404).json({ error: 'Unknown provider' });
  const next = safeNext(req.query.next, env.appBaseUrl);
  const state = Buffer.from(`${provider}:${Date.now()}:${Math.random()}`).toString('base64url');
  stateStore.set(state, { provider, next, created: Date.now() });
  if (!cfg.clientId) {
    // Dev-safe stub: no real OAuth creds configured; simulate callback locally.
    const stubCode = `stub-${provider}`;
    stateStore.set(stubCode, { provider, next, stub: true, created: Date.now() });
    return res.redirect(`${env.apiBaseUrl}/api/auth/${provider}/callback?code=${encodeURIComponent(stubCode)}&state=${encodeURIComponent(state)}`);
  }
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
  // GitHub email may be separate; tolerate missing.
  return data;
}

authRouter.get('/auth/:provider/callback', async (req, res) => {
  const provider = req.params.provider;
  const cfg = oauthConfig(provider);
  if (!cfg) return res.status(404).send('Unknown provider');
  const { code, state, error } = req.query;
  const stateData = state ? stateStore.get(String(state)) : null;
  const next = safeNext(stateData?.next || req.query.next, env.appBaseUrl);
  if (error) return res.redirect(`${env.appBaseUrl}/login?error=${encodeURIComponent(String(error))}`);
  if (!code) return res.redirect(`${env.appBaseUrl}/login?error=missing_code`);
  try {
    let profile;
    const stub = code && stateStore.get(String(code))?.stub;
    if (stub || (!cfg.clientId && env.nodeEnv !== 'production')) {
      profile = { sub: `stub-${provider}-user`, id: `stub-${provider}-user`, email: `${provider}.stub@example.local`, name: `${provider} Stub Admin`, login: `${provider}-stub` };
    } else {
      const token = await exchangeCode(cfg, String(code));
      profile = await fetchUser(cfg, token);
    }
    const user = cfg.mapUser(profile);
    const saved = await store.upsertUser(user);
    const sessionToken = createSession({ userId: String(saved._id || saved.providerId), tenantId: saved.tenantId, role: saved.role, name: saved.name, provider: saved.provider, email: saved.email });
    // HttpOnly cookie + token in query fragment avoided; use cookie and redirect to dashboard.
    res.cookie('sb_session', sessionToken, { httpOnly: true, sameSite: 'lax', secure: env.nodeEnv === 'production', path: '/', maxAge: 1000*60*60*8 });
    // also pass token in URL for SPA local session bootstrap (dev/simple); frontend stores in memory.
    const dest = new URL(next, env.appBaseUrl);
    dest.searchParams.set('session', sessionToken);
    return res.redirect(dest.toString());
  } catch (e) {
    return res.redirect(`${env.appBaseUrl}/login?error=${encodeURIComponent(e.message || 'oauth_failed')}`);
  }
});

authRouter.get('/auth/me', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.cookies?.sb_session || req.query.session;
  const session = token ? getSession(String(token)) : null;
  if (!session) return res.status(401).json({ error: 'Not authenticated' });
  res.json({ user: session });
});

authRouter.post('/auth/logout', (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.cookies?.sb_session;
  if (token) deleteSession(token);
  res.clearCookie('sb_session', { path: '/' });
  res.json({ ok: true });
});
