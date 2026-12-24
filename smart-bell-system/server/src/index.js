import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { connectDb } from './config/db.js';
import { scheduleRouter } from './routes/schedule.js';
import { authRouter } from './routes/auth.js';
import { statusRouter } from './routes/status.js';
import { mcpRouter } from './routes/mcp.js';
import { timetableRouter } from './routes/timetables.js';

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

  const dbMode = await connectDb().catch(() => 'memory');
  app.locals.dbMode = dbMode;

  app.get('/api/health', (_req, res) => res.json({ ok: true, dbMode }));
  app.use('/api', authRouter);
  app.use('/api', statusRouter);
  app.use('/api', scheduleRouter);
  app.use('/api', mcpRouter);
  app.use('/api', timetableRouter);

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });
  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const app = await createApp();
  app.listen(env.port, () => {
    console.log(`smart-bell-server listening on :${env.port} (db=${app.locals.dbMode})`);
  });
}
