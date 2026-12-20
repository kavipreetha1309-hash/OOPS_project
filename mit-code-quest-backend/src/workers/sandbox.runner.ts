import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import { env } from '../config/env';

export interface TestCaseSpec {
  id: number;
  ordinal: number;
  inputData: string;
  expectedOutput: string;
  isSample: boolean;
}

export interface ExecutionCaseResult {
  testCaseId: number;
  caseIndex: number;
  status: 'ACCEPTED' | 'WRONG_ANSWER' | 'TIME_LIMIT_EXCEEDED' | 'MEMORY_LIMIT_EXCEEDED' | 'RUNTIME_ERROR';
  runtimeMs: number;
  memoryKb: number;
  actualOutput: string;
  expectedPreview: string;
  isSample: boolean;
}

export interface SandboxOutcome {
  verdict: 'ACCEPTED' | 'WRONG_ANSWER' | 'TIME_LIMIT_EXCEEDED' | 'MEMORY_LIMIT_EXCEEDED' | 'RUNTIME_ERROR' | 'COMPILE_ERROR';
  passedTests: number;
  totalTests: number;
  runtimeMs: number;
  memoryKb: number;
  compilerOutput: string;
  errorMessage: string;
  testResults: ExecutionCaseResult[];
}

// Defense-in-depth static pre-flight screen (never relied upon alone — Docker/seccomp enforces hard isolation)
const BLOCKED_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /<\s*sys\/socket\.h\s*>/i, reason: 'Network headers are disallowed.' },
  { pattern: /<\s*netinet\/in\.h\s*>/i, reason: 'Network headers are disallowed.' },
  { pattern: /<\s*arpa\/inet\.h\s*>/i, reason: 'Network headers are disallowed.' },
  { pattern: /\b(system|popen|execv|execve|execl|fork|vfork)\s*\(/, reason: 'Process spawning syscalls are disallowed.' },
  { pattern: /__asm__|asm\s+volatile/i, reason: 'Inline assembly is disallowed.' },
];

export function staticSecurityCheck(source: string): string | null {
  if (Buffer.byteLength(source, 'utf8') > env.JUDGE_MAX_SOURCE_BYTES) {
    return `Source code exceeds maximum allowed size (${env.JUDGE_MAX_SOURCE_BYTES} bytes).`;
  }
  if (!/\bmain\s*\(/.test(source)) {
    return 'error: missing int main() entry point.';
  }
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.pattern.test(source)) return `Security policy violation: ${rule.reason}`;
  }
  return null;
}

// Token-based comparison matching ExactMatchEvaluator from oopsproject.cpp
export function evaluateTokensExact(actual: string, expected: string): boolean {
  const aTokens = actual.trim().length ? actual.trim().split(/\s+/) : [];
  const eTokens = expected.trim().length ? expected.trim().split(/\s+/) : [];
  if (aTokens.length !== eTokens.length) return false;
  for (let i = 0; i < aTokens.length; i++) {
    if (aTokens[i] !== eTokens[i]) return false;
  }
  return true;
}

interface CmdOutput {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  timedOut: boolean;
  runtimeMs: number;
}

function runDockerCommand(args: string[], stdinData: string, timeoutMs: number): Promise<CmdOutput> {
  return new Promise((resolve) => {
    const start = Date.now();
    const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const maxBytes = env.JUDGE_MAX_OUTPUT_BYTES;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < maxBytes) {
        stdout += chunk.toString('utf8').slice(0, maxBytes - stdout.length);
      }
    });

    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < maxBytes) {
        stderr += chunk.toString('utf8').slice(0, maxBytes - stderr.length);
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr: err.message, exitCode: 1, signal: null, timedOut, runtimeMs: Date.now() - start });
    });

    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ stdout, stderr, exitCode: code, signal, timedOut, runtimeMs: Date.now() - start });
    });

    if (stdinData) child.stdin.write(stdinData);
    child.stdin.end();
  });
}

function buildSecurityFlags(memoryLimitKb: number, seccompPath: string, readOnlyBox: boolean, jobDir: string): string[] {
  const memMb = Math.max(16, Math.ceil(memoryLimitKb / 1024));
  const flags = [
    'run', '--rm', '-i',
    '--network=none',                           // 1. No network access
    '--read-only',                              // 2. Immutable root filesystem
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=32m',// 3. Capped non-executable tmp
    '--pids-limit=32',                          // 4. Fork-bomb protection
    `--memory=${memMb}m`,                       // 5. Hard memory cap
    `--memory-swap=${memMb}m`,                  // 6. Disable swap thrashing
    '--cpus=1.0',                               // 7. CPU cap
    '--cap-drop=ALL',                           // 8. Drop all Linux capabilities
    '--security-opt=no-new-privileges:true',    // 9. Prevent privilege escalation
    '--user=65534:65534',                       // 10. Unprivileged nobody UID/GID
    '-v', `${jobDir}:/box:${readOnlyBox ? 'ro' : 'rw'}`,
    '-w', '/box',
  ];
  if (seccompPath) {
    flags.push(`--security-opt=seccomp=${seccompPath}`);
  }
  return flags;
}

export async function runInDockerSandbox(
  submissionId: number,
  sourceCode: string,
  testCases: TestCaseSpec[],
  timeLimitMs: number,
  memoryLimitKb: number
): Promise<SandboxOutcome> {
  const staticErr = staticSecurityCheck(sourceCode);
  if (staticErr) {
    return {
      verdict: 'COMPILE_ERROR',
      passedTests: 0,
      totalTests: testCases.length,
      runtimeMs: 0,
      memoryKb: 0,
      compilerOutput: staticErr,
      errorMessage: staticErr,
      testResults: [],
    };
  }

  const jobDir = await fs.mkdtemp(path.join(os.tmpdir(), `cq-job-${submissionId}-`));
  const seccompAbs = path.resolve(env.JUDGE_SECCOMP_PATH);
  let hasSeccomp = false;
  try {
    await fs.access(seccompAbs);
    hasSeccomp = true;
  } catch {
    hasSeccomp = false;
  }

  try {
    await fs.writeFile(path.join(jobDir, 'solution.cpp'), sourceCode, { encoding: 'utf8', mode: 0o644 });

    // Phase 1: Hardened Compilation Container (rw /box, strict 10s timeout)
    const compileFlags = buildSecurityFlags(512 * 1024, '', false, jobDir);
    const compileRes = await runDockerCommand(
      [
        ...compileFlags,
        env.JUDGE_DOCKER_IMAGE,
        'g++', '-std=c++17', '-O2', '-Wall', '-fmax-errors=5',
        '/box/solution.cpp', '-o', '/box/solution',
      ],
      '',
      env.JUDGE_COMPILE_TIMEOUT_MS
    );

    if (compileRes.timedOut) {
      return {
        verdict: 'COMPILE_ERROR',
        passedTests: 0,
        totalTests: testCases.length,
        runtimeMs: 0,
        memoryKb: 0,
        compilerOutput: 'Compilation timed out.',
        errorMessage: 'Compilation exceeded time limit.',
        testResults: [],
      };
    }

    if (compileRes.exitCode !== 0) {
      const cleaned = compileRes.stderr.replaceAll('/box/solution.cpp', 'solution.cpp').trim();
      return {
        verdict: 'COMPILE_ERROR',
        passedTests: 0,
        totalTests: testCases.length,
        runtimeMs: 0,
        memoryKb: 0,
        compilerOutput: cleaned,
        errorMessage: cleaned || 'Compilation failed.',
        testResults: [],
      };
    }

    // Phase 2: Ephemeral Read-Only Execution Containers (one per test case)
    const results: ExecutionCaseResult[] = [];
    let passedTests = 0;
    let maxRuntimeMs = 0;
    let overallVerdict: SandboxOutcome['verdict'] = 'ACCEPTED';
    let firstError = '';

    for (const tc of testCases) {
      const runFlags = buildSecurityFlags(memoryLimitKb, hasSeccomp ? seccompAbs : '', true, jobDir);
      const execRes = await runDockerCommand(
        [...runFlags, env.JUDGE_DOCKER_IMAGE, '/box/solution'],
        tc.inputData.endsWith('\n') ? tc.inputData : `${tc.inputData}\n`,
        timeLimitMs + 300 // small container startup buffer
      );

      if (execRes.runtimeMs > maxRuntimeMs) maxRuntimeMs = execRes.runtimeMs;

      let status: ExecutionCaseResult['status'] = 'ACCEPTED';
      if (execRes.timedOut || execRes.exitCode === 124) {
        status = 'TIME_LIMIT_EXCEEDED';
        if (overallVerdict === 'ACCEPTED') {
          overallVerdict = status;
          firstError = `Time Limit Exceeded on test case #${tc.ordinal}`;
        }
      } else if (execRes.exitCode === 137) {
        status = 'MEMORY_LIMIT_EXCEEDED';
        if (overallVerdict === 'ACCEPTED') {
          overallVerdict = status;
          firstError = `Memory Limit Exceeded on test case #${tc.ordinal}`;
        }
      } else if (execRes.exitCode !== 0) {
        status = 'RUNTIME_ERROR';
        if (overallVerdict === 'ACCEPTED') {
          overallVerdict = status;
          firstError = `Runtime Error on test case #${tc.ordinal} (exit ${execRes.exitCode ?? execRes.signal})`;
        }
      } else if (!evaluateTokensExact(execRes.stdout, tc.expectedOutput)) {
        status = 'WRONG_ANSWER';
        if (overallVerdict === 'ACCEPTED') {
          overallVerdict = status;
          firstError = `Output mismatch on test case #${tc.ordinal}`;
        }
      } else {
        passedTests++;
      }

      results.push({
        testCaseId: tc.id,
        caseIndex: tc.ordinal,
        status,
        runtimeMs: Math.min(execRes.runtimeMs, timeLimitMs + 50),
        memoryKb: 0, // Can be parsed from cgroup memory.peak or Isolate meta file
        actualOutput: execRes.stdout.trim(),
        expectedPreview: tc.isSample ? tc.expectedOutput.trim() : '[hidden]',
        isSample: tc.isSample,
      });
    }

    return {
      verdict: overallVerdict,
      passedTests,
      totalTests: testCases.length,
      runtimeMs: maxRuntimeMs,
      memoryKb: 0,
      compilerOutput: compileRes.stderr.trim(),
      errorMessage: firstError,
      testResults: results,
    };
  } finally {
    await fs.rm(jobDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
