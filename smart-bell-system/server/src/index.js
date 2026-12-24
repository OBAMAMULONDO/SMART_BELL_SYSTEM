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
import { requireCsrf } from './middleware/auth.js';

export async function createApp() {
  const app = express();
  app.use(cors({ origin: env.appBaseUrl, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  // minimal cookie parser (no extra dep)
  app.use((req, _res, next) => {
    const header = req.headers.cookie || '';
    req.cookies = Object.fromEntries(header.split(';').map(v=>v.trim()).filter(Boolean).map(p=>{ const i=p.indexOf('='); return [decodeURIComponent(p.slice(0,i)), decodeURIComponent(p.slice(i+1))]; }));
    next();
  });
  app.use(requireCsrf);

  // Binds per-request PostHog context (session/distinct id headers, url, method).
  // requireAuth then overrides the distinct id with the authenticated user's id.
  if (posthog) setupExpressRequestContext(posthog, app);

  const dbMode = await connectDb().catch(() => 'memory');
  app.locals.dbMode = dbMode;

  app.get('/api/health', (_req, res) => res.json({ ok: true, dbMode }));
  app.use('/api', authRouter);
  app.use('/api', statusRouter);
  app.use('/api', scheduleRouter);
  app.use('/api', mcpRouter);
  app.use('/api', schedulingRouter);
  app.use('/api', versioningRouter);
  app.use('/api', timetableRouter);

  // Report errors from routes to PostHog, then fall through to the handler below.
  if (posthog) setupExpressErrorHandler(posthog, app);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = await createApp();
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
