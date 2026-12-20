# MIT Code Quest — Scalable Node.js (TypeScript) Backend

Production architecture porting the C++ console judge (`oopsproject.cpp`) into a horizontally scalable backend powered by **Express + Socket.io + PostgreSQL + Redis + BullMQ + Docker/seccomp C++17 Sandbox**.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the full Mermaid architecture diagram, sequence flow, sandbox security matrix, and Quest-event autoscaling strategy.

## Quick Start (Docker Compose)

```bash
cd mit-code-quest-backend
cp .env.example .env
docker compose up --build --scale judge-worker=3
```

Before starting, replace the placeholder values for `JWT_SECRET`, `ADMIN_SECRET_KEY`, and `POSTGRES_PASSWORD` in `.env` with unique values. Do not commit `.env`.

Services launched:
- **API + Socket.io Server**: `http://localhost:4000`
- **PostgreSQL 16** (schema auto-applied from `db/schema.sql`)
- **Redis 7** (leaderboard cache, BullMQ queue, Socket.io Redis Adapter, Pub/Sub)
- **Judge Worker Pool** (3 concurrent worker nodes running hardened `mit-codequest/cpp-sandbox:latest` containers)

## Migrate Existing `.db` Data

Supports both the original `oopsproject.cpp` format and the `mit-code-quest/data/` format:

```bash
cp .env.example .env
npm install
npm run migrate:legacy
```

> Migrated users have `legacy_hash_flag = TRUE` because C++ `std::hash` is non-cryptographic; prompt migrated users to reset their password to upgrade seamlessly to **Argon2id**.

## Key Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Student / Staff signup (`secretKey` validated against `ADMIN_SECRET_KEY`) |
| `POST` | `/api/auth/login` | JWT authentication (Argon2id) |
| `GET` | `/api/challenges/daily` | Returns today's scheduled challenge + sample cases |
| `POST` | `/api/submissions` | Enqueues async judge job (`202 Accepted` + Socket.io push) |
| `GET` | `/api/leaderboard` | Redis Sorted Set leaderboard (`O(log N + M)`) |
| `POST` | `/api/staff/challenges/generate` | Ported AI-style daily challenge generator |
| `POST` | `/api/staff/challenges/:id/test-cases` | Staff CRUD: add test case |
| `PUT` | `/api/staff/test-cases/:id` | Staff CRUD: update test case |
| `DELETE` | `/api/staff/test-cases/:id` | Staff CRUD: delete test case |
| `GET` | `/api/staff/analytics` | Live KPIs, verdict distribution & challenge success rates |
