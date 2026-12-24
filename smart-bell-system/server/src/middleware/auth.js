import { randomBytes } from 'node:crypto';
import { env } from '../config/env.js';
import { posthog } from '../config/posthog.js';

const sessions = new Map(); // token -> {userId, tenantId, role, name, provider, providerId, email, expiresAt}
const SESSION_TTL_MS = 1000 * 60 * 60 * 8;

export function createSession(payload) {
  const token = randomBytes(32).toString('base64url');
  sessions.set(token, { ...payload, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

export function getSession(token) {
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) { sessions.delete(token); return null; }
  const { expiresAt, ...publicSession } = session;
  return publicSession;
}

export function deleteSession(token) { sessions.delete(token); }

export function setSessionCookie(res, token) {
  res.cookie('sb_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

export function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.cookies?.sb_session;
  const session = token ? getSession(token) : null;
  if (!session) return res.status(401).json({ error: 'Authentication required' });
  req.user = session;
  req.authToken = token;
  // Bind the authenticated user's stable id to the rest of this request, so every
  // event and exception captured downstream inherits it.
  if (posthog && session.userId) {
    return posthog.withContext({ distinctId: String(session.userId) }, () => next());
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin role required' });
  next();
}
