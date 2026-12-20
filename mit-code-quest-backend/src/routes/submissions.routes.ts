import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/db';
import { env } from '../config/env';
import { requireAuth, AuthedRequest } from '../middleware/auth';
import { enqueueJudgeJob } from '../services/queue.service';

const router = Router();

const SubmitSchema = z.object({
  challengeId: z.number().int().positive(),
  language: z.enum(['cpp17']).default('cpp17'),
  code: z.string().min(1).max(env.JUDGE_MAX_SOURCE_BYTES),
  priority: z.enum(['quest', 'practice']).optional(),
});

// POST /api/submissions — Enqueues async judging job; client receives real-time verdict over Socket.io
router.post('/', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = SubmitSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid submission payload', details: parsed.error.flatten() });
  }

  const { challengeId, language, code, priority } = parsed.data;
  const userId = req.user!.sub;

  const chRes = await query<{
    id: number; time_limit_ms: number; memory_limit_kb: number; scheduled_date: string;
  }>(
    'SELECT id, time_limit_ms, memory_limit_kb, scheduled_date::text FROM challenges WHERE id = $1 AND is_published = TRUE',
    [challengeId]
  );

  if (chRes.rowCount === 0) {
    return res.status(404).json({ error: 'Challenge not found.' });
  }

  const tcCountRes = await query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM test_cases WHERE challenge_id = $1',
    [challengeId]
  );
  const totalTests = Number(tcCountRes.rows[0]?.count || 0);
  if (totalTests === 0) {
    return res.status(422).json({ error: 'Challenge has no test cases configured.' });
  }

  const attemptRes = await query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM submissions WHERE user_id = $1 AND challenge_id = $2',
    [userId, challengeId]
  );
  const attemptNumber = Number(attemptRes.rows[0]?.count || 0) + 1;

  const insertRes = await query<{ id: string }>(
    `INSERT INTO submissions (user_id, challenge_id, language, source_code, attempt_number, verdict, total_tests)
     VALUES ($1, $2, $3, $4, $5, 'QUEUED', $6)
     RETURNING id`,
    [userId, challengeId, language, code, attemptNumber, totalTests]
  );

  await query('UPDATE users SET total_submissions = total_submissions + 1 WHERE id = $1', [userId]);

  const submissionId = Number(insertRes.rows[0].id);
  const challenge = chRes.rows[0];

  await enqueueJudgeJob({
    submissionId,
    userId,
    challengeId,
    language,
    sourceCode: code,
    timeLimitMs: challenge.time_limit_ms,
    memoryLimitKb: challenge.memory_limit_kb,
    priority: priority || (challenge.scheduled_date === new Date().toISOString().slice(0, 10) ? 'quest' : 'practice'),
  });

  // 202 Accepted: client listens on Socket.io room `submission:{submissionId}`
  return res.status(202).json({
    submissionId,
    status: 'QUEUED',
    attemptNumber,
    socketRoom: `submission:${submissionId}`,
    message: 'Submission queued for sandboxed execution.',
  });
});

// GET /api/submissions/me
router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const { rows } = await query(
    `SELECT s.id, s.challenge_id, c.title AS challenge_title, s.attempt_number,
            s.verdict, s.passed_tests, s.total_tests, s.points_awarded,
            s.runtime_ms, s.memory_kb, s.error_message, s.submitted_at, s.judged_at
     FROM submissions s
     JOIN challenges c ON c.id = s.challenge_id
     WHERE s.user_id = $1
     ORDER BY s.submitted_at DESC
     LIMIT 100`,
    [req.user!.sub]
  );
  return res.json(rows);
});

// GET /api/submissions/:id — Status + per-test diff results (owner or staff only)
router.get('/:id', requireAuth, async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid submission ID' });

  const { rows } = await query('SELECT * FROM submissions WHERE id = $1', [id]);
  if (rows.length === 0) return res.status(404).json({ error: 'Submission not found' });

  const sub = rows[0];
  if (sub.user_id !== req.user!.sub && req.user!.role !== 'STAFF') {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const testResults = await query(
    `SELECT case_index, status, runtime_ms, memory_kb, actual_output, expected_preview, is_sample
     FROM submission_test_results
     WHERE submission_id = $1
     ORDER BY case_index ASC`,
    [id]
  );

  return res.json({ ...sub, testResults: testResults.rows });
});

export default router;
