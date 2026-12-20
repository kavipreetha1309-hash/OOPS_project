import { Queue } from 'bullmq';
import { redis, JUDGE_QUEUE_NAME } from '../config/redis';

export interface JudgeJobPayload {
  submissionId: number;
  userId: string;
  challengeId: number;
  language: 'cpp17';
  sourceCode: string;
  timeLimitMs: number;
  memoryLimitKb: number;
  isSampleRun?: boolean;
  priority?: 'quest' | 'practice';
}

export const judgeQueue = new Queue<JudgeJobPayload>(JUDGE_QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 1500 },
    removeOnComplete: { age: 3600, count: 1000 },
    removeOnFail: { age: 86400, count: 500 },
  },
});

export async function enqueueJudgeJob(payload: JudgeJobPayload) {
  const priority = payload.priority === 'quest' ? 1 : 5;
  return judgeQueue.add(`sub-${payload.submissionId}`, payload, {
    jobId: `submission-${payload.submissionId}`,
    priority,
  });
}
