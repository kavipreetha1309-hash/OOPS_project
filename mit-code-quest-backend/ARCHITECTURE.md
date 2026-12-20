# MIT Code Quest — Scalable Backend Architecture Blueprint

## 1. System Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["Client Tier (Browser / Tablet)"]
    UI["React + Monaco IDE + Staff Suite"]
  end

  subgraph Edge["Edge / Ingress"]
    LB["Nginx / Envoy Reverse Proxy\n(TLS 1.3 + Rate Limit)"]
  end

  subgraph API["API Gateway Tier (Horizontally Scaled)"]
    A1["API Node 1\n(Express + Socket.io)"]
    A2["API Node 2\n(Express + Socket.io)"]
  end

  subgraph State["State & Messaging Tier"]
    PG[("PostgreSQL 16\nUsers • Challenges • TestCases\nSubmissions • Solves • Audit")]
    RD[("Redis 7 Cluster\nLeaderboard ZSET Cache\nBullMQ Job Queue\nSocket.io Redis Adapter\nPub/Sub Verdict Channel")]
  end

  subgraph Judge["Judge Engine Worker Pool (Auto-Scaled)"]
    W1["Judge Worker #1"]
    W2["Judge Worker #2"]
    WN["Judge Worker #N"]
    SB["Ephemeral Docker / Isolate Sandbox\n(--network=none, --read-only,\nseccomp, cgroup v2 CPU/RAM/PIDs)"]
  end

  UI -- "HTTPS REST API" --> LB
  UI <-- "WSS Socket.io" --> LB
  LB --> A1
  LB --> A2
  A1 <--> PG
  A2 <--> PG
  A1 <--> RD
  A2 <--> RD
  RD -- "BullMQ dequeue" --> W1
  RD -- "BullMQ dequeue" --> W2
  RD -- "BullMQ dequeue" --> WN
  W1 --> SB
  W2 --> SB
  WN --> SB
  W1 -- "Save results + ZINCRBY" --> PG
  W1 -- "Publish verdict event" --> RD
  W2 -- "Publish verdict event" --> RD
  WN -- "Publish verdict event" --> RD
```

## 2. Asynchronous Submission Lifecycle

```mermaid
sequenceDiagram
  actor Student
  participant API as API Node (Express + Socket.io)
  participant PG as PostgreSQL
  participant Redis as Redis (BullMQ + ZSET + Pub/Sub)
  participant Worker as Judge Worker #N
  participant Box as Docker / Isolate Sandbox

  Student->>API: POST /api/submissions { challengeId, code }
  API->>PG: INSERT submissions (verdict='QUEUED')
  API->>Redis: Enqueue job { submissionId, challengeId, timeLimitMs, memoryLimitKb }
  API-->>Student: 202 Accepted { submissionId, status: 'QUEUED' }
  Student->>API: Socket join room `submission:{id}`
  Worker->>Redis: Pop job from `judge-queue`
  Worker->>API: Publish `submission:status` (JUDGING) via Redis
  Worker->>Box: Compile solution.cpp (g++ -std=c++17 -O2)
  loop For each Test Case
    Worker->>Box: Execute binary (network=none, readonly FS, CPU/RAM/PID caps)
    Box-->>Worker: stdout, stderr, exitCode, runtimeMs, memoryKb
  end
  Worker->>PG: Transaction: update submission, insert test results, guard duplicate XP, detect First Blood
  Worker->>Redis: ZADD leaderboard:global + ZADD leaderboard:daily:{date}
  Worker->>Redis: Publish `submission:verdict` (full diff + XP + badges)
  Redis-->>API: Fan-out via Socket.io Redis Adapter
  API-->>Student: Real-time push `submission:verdict` (no refresh needed)
```

## 3. Defense-in-Depth Sandbox Security Protocols

| Layer | Control | Exact Setting / Enforcement | Threat Mitigated |
| --- | --- | --- | --- |
| **1. Network Isolation** | Zero network stack | Docker `--network=none` / Isolate separate net namespace | Exfiltration, reverse shells, SSRF, DoS |
| **2. Filesystem Isolation** | Immutable root + capped scratch | `--read-only`, `--tmpfs /tmp:rw,noexec,nosuid,size=32m`, bind mount `/box` read-only at runtime | Tampering, filling disk, reading host files or DB secrets |
| **3. Process / Fork-Bomb Cap** | Hard PIDs limit | `--pids-limit 32` (`RLIMIT_NPROC=32`) | `:(){ :\|:& };:` fork bombs |
| **4. Memory Cap** | Hard cgroup v2 memory & swap disable | `--memory=256m --memory-swap=256m` (no swap thrashing) | OOM host crashes, memory bombs |
| **5. CPU & Wall-Clock Time** | Hard CPU quota + SIGKILL watchdog | `--cpus=1.0` + wall-clock kill at `time_limit_ms + 250ms` + `SIGXCPU` | Infinite loops, crypto-mining |
| **6. Linux Capabilities** | Zero privilege | `--cap-drop=ALL`, `--security-opt=no-new-privileges:true`, run as unprivileged UID `65534:65534` (`nobody`) | Container escape, privilege escalation |
| **7. Syscall Filtering** | Strict Seccomp BPF allowlist | Custom `sandbox/seccomp-cpp.json` (denies `socket`, `connect`, `fork`/`clone` outside thread limits, `mount`, `ptrace`, `execve` after startup, `chroot`, `keyctl`) | Kernel exploits, unauthorized syscalls |
| **8. Output & Compile Caps** | Bounded pipes & compile timeout | Max 64 KB stdout/stderr capture, 10s compile timeout, `-fmax-errors=5`, reject source > 64 KB | Compiler bombs (recursive templates), disk/RAM flood |
| **9. Ephemeral Container** | Single-use destruction | `--rm` per submission + container cleanup cron + zero shared volumes with API/DB | Cross-student contamination |
| **10. Pre-flight Static Guard** | Fast lexical screen | Reject `#include <sys/socket.h>`, `system(`, `popen(`, `fork(`, inline `asm` targeting syscalls (defense-in-depth, never sole barrier) | Accidental or obvious abuse before spinning up container |

## 4. Scalability Strategy for High-Traffic "Quest" Events

- **API Tier**: Stateless Express + Socket.io nodes behind a load balancer. `@socket.io/redis-adapter` guarantees verdict pushes reach the client regardless of which API node holds their WebSocket.
- **Queue Buffering**: BullMQ persists jobs in Redis with exponential backoff, priority lanes (`quest-event` vs `practice`), and dead-letter queue (`judge-dlq`).
- **Judge Worker Autoscaling**: Scale `judge-worker` replicas horizontally on **Kubernetes (KEDA)** using Redis queue length (`LLEN bull:judge-queue:wait > 10`).
- **Leaderboard Caching**: Redis Sorted Sets (`ZREVRANGE leaderboard:global 0 49 WITHSCORES`) serve top-50 leaderboards in **O(log N + M)** (< 1 ms) without touching PostgreSQL; user metadata is cached in a Redis Hash with write-through invalidation on XP updates.
- **Read/Write Split**: PostgreSQL primary handles submission writes and XP transactions; optional read replica serves Staff Analytics aggregations.
