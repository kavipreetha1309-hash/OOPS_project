import IORedis from 'ioredis';
import { env } from './env';

export const redis = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null, // Required for BullMQ
  enableReadyCheck: false,
});

export const redisPub = redis.duplicate();
export const redisSub = redis.duplicate();

export const VERDICT_CHANNEL = 'cq:submission:events';
export const JUDGE_QUEUE_NAME = 'judge-queue';

redis.on('error', (err) => console.error('[Redis Error]', err));
