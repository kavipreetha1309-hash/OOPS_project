import { redis } from '../config/redis';
import { query } from '../config/db';

const GLOBAL_LB_KEY = 'cq:leaderboard:global';
const USER_META_KEY = 'cq:leaderboard:users';
const LB_TTL_SECONDS = 300;

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  externalId: string;
  username: string;
  fullName: string;
  points: number;
  solvedChallenges: number;
  totalSubmissions: number;
  currentStreak: number;
  badges: string[];
}

export async function warmLeaderboardCache(): Promise<void> {
  const { rows } = await query<{
    id: string;
    external_id: string;
    username: string;
    full_name: string;
    points: number;
    solved_challenges: number;
    total_submissions: number;
    current_streak: number;
    first_bloods: string;
  }>(`
    SELECT
      u.id, u.external_id, u.username, u.full_name, u.points,
      u.solved_challenges, u.total_submissions, u.current_streak,
      COUNT(ucs.challenge_id) FILTER (WHERE ucs.is_first_blood) AS first_bloods
    FROM users u
    LEFT JOIN user_challenge_solves ucs ON ucs.user_id = u.id
    WHERE u.role = 'STUDENT'
    GROUP BY u.id
    ORDER BY u.points DESC
  `);

  const pipe = redis.pipeline();
  pipe.del(GLOBAL_LB_KEY, USER_META_KEY);

  for (const r of rows) {
    pipe.zadd(GLOBAL_LB_KEY, r.points, r.id);
    const badges: string[] = [];
    if (Number(r.first_bloods) > 0) badges.push('First Blood');
    if (r.current_streak >= 7) badges.push('Streak Master');

    pipe.hset(
      USER_META_KEY,
      r.id,
      JSON.stringify({
        userId: r.id,
        externalId: r.external_id,
        username: r.username,
        fullName: r.full_name,
        solvedChallenges: r.solved_challenges,
        totalSubmissions: r.total_submissions,
        currentStreak: r.current_streak,
        badges,
      })
    );
  }
  pipe.expire(GLOBAL_LB_KEY, LB_TTL_SECONDS);
  pipe.expire(USER_META_KEY, LB_TTL_SECONDS);
  await pipe.exec();
}

export async function recordLeaderboardScore(userId: string, newTotalPoints: number, patch?: Partial<LeaderboardEntry>) {
  await redis.zadd(GLOBAL_LB_KEY, newTotalPoints, userId);
  if (patch) {
    const raw = await redis.hget(USER_META_KEY, userId);
    const existing = raw ? JSON.parse(raw) : { userId, badges: [] };
    await redis.hset(USER_META_KEY, userId, JSON.stringify({ ...existing, ...patch }));
  }
}

export async function getTopLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
  let exists = await redis.exists(GLOBAL_LB_KEY);
  if (!exists) {
    await warmLeaderboardCache();
  }

  const raw = await redis.zrevrange(GLOBAL_LB_KEY, 0, Math.max(0, limit - 1), 'WITHSCORES');
  if (raw.length === 0) return [];

  const userIds: string[] = [];
  const scores: number[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    userIds.push(raw[i]);
    scores.push(Number(raw[i + 1]));
  }

  const metas = await redis.hmget(USER_META_KEY, ...userIds);

  return userIds.map((uid, idx) => {
    const meta = metas[idx] ? JSON.parse(metas[idx]!) : {};
    const badges: string[] = Array.isArray(meta.badges) ? [...meta.badges] : [];
    if (idx === 0 && scores[idx] > 0 && !badges.includes('Top Coder')) {
      badges.push('Top Coder');
    }
    return {
      rank: idx + 1,
      userId: uid,
      externalId: meta.externalId || '',
      username: meta.username || 'unknown',
      fullName: meta.fullName || 'Unknown',
      points: scores[idx],
      solvedChallenges: meta.solvedChallenges || 0,
      totalSubmissions: meta.totalSubmissions || 0,
      currentStreak: meta.currentStreak || 0,
      badges,
    };
  });
}
