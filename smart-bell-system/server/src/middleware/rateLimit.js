import { store } from '../services/store.js';

export function tenantRateLimit({ limit = 30, windowMs = 60000 } = {}) {
  return async (req, res, next) => {
    const tenantId = req.user?.tenantId || 'default-tenant';
    const userId = req.user?.userId || req.ip || 'anon';
    const r = await store.hitUsage(tenantId, userId, limit);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - r.requestCount)));
    if (!r.allowed) return res.status(429).json({ error: 'Rate limit exceeded', retryAfterSeconds: Math.ceil(windowMs/1000) });
    next();
  };
}
