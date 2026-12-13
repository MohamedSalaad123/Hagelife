import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { initDatabase } from './server/db.ts';
import authRouter from './server/routes/auth.ts';
import dashboardRouter from './server/routes/dashboard.ts';
import {
  debtsRouter,
  expensesRouter,
  incomeRouter,
  reportsRouter,
  savingsRouter,
  walletsRouter,
} from './server/routes/finance.ts';
import { fitnessRouter, healthRouter, nutritionRouter } from './server/routes/health.ts';
import { goalsRouter, habitsRouter, notesRouter, tasksRouter } from './server/routes/life.ts';
import settingsRouter from './server/routes/settings.ts';
import notificationsRouter from './server/routes/notifications.ts';
import vaultRouter from './server/routes/vault.ts';
import { prayersRouter, tasbihRouter, worshipHabitsRouter } from './server/routes/worship.ts';

async function startServer() {
  await initDatabase();

  const app = express();
  const httpServer = http.createServer(app);
  app.set('trust proxy', 1);
  const defaultJsonParser = express.json({ limit: '5mb' });
  const vaultJsonParser = express.json({ limit: '15mb' });
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/vault')) {
      vaultJsonParser(req, res, next);
      return;
    }
    defaultJsonParser(req, res, next);
  });

  app.get('/api/health-check', (_req, res) => {
    res.json({ ok: true, timezone: 'Africa/Mogadishu' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/income', incomeRouter);
  app.use('/api/expenses', expensesRouter);
  app.use('/api/wallets', walletsRouter);
  app.use('/api/savings', savingsRouter);
  app.use('/api/debts', debtsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/tasbih', tasbihRouter);
  app.use('/api/prayers', prayersRouter);
  app.use('/api/worship', worshipHabitsRouter);
  app.use('/api/tasks', tasksRouter);
  app.use('/api/habits', habitsRouter);
  app.use('/api/goals', goalsRouter);
  app.use('/api/notes', notesRouter);
  app.use('/api/health', healthRouter);
  app.use('/api/fitness', fitnessRouter);
  app.use('/api/nutrition', nutritionRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/vault', vaultRouter);

  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err) {
      const errType = (err as { type?: string }).type;
      if (errType === 'entity.too.large') {
        res.status(413).json({ error: 'Uploaded file payload is too large. Maximum file size is 8 MB.' });
        return;
      }
      if (errType === 'entity.parse.failed') {
        res.status(400).json({ error: 'Invalid JSON request body.' });
        return;
      }
    }
    next(err);
  });

  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (isProd) {
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`HageLife server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
