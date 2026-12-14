#!/usr/bin/env node
// Stop: if TypeScript files changed, run lint, typecheck and tests. On failure, exit 2 so
// Claude keeps working and fixes them. Skips when a previous Stop hook already sent
// Claude back (stop_hook_active), to avoid loops, and when nothing is installed yet.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
if (input.stop_hook_active) process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
if (!existsSync(join(projectDir, 'node_modules'))) process.exit(0);

const changed =
  spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: projectDir,
    encoding: 'utf8',
  }).stdout ?? '';
if (!/\.(ts|tsx)$/m.test(changed)) process.exit(0);

// Lint, typecheck, then unit tests with coverage, so a drop below the coverage thresholds also
// sends Claude back. The Playwright journeys are slower, so they run in CI and in qa-tester.
for (const script of ['lint', 'typecheck', 'test:coverage']) {
  const r = spawnSync('pnpm', [script], { cwd: projectDir, encoding: 'utf8' });
  if (r.status !== 0) {
    const out = `${r.stdout ?? ''}\n${r.stderr ?? ''}`.trim().slice(-4000);
    process.stderr.write(`pnpm ${script} failed. Fix it before finishing:\n${out}\n`);
    process.exit(2);
  }
}
process.exit(0);
