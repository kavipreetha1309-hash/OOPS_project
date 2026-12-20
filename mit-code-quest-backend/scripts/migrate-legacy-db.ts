/**
 * MIT Code Quest :: Legacy Pipe-Delimited (.db) -> PostgreSQL Migration Script
 *
 * Automatically detects and migrates BOTH:
 *  - Original oopsproject.cpp format (9-col users, 10-col challenges with ~/#, 13-col submissions)
 *  - Web-port format in mit-code-quest/data/ (10-col users, 13-col challenges with \p/\n, 14-col submissions + submissions_code/<id>.cpp)
 *
 * Usage:
 *   DATABASE_URL=postgresql://... REDIS_URL=redis://... npm run migrate:legacy
 *   (or override source dir via LEGACY_DATA_DIR=/path/to/data)
 */

import fs from 'fs/promises';
import path from 'path';
import { withTransaction, pool } from '../src/config/db';
import { redis } from '../src/config/redis';
import { env } from '../src/config/env';
import { warmLeaderboardCache } from '../src/services/leaderboard.service';

function decodeWebField(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) {
      const next = s[++i];
      if (next === '\\') out += '\\';
      else if (next === 'p') out += '|';
      else if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else out += next;
    } else {
      out += s[i];
    }
  }
  return out;
}

function decodeConsoleField(s: string): string {
  return s.replace(/~/g, '|').replace(/#/g, '\n');
}

async function readLines(filePath: string): Promise<string[]> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return raw.split(/\r?\n/).map((l) => l.trimEnd()).filter((l) => l.trim().length > 0);
  } catch {
    console.warn(`[migrate] File not found (skipping): ${filePath}`);
    return [];
  }
}

async function readLegacyCode(dataDir: string, legacyId: number): Promise<string> {
  try {
    return await fs.readFile(path.join(dataDir, 'submissions_code', `${legacyId}.cpp`), 'utf8');
  } catch {
    return '// Legacy source code was not stored in console .db format.';
  }
}

const VALID_VERDICTS = new Set([
  'QUEUED', 'JUDGING', 'ACCEPTED', 'WRONG_ANSWER',
  'TIME_LIMIT_EXCEEDED', 'MEMORY_LIMIT_EXCEEDED',
  'RUNTIME_ERROR', 'COMPILE_ERROR', 'INTERNAL_ERROR',
]);

async function migrate() {
  const dataDir = path.resolve(env.LEGACY_DATA_DIR);
  console.log(`[migrate] Reading legacy .db files from: ${dataDir}`);

  const userLines = await readLines(path.join(dataDir, 'users.db'));
  const challengeLines = await readLines(path.join(dataDir, 'challenges.db'));
  const submissionLines = await readLines(path.join(dataDir, 'submissions.db'));

  const userIdMap = new Map<string, string>(); // external_id -> UUID

  await withTransaction(async (client) => {
    // 1. Migrate USERS
    let usersCount = 0;
    for (const line of userLines) {
      const p = line.split('|');
      if (p.length < 9) continue;
      const isWebFormat = p.length >= 10;
      const dec = isWebFormat ? decodeWebField : (x: string) => x;

      const externalId = dec(p[0]);
      const username = dec(p[1]);
      const legacyHash = dec(p[2]);
      const fullName = dec(p[3]);
      const email = dec(p[4]);
      const role = p[5] === 'STAFF' ? 'STAFF' : 'STUDENT';
      const points = parseInt(p[6], 10) || 0;
      const totalSubs = parseInt(p[7], 10) || 0;
      const solved = parseInt(p[8], 10) || 0;
      const streak = isWebFormat ? parseInt(p[9], 10) || 0 : 0;

      const res = await client.query<{ id: string }>(
        `INSERT INTO users
           (external_id, username, email, full_name, password_hash, legacy_hash_flag,
            role, points, total_submissions, solved_challenges, current_streak, longest_streak)
         VALUES ($1,$2,$3,$4,$5,TRUE,$6,$7,$8,$9,$10,$10)
         ON CONFLICT (external_id) DO UPDATE SET
           points = EXCLUDED.points,
           total_submissions = EXCLUDED.total_submissions,
           solved_challenges = EXCLUDED.solved_challenges,
           current_streak = EXCLUDED.current_streak
         RETURNING id`,
        [externalId, username, email, fullName, `legacy_cpp:${legacyHash}`, role, points, totalSubs, solved, streak]
      );
      userIdMap.set(externalId, res.rows[0].id);
      usersCount++;
    }
    console.log(`[migrate] Users migrated: ${usersCount}`);

    // 2. Migrate CHALLENGES + TEST CASES
    let challengeCount = 0;
    let testCaseCount = 0;
    for (const line of challengeLines) {
      const p = line.split('|');
      if (p.length < 10) continue;

      // Detect web format (13 header cols before test cases) vs console format (10 header cols)
      const webTestCount = p.length >= 13 ? parseInt(p[12], 10) : -1;
      const isWebFormat = p.length >= 13 && Number.isInteger(webTestCount) && p.length === 13 + webTestCount * 2;
      const dec = isWebFormat ? decodeWebField : decodeConsoleField;

      const id = parseInt(p[0], 10);
      const title = dec(p[1]);
      const description = dec(p[2]);
      const diffRaw = dec(p[3]);
      const difficulty = ['Easy', 'Medium', 'Hard'].includes(diffRaw) ? diffRaw : 'Easy';
      const category = dec(p[4]);
      const scheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(p[5]) ? p[5] : new Date().toISOString().slice(0, 10);
      const points = parseInt(p[6], 10) || 50;
      const timeLimitSec = parseInt(p[7], 10) || 2;
      const isAutomated = p[8] === '1';

      const starterCode = isWebFormat ? decodeWebField(p[9]) : '';
      const constraints = isWebFormat ? decodeWebField(p[10]) : '';
      const sampleCount = isWebFormat ? parseInt(p[11], 10) || 2 : 1;
      const count = isWebFormat ? webTestCount : parseInt(p[9], 10) || 0;
      let pos = isWebFormat ? 13 : 10;

      await client.query(
        `INSERT INTO challenges
           (id, title, description, constraints, starter_code, difficulty, category,
            points, time_limit_ms, scheduled_date, is_automated)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date,$11)
         ON CONFLICT (id) DO UPDATE SET
           title = EXCLUDED.title,
           description = EXCLUDED.description,
           constraints = EXCLUDED.constraints,
           starter_code = EXCLUDED.starter_code,
           difficulty = EXCLUDED.difficulty,
           points = EXCLUDED.points,
           scheduled_date = EXCLUDED.scheduled_date`,
        [id, title, description, constraints, starterCode, difficulty, category, points, timeLimitSec * 1000, scheduledDate, isAutomated]
      );
      challengeCount++;

      for (let i = 0; i < count && pos + 1 < p.length; i++) {
        const inputData = dec(p[pos++]);
        const expectedOutput = dec(p[pos++]);
        await client.query(
          `INSERT INTO test_cases (challenge_id, ordinal, input_data, expected_output, is_sample)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (challenge_id, ordinal) DO UPDATE SET
             input_data = EXCLUDED.input_data,
             expected_output = EXCLUDED.expected_output,
             is_sample = EXCLUDED.is_sample`,
          [id, i + 1, inputData, expectedOutput, i < sampleCount]
        );
        testCaseCount++;
      }
    }
    // Sync serial sequence for challenges
    await client.query(`SELECT setval(pg_get_serial_sequence('challenges', 'id'), COALESCE((SELECT MAX(id) FROM challenges), 1))`);
    console.log(`[migrate] Challenges migrated: ${challengeCount}, Test Cases: ${testCaseCount}`);

    // 3. Migrate SUBMISSIONS
    let subCount = 0;
    const firstBloodSeen = new Set<number>();

    for (const line of submissionLines) {
      const p = line.split('|');
      if (p.length < 13) continue;
      const isWebFormat = p.length >= 14;
      const dec = isWebFormat ? decodeWebField : (x: string) => x;

      const legacyId = parseInt(p[0], 10);
      const externalUserId = dec(p[1]);
      const userUuid = userIdMap.get(externalUserId);
      if (!userUuid) continue;

      const challengeId = parseInt(p[3], 10);
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(p[5]) ? p[5] : new Date().toISOString().slice(0, 10);
      const timeStr = /^\d{2}:\d{2}:\d{2}$/.test(p[6]) ? p[6] : '00:00:00';
      const submittedAt = `${dateStr}T${timeStr}Z`;
      const attempt = parseInt(p[7], 10) || 1;
      const verdictRaw = dec(p[8]).toUpperCase();
      const verdict = VALID_VERDICTS.has(verdictRaw) ? verdictRaw : 'INTERNAL_ERROR';
      const passed = parseInt(p[9], 10) || 0;
      const total = parseInt(p[10], 10) || 0;
      const points = parseInt(p[11], 10) || 0;
      const runtimeMs = isWebFormat ? parseInt(p[12], 10) || 0 : 0;
      const errorMsg = dec(isWebFormat ? p[13] : p[12]);
      const sourceCode = await readLegacyCode(dataDir, legacyId);

      const ins = await client.query<{ id: string }>(
        `INSERT INTO submissions
           (legacy_id, user_id, challenge_id, language, source_code, attempt_number,
            verdict, passed_tests, total_tests, points_awarded, runtime_ms,
            error_message, worker_node_id, submitted_at, judged_at)
         VALUES ($1,$2,$3,'cpp17',$4,$5,$6,$7,$8,$9,$10,$11,'legacy-migration',$12::timestamptz,$12::timestamptz)
         ON CONFLICT (legacy_id) DO NOTHING
         RETURNING id`,
        [legacyId, userUuid, challengeId, sourceCode, attempt, verdict, passed, total, points, runtimeMs, errorMsg, submittedAt]
      );

      if (verdict === 'ACCEPTED' && ins.rows[0]) {
        const isFB = !firstBloodSeen.has(challengeId);
        if (isFB) firstBloodSeen.add(challengeId);
        await client.query(
          `INSERT INTO user_challenge_solves (user_id, challenge_id, first_submission_id, best_runtime_ms, is_first_blood, solved_at)
           VALUES ($1,$2,$3,$4,$5,$6::timestamptz)
           ON CONFLICT (user_id, challenge_id) DO UPDATE SET
             best_runtime_ms = LEAST(NULLIF(user_challenge_solves.best_runtime_ms, 0), EXCLUDED.best_runtime_ms)`,
          [userUuid, challengeId, Number(ins.rows[0].id), runtimeMs, isFB, submittedAt]
        );
      }
      subCount++;
    }
    console.log(`[migrate] Submissions migrated: ${subCount}`);
  });

  // 4. Warm Redis leaderboard sorted set cache
  await warmLeaderboardCache();
  console.log('[migrate] Redis leaderboard cache warmed successfully.');

  await pool.end();
  redis.disconnect();
}

migrate().catch(async (err) => {
  console.error('[migrate] FATAL:', err);
  await pool.end().catch(() => undefined);
  redis.disconnect();
  process.exit(1);
});
