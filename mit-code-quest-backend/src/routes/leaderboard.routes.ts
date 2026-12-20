import { Router } from 'express';
import { getTopLeaderboard } from '../services/leaderboard.service';

const router = Router();

// GET /api/leaderboard?limit=50 (Served from Redis Sorted Set in O(log N + M))
router.get('/', async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const entries = await getTopLeaderboard(limit);
  return res.json(entries);
});

export default router;
