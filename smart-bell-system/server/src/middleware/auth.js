import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { posthog } from '../config/posthog.js';
import { store } from '../services/store.js';

export const ACCESS_TTL_MS = 1000 * 60 * 10;
export const IDLE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
export const ABSOLUTE_TTL_MS = 1000 * 60 * 60 * 24 * 30;
export const REFRESH_COOKIE = 'sb_refresh';
export const CSRF_COOKIE = 'sb_csrf';

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const sign = (data) => createHmac('sha256', env.sessionSecret).update(data).digest('base64url');

export function hashRefreshToken(token) {
  return createHmac('sha256', env.sessionSecret).update(`refresh:${token}`).digest('hex');
}

export function issueAccessToken(claims) {
  const now = Date.now();
  const payload = { ...claims, iat: now, exp: now + ACCESS_TTL_MS };
  const head = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify(payload));
  return `${head}.${body}.${sign(`${head}.${body}`)}`;
}

export function verifyAccessToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expected = Buffer.from(sign(`${parts[0]}.${parts[1]}`));
  const actual = Buffer.from(parts[2]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (!payload.sid || !payload.exp || Number(payload.exp) <= Date.now()) return null;
    return payload;
  } catch { return null; }
}

export function publicClaims(claims) {
  return {
    id: String(claims.sub),
    tenantId: claims.tid,
    name: claims.name,
    email: claims.email,
    role: claims.role,
    provider: claims.provider,
    sessionId: String(claims.sid),
  };
}

export async function createAuthSession(user, meta = {}, existingFamilyId = '') {
  const now = Date.now();
  const refreshToken = randomBytes(48).toString('base64url');
  const familyId = existingFamilyId || randomBytes(16).toString('hex');
  const csrfToken = randomBytes(24).toString('base64url');
  const claims = {
    sub: String(user._id || user.userId || user.providerId),
    tid: String(user.tenantId || 'default-tenant'),
<<<<<<< HEAD
    role: user.role || 'user',
=======
    role: user.role || 'admin',
>>>>>>> origin/main
    name: user.name || user.email,
    email: user.email,
    provider: user.provider,
    providerId: user.providerId,
  };
  const record = await store.createAuthSession({
    userId: claims.sub,
    tenantId: claims.tid,
    familyId,
    tokenHash: hashRefreshToken(refreshToken),
    idleExpiresAt: new Date(now + IDLE_TTL_MS),
    absoluteExpiresAt: new Date(now + ABSOLUTE_TTL_MS),
    expiresAt: new Date(now + IDLE_TTL_MS),
    userAgent: String(meta.userAgent || ''),
    ip: String(meta.ip || ''),
  });
  const sid = String(record._id);
  const accessToken = issueAccessToken({ sid, ...claims });
  return { accessToken, refreshToken, csrfToken, session: record, claims: { sid, ...claims } };
}

export function setAuthCookies(res, refreshToken, csrfToken) {
  const secure = env.nodeEnv === 'production';
  const opts = {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  };
  res.cookie(REFRESH_COOKIE, refreshToken, { ...opts, maxAge: IDLE_TTL_MS });
  // CSRF token must be readable by JS for double-submit; not HttpOnly by design.
  res.cookie(CSRF_COOKIE, csrfToken, { httpOnly: false, sameSite: 'lax', secure, path: '/', maxAge: IDLE_TTL_MS });
}

export function clearAuthCookies(res) {
  res.clearCookie(REFRESH_COOKIE, { path: '/' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
}

function cookieSafeEqual(a, b) {
  if (!a || !b) return false;
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

const CSRF_EXEMPT_PATHS = new Set([
  '/api/auth/register',
  '/api/auth/login',
  '/api/auth/google/start',
  '/api/auth/github/start',
  '/api/auth/google/callback',
  '/api/auth/github/callback',
  '/api/esp32/ack',
  '/api/esp32/heartbeat',
]);

export function requireCsrf(req, res, next) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  if (CSRF_EXEMPT_PATHS.has(req.path)) return next();
  if (req.headers.authorization) return next();
  if (!cookieSafeEqual(req.headers['x-csrf-token'], req.cookies?.[CSRF_COOKIE])) {
    return res.status(403).json({ error: 'CSRF token missing or invalid' });
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin role required' });
  next();
}

export async function requireAuth(req, res, next) {
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  let session = null;
  if (bearer) {
    const claims = verifyAccessToken(bearer);
    if (!claims) return res.status(401).json({ error: 'Authentication required', code: 'invalid_access_token' });
    const record = await store.getAuthSession(String(claims.sid));
    const now = Date.now();
    if (!record || record.revokedAt || record.familyRevokedAt ||
        new Date(record.idleExpiresAt).getTime() <= now || new Date(record.absoluteExpiresAt).getTime() <= now) {
      return res.status(401).json({ error: 'Authentication required', code: 'session_revoked' });
    }
    session = {
      userId: String(claims.sub),
      tenantId: String(claims.tid),
      role: claims.role,
      name: claims.name,
      provider: claims.provider,
      providerId: claims.providerId,
      email: claims.email,
      sid: String(claims.sid),
    };
  } else {
    const token = String(req.cookies?.[REFRESH_COOKIE] || '');
    const record = token ? await store.getAuthSessionByHash(hashRefreshToken(token)) : null;
    if (!record || record.revokedAt || record.familyRevokedAt) {
      return res.status(401).json({ error: 'Authentication required', code: 'no_active_session' });
    }
    const now = Date.now();
    if (new Date(record.idleExpiresAt).getTime() <= now || new Date(record.absoluteExpiresAt).getTime() <= now) {
      return res.status(401).json({ error: 'Authentication required', code: 'session_expired' });
    }
    session = {
      userId: String(record.userId),
      tenantId: String(record.tenantId),
<<<<<<< HEAD
      role: 'user',
      sid: String(record._id),
    };
    const user = await store.getUserById(session.userId);
    if (user) Object.assign(session, { role: user.role || 'user', name: user.name || user.email, email: user.email, provider: user.provider, providerId: user.providerId });
=======
      role: 'admin',
      sid: String(record._id),
    };
    const user = await store.getUserById(session.userId);
    if (user) Object.assign(session, { role: user.role || 'admin', name: user.name || user.email, email: user.email, provider: user.provider, providerId: user.providerId });
>>>>>>> origin/main
  }
  req.user = session;
  req.authToken = bearer;
  if (posthog && session.userId) {
    return posthog.withContext({ distinctId: String(session.userId) }, () => next());
  }
  return next();
}

export async function rotateRefreshToken(token, meta = {}) {
  const tokenHash = hashRefreshToken(String(token || ''));
  const record = await store.getAuthSessionByHash(tokenHash);
  if (!record) return { status: 401, error: 'Invalid refresh token', code: 'invalid_refresh_token' };
  if (record.revokedAt || record.familyRevokedAt) {
    await store.revokeAuthSessionFamily(String(record.familyId));
    return { status: 401, error: 'Refresh token reuse detected; all sessions in this family revoked', code: 'refresh_token_reuse_detected', tenantId: String(record.tenantId) };
  }
  const now = Date.now();
  if (new Date(record.idleExpiresAt).getTime() <= now || new Date(record.absoluteExpiresAt).getTime() <= now) {
    await store.revokeAuthSession(String(record._id));
    return { status: 401, error: 'Session expired', code: 'session_expired' };
  }
  const user = await store.getUserById(String(record.userId));
  if (!user) return { status: 401, error: 'Account not found', code: 'account_not_found' };
  const rotated = await createAuthSession(user, meta, String(record.familyId));
  const replaced = await store.markAuthSessionRotated(String(record._id), String(rotated.session._id));
  if (!replaced) {
    await store.revokeAuthSessionFamily(String(record.familyId));
    return { status: 401, error: 'Refresh token reuse detected; all sessions in this family revoked', code: 'refresh_token_reuse_detected', tenantId: String(record.tenantId) };
  }
  return { status: 200, ...rotated, familyId: String(record.familyId) };
}
