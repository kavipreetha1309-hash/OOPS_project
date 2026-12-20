import { Worker, Job } from 'bullmq';
import { redis, JUDGE_QUEUE_NAME } from '../config/redis';
import { env } from '../config/env';
import { query, withTransaction } from '../config/db';
import { publishVerdictEvent } from '../services/socket.service';
import { recordLeaderboardScore } from '../services/leaderboard.service';
import type { JudgeJobPayload } from '../services/queue.service';
import { runInDockerSandbox, TestCaseSpec } from './sandbox.runner';

async function processSubmissionJob(job: Job<JudgeJobPayload>) {
  const { submissionId, userId, challengeId, sourceCode, timeLimitMs, memoryLimitKb } = job.data;

  // Notify client immediately via Socket.io that judging has started
  await query(
    `UPDATE submissions SET verdict = 'JUDGING', worker_node_id = $1 WHERE id = $2`,
    [env.WORKER_NODE_ID, submissionId]
  );
  await publishVerdictEvent({
    type: 'submission:status',
    submissionId,
    userId,
    verdict: 'JUDGING',
  });

  // Load test cases from PostgreSQL
  const tcRes = await query<{
    id: number; ordinal: number; input_data: string; expected_output: string; is_sample: boolean;
  }>(
    `SELECT id, ordinal, input_data, expected_output, is_sample
     FROM test_cases WHERE challenge_id = $1 ORDER BY ordinal ASC`,
    [challengeId]
  );

  const testCases: TestCaseSpec[] = tcRes.rows.map((r) => ({
    id: r.id,
    ordinal: r.ordinal,
    inputData: r.input_data,
    expectedOutput: r.expected_output,
    isSample: r.is_sample,
  }));

  // Execute in hardened Docker / seccomp sandbox
  const outcome = await runInDockerSandbox(submissionId, sourceCode, testCases, timeLimitMs, memoryLimitKb);

  // Atomically persist results, guard duplicate XP, detect First Blood, and update streaks
  let pointsAwarded = 0;
  let isFirstBlood = false;
  let updatedPoints = 0;
  let updatedSolved = 0;
  let updatedStreak = 0;

  await withTransaction(async (client) => {
    for (const tr of outcome.testResults) {
      await client.query(
        `INSERT INTO submission_test_results
           (submission_id, test_case_id, case_index, status, runtime_ms, memory_kb, actual_output, expected_preview, is_sample)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          submissionId, tr.testCaseId, tr.caseIndex, tr.status,
          tr.runtimeMs, tr.memoryKb, tr.actualOutput, tr.expectedPreview, tr.isSample,
        ]
      );
    }

    if (outcome.verdict === 'ACCEPTED') {
      // Idempotent check: only award XP the first time this user solves this challenge
      const alreadyRes = await client.query(
        'SELECT 1 FROM user_challenge_solves WHERE user_id = $1 AND challenge_id = $2',
        [userId, challengeId]
      );

      if (alreadyRes.rowCount === 0) {
        const chPts = await client.query<{ points: number }>('SELECT points FROM challenges WHERE id = $1', [challengeId]);
        pointsAwarded = chPts.rows[0]?.points ?? 0;

        // Detect First Blood (first ACCEPTED solve on this challenge globally)
        const fbCheck = await client.query(
          'SELECT 1 FROM user_challenge_solves WHERE challenge_id = $1 LIMIT 1',
          [challengeId]
        );
        isFirstBlood = fbCheck.rowCount === 0;

        await client.query(
          `INSERT INTO user_challenge_solves (user_id, challenge_id, first_submission_id, best_runtime_ms, is_first_blood)
           VALUES ($1, $2, $3, $4, $5)`,
          [userId, challengeId, submissionId, outcome.runtimeMs, isFirstBlood]
        );

        const usrUpd = await client.query<{ points: number; solved_challenges: number; current_streak: number }>(
          `UPDATE users
           SET points = points + $1,
               solved_challenges = solved_challenges + 1,
               current_streak = CASE
                 WHEN last_solved_date = CURRENT_DATE THEN current_streak
                 WHEN last_solved_date = CURRENT_DATE - 1 THEN current_streak + 1
                 ELSE 1
               END,
               longest_streak = GREATEST(longest_streak, CASE
                 WHEN last_solved_date = CURRENT_DATE THEN current_streak
                 WHEN last_solved_date = CURRENT_DATE - 1 THEN current_streak + 1
                 ELSE 1
               END),
               last_solved_date = CURRENT_DATE
           WHERE id = $2
           RETURNING points, solved_challenges, current_streak`,
          [pointsAwarded, userId]
        );
        updatedPoints = usrUpd.rows[0].points;
        updatedSolved = usrUpd.rows[0].solved_challenges;
        updatedStreak = usrUpd.rows[0].current_streak;
      } else {
        await client.query(
          `UPDATE user_challenge_solves
           SET best_runtime_ms = LEAST(NULLIF(best_runtime_ms, 0), $1)
           WHERE user_id = $2 AND challenge_id = $3`,
          [outcome.runtimeMs, userId, challengeId]
        );
      }
    }

    await client.query(
      `UPDATE submissions
       SET verdict = $1, passed_tests = $2, total_tests = $3, points_awarded = $4,
           runtime_ms = $5, memory_kb = $6, compiler_output = $7, error_message = $8,
           worker_node_id = $9, judged_at = NOW()
       WHERE id = $10`,
      [
        outcome.verdict, outcome.passedTests, outcome.totalTests, pointsAwarded,
        outcome.runtimeMs, outcome.memoryKb, outcome.compilerOutput, outcome.errorMessage,
        env.WORKER_NODE_ID, submissionId,
      ]
    );
  });

  // Update Redis leaderboard sorted set in O(log N)
  if (pointsAwarded > 0) {
    await recordLeaderboardScore(userId, updatedPoints, {
      solvedChallenges: updatedSolved,
      currentStreak: updatedStreak,
    });
  }

  // Push real-time verdict back to student & staff dashboards via Socket.io (Redis Pub/Sub)
  await publishVerdictEvent({
    type: 'submission:verdict',
    submissionId,
    userId,
    verdict: outcome.verdict,
    passedTests: outcome.passedTests,
    totalTests: outcome.totalTests,
    pointsAwarded,
    runtimeMs: outcome.runtimeMs,
    memoryKb: outcome.memoryKb,
    errorMessage: outcome.errorMessage,
    compilerOutput: outcome.compilerOutput,
    isFirstBlood,
    testResults: outcome.testResults.map((t) => ({
      index: t.caseIndex,
      status: t.status,
      runtimeMs: t.runtimeMs,
      memoryKb: t.memoryKb,
      actualOutput: t.actualOutput,
      expectedPreview: t.expectedPreview,
      isSample: t.isSample,
    })),
  });
}

const worker = new Worker<JudgeJobPayload>(JUDGE_QUEUE_NAME, processSubmissionJob, {
  connection: redis,
  concurrency: env.WORKER_CONCURRENCY,
});

worker.on('ready', () => {
  console.log(`[Judge Worker] ${env.WORKER_NODE_ID} ready (concurrency=${env.WORKER_CONCURRENCY}, mode=${env.SANDBOX_MODE})`);
});

worker.on('failed', async (job, err) => {
  console.error(`[Judge Worker] Job ${job?.id} failed:`, err);
  if (job) {
    await query(`UPDATE submissions SET verdict = 'INTERNAL_ERROR', error_message = $1 WHERE id = $2`, [
      err.message,
      job.data.submissionId,
    ]).catch(() => undefined);
    await publishVerdictEvent({
      type: 'submission:verdict',
      submissionId: job.data.submissionId,
      userId: job.data.userId,
      verdict: 'INTERNAL_ERROR',
      errorMessage: 'Judge engine error; please retry.',
    }).catch(() => undefined);
  }
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    console.log(`[Judge Worker] ${env.WORKER_NODE_ID} draining...`);
    await worker.close();
    redis.disconnect();
    process.exit(0);
  });
}
