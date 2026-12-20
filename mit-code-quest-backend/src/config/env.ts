import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('*'),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default('12h'),
  ADMIN_SECRET_KEY: z.string().min(16),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  WORKER_NODE_ID: z.string().default(`judge-worker-${process.pid}`),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(4),
  SANDBOX_MODE: z.enum(['docker', 'isolate']).default('docker'),
  JUDGE_DOCKER_IMAGE: z.string().default('mit-codequest/cpp-sandbox:latest'),
  JUDGE_SECCOMP_PATH: z.string().default('./sandbox/seccomp-cpp.json'),
  JUDGE_MAX_SOURCE_BYTES: z.coerce.number().int().positive().default(65536),
  JUDGE_MAX_OUTPUT_BYTES: z.coerce.number().int().positive().default(65536),
  JUDGE_COMPILE_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  LEGACY_DATA_DIR: z.string().default('../mit-code-quest/data'),
});

export const env = EnvSchema.parse(process.env);
