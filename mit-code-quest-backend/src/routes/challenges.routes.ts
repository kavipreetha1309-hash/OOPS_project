import { Router } from 'express';
import { query } from '../config/db';
import { optionalAuth, AuthedRequest } from '../middleware/auth';

const router = Router();

// GET /api/challenges/daily
router.get('/daily', optionalAuth, async (req: AuthedRequest, res) => {
  const { rows } = await query(
    `SELECT id, slug, title, description, constraints, starter_code, difficulty,
            category, points, time_limit_ms, memory_limit_kb, scheduled_date, is_automated
     FROM challenges
     WHERE is_published = TRUE AND scheduled_date <= CURRENT_DATE
     ORDER BY (scheduled_date = CURRENT_DATE) DESC, scheduled_date DESC, id DESC
     LIMIT 1`
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: 'No daily challenge is currently published.' });
  }

  const ch = rows[0];
  const samples = await query(
    `SELECT ordinal, input_data, expected_output
     FROM test_cases
     WHERE challenge_id = $1 AND is_sample = TRUE
     ORDER BY ordinal ASC`,
    [ch.id]
  );

  let solved = false;
  let attempts = 0;
  if (req.user) {
    const stats = await query<{ solved: boolean; attempts: string }>(
      `SELECT
         EXISTS(SELECT 1 FROM user_challenge_solves WHERE user_id = $1 AND challenge_id = $2) AS solved,
         COUNT(*)::text AS attempts
       FROM submissions WHERE user_id = $1 AND challenge_id = $2`,
      [req.user.sub, ch.id]
    );
    solved = Boolean(stats.rows[0]?.solved);
    attempts = Number(stats.rows[0]?.attempts || 0);
  }

  return res.json({
    ...ch,
    samples: samples.rows,
    solved,
    attempts,
  });
});

// GET /api/challenges
router.get('/', optionalAuth, async (req: AuthedRequest, res) => {
  const { rows } = await query(
    `SELECT
       c.id, c.title, c.difficulty, c.category, c.points, c.time_limit_ms,
       c.memory_limit_kb, c.scheduled_date, c.is_automated,
       (SELECT COUNT(*)::int FROM test_cases tc WHERE tc.challenge_id = c.id) AS test_count,
       CASE WHEN $1::uuid IS NULL THEN FALSE
            ELSE EXISTS(SELECT 1 FROM user_challenge_solves s WHERE s.user_id = $1::uuid AND s.challenge_id = c.id)
       END AS solved
     FROM challenges c
     WHERE c.is_published = TRUE
     ORDER BY c.id ASC`,
    [req.user?.sub ?? null]
  );
  return res.json(rows);
});

// GET /api/challenges/:id
router.get('/:id', optionalAuth, async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid challenge ID' });

  const { rows } = await query('SELECT * FROM challenges WHERE id = $1', [id]);
  if (rows.length === 0) return res.status(404).json({ error: 'Challenge not found' });

  const isStaff = req.user?.role === 'STAFF';
  const tcQuery = isStaff
    ? 'SELECT id, ordinal, input_data, expected_output, is_sample, weight FROM test_cases WHERE challenge_id = $1 ORDER BY ordinal ASC'
    : 'SELECT id, ordinal, input_data, expected_output, is_sample FROM test_cases WHERE challenge_id = $1 AND is_sample = TRUE ORDER BY ordinal ASC';

  const testCases = await query(tcQuery, [id]);
  return res.json({ ...rows[0], testCases: testCases.rows });
});

export default router;
