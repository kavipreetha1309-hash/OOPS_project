import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { env } from './config/env';
import { pool } from './config/db';
import { redis } from './config/redis';
import { attachSocketServer } from './services/socket.service';
import { warmLeaderboardCache } from './services/leaderboard.service';

import authRoutes from './routes/auth.routes';
import challengeRoutes from './routes/challenges.routes';
import submissionRoutes from './routes/submissions.routes';
import leaderboardRoutes from './routes/leaderboard.routes';
import staffRoutes from './routes/staff.routes';

const app = express();
const httpServer = http.createServer(app);

// Security middleware
app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','),
    credentials: true,
  })
);
app.use(express.json({ limit: '256kb' }));

// Tiered rate limiters
const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const submitLimiter = rateLimit({
  windowMs: 60_000,
  max: 15, // Prevent judge queue flooding during Quest events
  message: { error: 'Submission rate limit exceeded. Please wait before submitting again.' },
});

app.use('/api/', apiLimiter);
app.use('/api/submissions', submitLimiter);

// Health & readiness probe
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    const pong = await redis.ping();
    res.json({ status: 'ok', db: 'connected', redis: pong, mode: env.SANDBOX_MODE });
  } catch (err) {
    res.status(503).json({ status: 'degraded', error: (err as Error).message });
  }
});

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/staff', staffRoutes);

// Global error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

// Attach Socket.io with Redis adapter
attachSocketServer(httpServer);

async function bootstrap() {
  await warmLeaderboardCache().catch((e) => console.warn('[Leaderboard Warm Warning]', e.message));
  httpServer.listen(env.PORT, () => {
    console.log(`[MIT Code Quest API] Listening on :${env.PORT} (env=${env.NODE_ENV})`);
  });
}

bootstrap();

// Graceful shutdown
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    console.log(`[API] Received ${sig}, shutting down gracefully...`);
    httpServer.close();
    await pool.end();
    redis.disconnect();
    process.exit(0);
  });
}
