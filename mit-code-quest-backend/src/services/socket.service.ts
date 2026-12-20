import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import jwt from 'jsonwebtoken';
import { redisPub, redisSub, VERDICT_CHANNEL } from '../config/redis';
import { env } from '../config/env';
import type { AuthClaims } from '../middleware/auth';

export interface VerdictEvent {
  type: 'submission:status' | 'submission:verdict';
  submissionId: number;
  userId: string;
  verdict: string;
  passedTests?: number;
  totalTests?: number;
  pointsAwarded?: number;
  runtimeMs?: number;
  memoryKb?: number;
  errorMessage?: string;
  compilerOutput?: string;
  isFirstBlood?: boolean;
  testResults?: Array<{
    index: number;
    status: string;
    runtimeMs: number;
    memoryKb: number;
    actualOutput: string;
    expectedPreview?: string;
    isSample: boolean;
  }>;
}

let ioInstance: SocketIOServer | null = null;

export function attachSocketServer(httpServer: http.Server): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','),
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  // Multi-node scaling: synchronize rooms & broadcasts across API pods via Redis
  io.adapter(createAdapter(redisPub, redisSub));

  // Verify JWT on WebSocket handshake
  io.use((socket, next) => {
    const token = (socket.handshake.auth?.token as string) || '';
    if (!token) {
      return next(new Error('Unauthorized: missing JWT token'));
    }
    try {
      const claims = jwt.verify(token, env.JWT_SECRET) as AuthClaims;
      socket.data.user = claims;
      return next();
    } catch {
      return next(new Error('Unauthorized: invalid JWT token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as AuthClaims;
    // Personal room for all verdict notifications for this user
    socket.join(`user:${user.sub}`);

    if (user.role === 'STAFF') {
      socket.join('staff:telemetry');
    }

    socket.on('submission:subscribe', (submissionId: number | string) => {
      const id = Number(submissionId);
      if (Number.isInteger(id) && id > 0) {
        socket.join(`submission:${id}`);
      }
    });

    socket.on('leaderboard:subscribe', () => {
      socket.join('leaderboard:live');
    });
  });

  // Subscribe to Redis Pub/Sub channel emitted by Judge Worker nodes
  const eventSub = redisSub.duplicate();
  eventSub.subscribe(VERDICT_CHANNEL, (err) => {
    if (err) console.error('[Socket.io] Failed to subscribe to verdict channel:', err);
  });

  eventSub.on('message', (channel, raw) => {
    if (channel !== VERDICT_CHANNEL) return;
    try {
      const evt = JSON.parse(raw) as VerdictEvent;
      io.to(`submission:${evt.submissionId}`).to(`user:${evt.userId}`).emit(evt.type, evt);

      // Push live telemetry updates to connected Staff Dashboards
      if (evt.type === 'submission:verdict') {
        io.to('staff:telemetry').emit('telemetry:submission', {
          submissionId: evt.submissionId,
          verdict: evt.verdict,
          runtimeMs: evt.runtimeMs,
          pointsAwarded: evt.pointsAwarded,
        });
        if (evt.verdict === 'ACCEPTED' && (evt.pointsAwarded ?? 0) > 0) {
          io.to('leaderboard:live').emit('leaderboard:updated', { submissionId: evt.submissionId });
        }
      }
    } catch (e) {
      console.error('[Socket.io] Malformed verdict event:', e);
    }
  });

  ioInstance = io;
  return io;
}

export async function publishVerdictEvent(evt: VerdictEvent) {
  await redisPub.publish(VERDICT_CHANNEL, JSON.stringify(evt));
}

export function getIO() {
  return ioInstance;
}
