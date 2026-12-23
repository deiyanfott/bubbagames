#!/usr/bin/env node
// Stop: if TypeScript files changed, run lint, typecheck and tests. On failure, exit 2 so
// Claude keeps working and fixes them. Skips when a previous Stop hook already sent
// Claude back (stop_hook_active), to avoid loops, when nothing is installed yet, while a
// background agent is at work, and when the same files have passed before.
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
if (!existsSync(join(projectDir, 'node_modules'))) process.exit(0);

const git = (...args) =>
  spawnSync('git', args, { cwd: projectDir, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

const changed = git('status', '--porcelain', '--untracked-files=all').stdout ?? '';
if (!/\.(ts|tsx)$/m.test(changed)) process.exit(0);

// The files may be half-written by an agent this session started. Its end wakes the session, so
// the checks run at the next stop. No pass is stored here.
const tasks = Array.isArray(input.background_tasks) ? input.background_tasks : [];
if (tasks.some((t) => t?.type === 'subagent' && t.status === 'running')) {
  process.stdout.write(
    JSON.stringify({ systemMessage: 'stop-checks: skipped while a background agent is working.' }),
  );
  process.exit(0);
}

// In node_modules, so git ignores it, each worktree has its own and a fresh install clears it.
const passFile = join(projectDir, 'node_modules/.cache/claude-hooks/stop-checks.json');

/**
 * A hash of everything the checks can depend on: each file git tracks or would add, except docs,
 * plus the Node version and the installed packages. Null when it can't be made.
 */
function filesHash() {
  const list = git('ls-files', '-z', '--cached', '--others', '--exclude-standard');
  if (list.status !== 0) return null;
  const files = [...new Set(list.stdout.split('\0'))]
    .filter((f) => f && !f.endsWith('.md') && !f.startsWith('docs/'))
    .sort();
  const hash = createHash('sha256').update(process.version);
  for (const file of [...files, 'node_modules/.pnpm/lock.yaml']) {
    let content = 'missing';
    try {
      content = createHash('sha256')
        .update(readFileSync(join(projectDir, file)))
        .digest('hex');
    } catch {
      // A deleted file is still in git's list. Its absence is part of the hash.
    }
    hash.update(`\0${file}\0${content}`);
  }
  return hash.digest('hex');
}

function lastPass() {
  try {
    return JSON.parse(readFileSync(passFile, 'utf8'))?.hash;
  } catch {
    // No pass yet, or a broken file. Run the checks.
    return undefined;
  }
}

const before = filesHash();
if (before !== null && before === lastPass()) process.exit(0);

// Lint, typecheck, then unit tests with coverage, so a drop below the coverage thresholds also
// sends Claude back. The Playwright journeys are slower, so they run in CI and in qa-tester.
for (const script of ['lint', 'typecheck', 'test:coverage']) {
  const r = spawnSync('pnpm', [script], { cwd: projectDir, encoding: 'utf8' });
  if (r.status !== 0) {
    const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.trim().slice(-4000);
    process.stderr.write(
      `pnpm ${script} failed. Fix it before finishing. If another agent is still editing that file, leave it alone and say so:\n${out}\n`,
    );
    process.exit(2);
  }
}

// A file that changed during the checks may not be the version that passed, so store nothing then.
if (before !== null && before === filesHash()) {
  try {
    mkdirSync(dirname(passFile), { recursive: true });
    writeFileSync(passFile, JSON.stringify({ hash: before }));
  } catch {
    // Only a time saver. The checks run again next time.
  }
}
process.exit(0);
