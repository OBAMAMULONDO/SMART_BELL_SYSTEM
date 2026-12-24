import { env } from '../config/env.js';

const sessions = new Map(); // token -> {userId, tenantId, role, name, provider}

export function createSession(payload) {
  const token = Buffer.from(`${Date.now()}:${Math.random()}:${payload.providerId}`).toString('base64url');
  sessions.set(token, payload);
  return token;
}

export function getSession(token) { return sessions.get(token) || null; }
export function deleteSession(token) { sessions.delete(token); }

export function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.cookies?.sb_session;
  const session = token ? getSession(token) : null;
  if (session) { req.user = session; req.authToken = token; return next(); }
  // dev-friendly fallback for local smoke; keeps tenant isolation explicit
  if (env.nodeEnv !== 'production') {
    req.user = { userId: 'dev-admin', tenantId: req.headers['x-tenant-id'] || 'default-tenant', role: 'admin', name: 'Dev Admin', provider: 'dev' };
    return next();
  }
  return res.status(401).json({ error: 'Authentication required' });
}

export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin role required' });
  next();
}
