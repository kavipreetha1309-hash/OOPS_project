import { Router } from 'express';
import argon2 from 'argon2';
import { z } from 'zod';
import { query } from '../config/db';
import { env } from '../config/env';
import { signToken, requireAuth, AuthedRequest } from '../middleware/auth';
import { recordLeaderboardScore } from '../services/leaderboard.service';

const router = Router();

const RegisterSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  password: z.string().min(6).max(128),
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  role: z.enum(['STUDENT', 'STAFF']).default('STUDENT'),
  secretKey: z.string().optional(),
});

const LoginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
  role: z.enum(['STUDENT', 'STAFF']).optional(),
});

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const parsed = RegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
  }

  const { username, password, fullName, email, role, secretKey } = parsed.data;

  if (role === 'STAFF' && secretKey !== env.ADMIN_SECRET_KEY) {
    return res.status(403).json({ error: 'Invalid Staff Master Secret Key. Registration denied.' });
  }

  const existing = await query('SELECT 1 FROM users WHERE username = $1 OR email = $2', [username, email]);
  if (existing.rowCount && existing.rowCount > 0) {
    return res.status(409).json({ error: 'Username or email already exists.' });
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const prefix = role === 'STAFF' ? 'ST' : 'S';
  const extSeq = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users WHERE role = $1', [role]);
  const externalId = `${prefix}${role === 'STAFF' ? 100 + Number(extSeq.rows[0].count) + 1 : 1000 + Number(extSeq.rows[0].count) + 1}`;

  const { rows } = await query<{
    id: string; external_id: string; username: string; full_name: string;
    email: string; role: 'STUDENT' | 'STAFF'; points: number; current_streak: number;
  }>(
    `INSERT INTO users (external_id, username, email, full_name, password_hash, role)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, external_id, username, full_name, email, role, points, current_streak`,
    [externalId, username, email, fullName, passwordHash, role]
  );

  const user = rows[0];
  if (user.role === 'STUDENT') {
    await recordLeaderboardScore(user.id, 0, {
      externalId: user.external_id,
      username: user.username,
      fullName: user.full_name,
      solvedChallenges: 0,
      totalSubmissions: 0,
      currentStreak: 0,
      badges: [],
    });
  }

  const token = signToken({
    sub: user.id,
    externalId: user.external_id,
    username: user.username,
    role: user.role,
  });

  return res.status(201).json({
    token,
    user: {
      id: user.id,
      externalId: user.external_id,
      username: user.username,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      points: user.points,
      streak: user.current_streak,
    },
  });
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Username and password are required.' });
  }

  const { username, password, role } = parsed.data;
  const { rows } = await query<{
    id: string; external_id: string; username: string; full_name: string;
    email: string; role: 'STUDENT' | 'STAFF'; password_hash: string;
    legacy_hash_flag: boolean; points: number; current_streak: number; solved_challenges: number;
  }>(
    `SELECT id, external_id, username, full_name, email, role, password_hash,
            legacy_hash_flag, points, current_streak, solved_challenges
     FROM users WHERE username = $1`,
    [username]
  );

  if (rows.length === 0) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const user = rows[0];
  if (role && user.role !== role) {
    return res.status(403).json({ error: 'Role mismatch for this account.' });
  }

  let valid = false;
  if (user.legacy_hash_flag) {
    // Legacy C++ std::hash accounts require a password reset flow in production
    return res.status(403).json({
      error: 'Legacy account detected. Please complete password reset to upgrade to Argon2id.',
      code: 'LEGACY_HASH_RESET_REQUIRED',
    });
  } else {
    valid = await argon2.verify(user.password_hash, password);
  }

  if (!valid) {
    return res.status(401).json({ error: 'Invalid username or password.' });
  }

  const token = signToken({
    sub: user.id,
    externalId: user.external_id,
    username: user.username,
    role: user.role,
  });

  return res.json({
    token,
    user: {
      id: user.id,
      externalId: user.external_id,
      username: user.username,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      points: user.points,
      streak: user.current_streak,
      solvedChallenges: user.solved_challenges,
    },
  });
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const { rows } = await query(
    `SELECT id, external_id, username, full_name, email, role, points,
            total_submissions, solved_challenges, current_streak, longest_streak
     FROM users WHERE id = $1`,
    [req.user!.sub]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'User not found' });
  return res.json({ user: rows[0] });
});

export default router;
