import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { setupExpressErrorHandler, setupExpressRequestContext } from 'posthog-node';
import { env } from './config/env.js';
import { posthog } from './config/posthog.js';
import { connectDb } from './config/db.js';
import { appLogger } from './config/logger.js';
import { scheduleRouter } from './routes/schedule.js';
import { authRouter } from './routes/auth.js';
import { statusRouter } from './routes/status.js';
import { mcpRouter } from './routes/mcp.js';
import { timetableRouter } from './routes/timetables.js';
import { schedulingRouter } from './routes/scheduling.js';
import { versioningRouter } from './routes/versioning.js';
import { reportsRouter } from './routes/reports.js';
import { deviceRouter, esp32Router, cronDispatchRouter } from './routes/deviceRoutes.js';
import { startBellScheduler } from './services/bellScheduler.js';
import { selfOrigins } from './services/deviceService.js';
import { onboardingRouter } from './routes/onboarding.js';
import { requireCsrf } from './middleware/auth.js';
import { applySecurity, blockSensitiveStatic, errorHandler, notFoundHandler, readLimiter, writeLimiter } from './middleware/security.js';
import { sanitizeRequest } from './middleware/sanitize.js';

export async function createApp() {
  const app = express();
  applySecurity(app);
  app.use(cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (env.corsOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
    maxAge: 600,
  }));
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(blockSensitiveStatic);
  app.use(sanitizeRequest);
  app.use('/api', (req, res, next) => (['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? readLimiter(req, res, next) : writeLimiter(req, res, next)));
  app.use((req, res, next) => {
    req.id = String(req.headers['x-request-id'] || crypto.randomUUID());
    res.setHeader('X-Request-Id', req.id);
    next();
  });

  // minimal cookie parser (no extra dep)
  app.use((req, _res, next) => {
    const header = req.headers.cookie || '';
    req.cookies = Object.fromEntries(header.split(';').map(v=>v.trim()).filter(Boolean).map(p=>{ const i=p.indexOf('='); if (i < 0) return null; return [decodeURIComponent(p.slice(0,i)), decodeURIComponent(p.slice(i+1))]; }).filter(Boolean));
    next();
  });
  app.use(requireCsrf);

  // Binds per-request PostHog context (session/distinct id headers, url, method).
  // requireAuth then overrides the distinct id with the authenticated user's id.
  if (posthog) setupExpressRequestContext(posthog, app);

  const dbMode = await connectDb().catch(() => 'memory');
  app.locals.dbMode = dbMode;

  app.get('/api/health', (req, res) => {
    const requestOrigin = `${req.protocol}://${req.get('host')}`;
    res.json({ ok: true, apiBaseUrl: env.apiBaseUrl, appBaseUrl: env.appBaseUrl, selfOrigins: selfOrigins([requestOrigin]) });
  });
  app.use('/api/esp32', esp32Router);
  app.use('/api/cron', cronDispatchRouter);
  app.use('/api', authRouter);
  app.use('/api', statusRouter);
  app.use('/api', scheduleRouter);
  app.use('/api', mcpRouter);
  app.use('/api', schedulingRouter);
  app.use('/api', versioningRouter);
  app.use('/api', reportsRouter);
  app.use('/api', timetableRouter);
  app.use('/api/device', deviceRouter);
  app.use('/api', onboardingRouter);
  app.use('/api', notFoundHandler);
  app.use(notFoundHandler);

  // Report errors from routes to PostHog, then fall through to the handler below.
  if (posthog) setupExpressErrorHandler(posthog, app);

  app.use(errorHandler);
  return app;
}

let appPromise;
export default function handler(req, res, next) {
  if (!appPromise) appPromise = createApp();
  return appPromise.then((app) => app(req, res, next));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = await createApp();
  if (!process.env.VERCEL) startBellScheduler(10000);
  const server = app.listen(env.port, () => {
    console.log(`smart-bell-server listening on :${env.port} (db=${app.locals.dbMode})`);
    appLogger.info('smart-bell-server started', { port: env.port, db_mode: app.locals.dbMode });
  });

  // Flush PostHog events and logs only at shutdown, with a bounded wait.
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    appLogger.info('smart-bell-server shutting down', { signal });
    server.close();
    Promise.resolve(posthog?.shutdown(3000))
      .catch(() => {})
      .finally(() => process.exit(0));
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
