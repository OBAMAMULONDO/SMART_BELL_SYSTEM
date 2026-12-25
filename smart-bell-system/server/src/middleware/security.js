import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

export function applySecurity(app) {
  app.disable('x-powered-by');
  if (env.trustProxy) app.set('trust proxy', env.trustProxy);
  app.use(helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        connectSrc: ["'self'", ...(env.posthogApiHost ? [env.posthogApiHost] : [])],
      },
    },
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-site' },
  }));
  app.use((req, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    next();
  });
}

const json429 = (message) => (_req, res) => res.status(429).json({ error: message, code: 'rate_limited' });
const key = (prefix) => (req) => `${prefix}:${req.ip}:${req.user?.tenantId || 'anon'}`;

export const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false, handler: json429('Too many authentication attempts. Try again later.') });
export const refreshLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false, handler: json429('Too many session refresh attempts. Try again later.') });
export const writeLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false, keyGenerator: key('write'), handler: json429('Too many requests. Please slow down.') });
export const readLimiter = rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false, keyGenerator: key('read'), handler: json429('Too many requests. Please slow down.') });

export function blockSensitiveStatic(req, res, next) {
  const p = String(req.path || '').toLowerCase();
  if (p === '/.env' || p.startsWith('/.env.') || p.includes('/.git') || p.endsWith('.map')) {
    return res.status(404).json({ error: 'Not found' });
  }
  next();
}

export function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Not found' });
}

export function errorHandler(err, req, res, _next) {
  const status = Number(err.status || err.statusCode || 500);
  const safeStatus = status >= 400 && status < 600 ? status : 500;
  const requestId = req.id || req.headers['x-request-id'] || undefined;
  const safeMessage = safeStatus === 429 ? 'Too many requests. Please slow down.'
    : safeStatus === 400 ? 'Invalid request.'
    : safeStatus === 401 ? 'Authentication required.'
    : safeStatus === 403 ? 'Access denied.'
    : safeStatus === 404 ? 'Not found.'
    : safeStatus === 409 ? 'Conflict.'
    : safeStatus === 413 ? 'Request too large.'
    : safeStatus === 422 ? 'Request could not be processed.'
    : 'An unexpected error occurred. Please try again later.';
  // Log only safe metadata; never secrets/tokens/body credentials.
  console.error('[request-error]', { requestId, status: safeStatus, method: req.method, path: req.originalUrl, name: err?.name, code: err?.code, message: String(err?.message || 'error').slice(0, 200) });
  if (res.headersSent) return;
  res.status(safeStatus).json({ error: safeMessage, ...(requestId ? { requestId } : {}) });
}
