import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/db';
import { requireAuth, requireStaff, AuthedRequest } from '../middleware/auth';
import { generateDailyChallenge } from '../services/ai-generator.service';

const router = Router();

// All routes below require STAFF role
router.use(requireAuth, requireStaff);

const ChallengeCreateSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(10),
  constraints: z.string().default(''),
  starterCode: z.string().default(''),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).default('Medium'),
  category: z.string().trim().min(2).max(80).default('Algorithms'),
  points: z.number().int().min(10).max(500).default(50),
  timeLimitMs: z.number().int().min(250).max(10000).default(2000),
  memoryLimitKb: z.number().int().min(16384).max(1048576).default(262144),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  testCases: z.array(
    z.object({
      input: z.string(),
      expected: z.string().min(1),
      isSample: z.boolean().default(false),
      weight: z.number().int().min(1).default(1),
    })
  ).min(1),
});

const TestCaseSchema = z.object({
  ordinal: z.number().int().min(1).optional(),
  input: z.string(),
  expected: z.string().min(1),
  isSample: z.boolean().default(false),
  weight: z.number().int().min(1).default(1),
});

// POST /api/staff/challenges — Manual challenge + test cases
router.post('/challenges', async (req: AuthedRequest, res) => {
  const parsed = ChallengeCreateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid challenge payload', details: parsed.error.flatten() });

  const d = parsed.data;
  const created = await withTransaction(async (client) => {
    const chRes = await client.query<{ id: number }>(
      `INSERT INTO challenges
         (title, description, constraints, starter_code, difficulty, category, points,
          time_limit_ms, memory_limit_kb, scheduled_date, is_automated, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,COALESCE($10::date, CURRENT_DATE),FALSE,$11)
       RETURNING id`,
      [d.title, d.description, d.constraints, d.starterCode, d.difficulty, d.category,
       d.points, d.timeLimitMs, d.memoryLimitKb, d.scheduledDate ?? null, req.user!.sub]
    );
    const challengeId = chRes.rows[0].id;

    for (let i = 0; i < d.testCases.length; i++) {
      const tc = d.testCases[i];
      await client.query(
        `INSERT INTO test_cases (challenge_id, ordinal, input_data, expected_output, is_sample, weight)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [challengeId, i + 1, tc.input, tc.expected, tc.isSample, tc.weight]
      );
    }

    await client.query(
      `INSERT INTO staff_audit_logs (actor_id, action, resource_type, resource_id, payload)
       VALUES ($1, 'CHALLENGE_CREATE', 'challenge', $2, $3::jsonb)`,
      [req.user!.sub, String(challengeId), JSON.stringify({ title: d.title, testCount: d.testCases.length })]
    );

    return challengeId;
  });

  return res.status(201).json({ id: created, message: 'Challenge published.' });
});

// POST /api/staff/challenges/generate — Automated AI-style generator (ported from C++)
router.post('/challenges/generate', async (req: AuthedRequest, res) => {
  const gen = generateDailyChallenge();
  const created = await withTransaction(async (client) => {
    const chRes = await client.query<{ id: number }>(
      `INSERT INTO challenges
         (title, description, constraints, starter_code, difficulty, category, points,
          time_limit_ms, memory_limit_kb, scheduled_date, is_automated, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,CURRENT_DATE,TRUE,$10)
       RETURNING id`,
      [gen.title, gen.description, gen.constraints, gen.starterCode, gen.difficulty,
       gen.category, gen.points, gen.timeLimitMs, gen.memoryLimitKb, req.user!.sub]
    );
    const challengeId = chRes.rows[0].id;

    for (let i = 0; i < gen.testCases.length; i++) {
      const tc = gen.testCases[i];
      await client.query(
        `INSERT INTO test_cases (challenge_id, ordinal, input_data, expected_output, is_sample)
         VALUES ($1, $2, $3, $4, $5)`,
        [challengeId, i + 1, tc.input, tc.expected, tc.isSample]
      );
    }

    await client.query(
      `INSERT INTO staff_audit_logs (actor_id, action, resource_type, resource_id, payload)
       VALUES ($1, 'AI_CHALLENGE_GENERATE', 'challenge', $2, $3::jsonb)`,
      [req.user!.sub, String(challengeId), JSON.stringify({ title: gen.title })]
    );

    return { id: challengeId, ...gen };
  });

  return res.status(201).json(created);
});

// ---------- MANUAL CRUD FOR TEST CASES ----------

// GET /api/staff/challenges/:challengeId/test-cases
router.get('/challenges/:challengeId/test-cases', async (req, res) => {
  const challengeId = Number(req.params.challengeId);
  const { rows } = await query(
    `SELECT id, challenge_id, ordinal, input_data, expected_output, is_sample, weight, created_at
     FROM test_cases WHERE challenge_id = $1 ORDER BY ordinal ASC`,
    [challengeId]
  );
  return res.json(rows);
});

// POST /api/staff/challenges/:challengeId/test-cases
router.post('/challenges/:challengeId/test-cases', async (req: AuthedRequest, res) => {
  const challengeId = Number(req.params.challengeId);
  const parsed = TestCaseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid test case', details: parsed.error.flatten() });

  const tc = parsed.data;
  const ordRes = await query<{ next_ord: number }>(
    'SELECT COALESCE(MAX(ordinal), 0) + 1 AS next_ord FROM test_cases WHERE challenge_id = $1',
    [challengeId]
  );
  const ordinal = tc.ordinal ?? ordRes.rows[0].next_ord;

  const { rows } = await query(
    `INSERT INTO test_cases (challenge_id, ordinal, input_data, expected_output, is_sample, weight)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [challengeId, ordinal, tc.input, tc.expected, tc.isSample, tc.weight]
  );

  await query(
    `INSERT INTO staff_audit_logs (actor_id, action, resource_type, resource_id, payload)
     VALUES ($1, 'TESTCASE_CREATE', 'test_case', $2, $3::jsonb)`,
    [req.user!.sub, String(rows[0].id), JSON.stringify({ challengeId, ordinal })]
  );

  return res.status(201).json(rows[0]);
});

// PUT /api/staff/test-cases/:id
router.put('/test-cases/:id', async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const parsed = TestCaseSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });

  const tc = parsed.data;
  const { rows } = await query(
    `UPDATE test_cases
     SET input_data = COALESCE($1, input_data),
         expected_output = COALESCE($2, expected_output),
         is_sample = COALESCE($3, is_sample),
         weight = COALESCE($4, weight),
         ordinal = COALESCE($5, ordinal)
     WHERE id = $6
     RETURNING *`,
    [tc.input ?? null, tc.expected ?? null, tc.isSample ?? null, tc.weight ?? null, tc.ordinal ?? null, id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Test case not found' });

  await query(
    `INSERT INTO staff_audit_logs (actor_id, action, resource_type, resource_id, payload)
     VALUES ($1, 'TESTCASE_UPDATE', 'test_case', $2, $3::jsonb)`,
    [req.user!.sub, String(id), JSON.stringify(tc)]
  );

  return res.json(rows[0]);
});

// DELETE /api/staff/test-cases/:id
router.delete('/test-cases/:id', async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { rowCount } = await query('DELETE FROM test_cases WHERE id = $1', [id]);
  if (!rowCount) return res.status(404).json({ error: 'Test case not found' });

  await query(
    `INSERT INTO staff_audit_logs (actor_id, action, resource_type, resource_id, payload)
     VALUES ($1, 'TESTCASE_DELETE', 'test_case', $2, '{}'::jsonb)`,
    [req.user!.sub, String(id)]
  );

  return res.status(204).send();
});

// GET /api/staff/analytics
router.get('/analytics', async (_req, res) => {
  const [verdicts, challengeRates, dailyVolume, kpis] = await Promise.all([
    query('SELECT * FROM v_verdict_distribution'),
    query('SELECT * FROM v_challenge_success_rates'),
    query(`
      SELECT
        submitted_at::date::text AS date,
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE verdict = 'ACCEPTED')::int AS accepted
      FROM submissions
      WHERE submitted_at >= CURRENT_DATE - INTERVAL '6 days'
      GROUP BY submitted_at::date
      ORDER BY date ASC
    `),
    query(`
      SELECT
        (SELECT COUNT(*)::int FROM users WHERE role = 'STUDENT') AS total_students,
        (SELECT COUNT(*)::int FROM submissions) AS total_submissions,
        (SELECT COUNT(*)::int FROM challenges WHERE is_published = TRUE) AS total_challenges,
        (SELECT COALESCE(SUM(points), 0)::int FROM users WHERE role = 'STUDENT') AS total_points
    `),
  ]);

  return res.json({
    kpis: kpis.rows[0],
    verdictDistribution: verdicts.rows,
    challengeSuccessRates: challengeRates.rows,
    dailyVolume: dailyVolume.rows,
  });
});

export default router;
