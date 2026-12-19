import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// The entry runs in a child process so the test sees the exit code that CI sees.
const script = fileURLToPath(new URL('./check-bundle-size.mjs', import.meta.url));

describe('check-bundle-size.mjs', () => {
  /** @type {string} */
  let dir;
  /** @type {string} */
  let budgetFile;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'bundle-cli-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'assets', 'phaser-x.js'), 'phaser '.repeat(400));
    writeFileSync(join(dir, 'assets', 'index-y.js'), 'game '.repeat(200));
    budgetFile = join(dir, 'budget.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const run = (/** @type {{ total: number, game: number }} */ budget) => {
    writeFileSync(budgetFile, JSON.stringify(budget));
    return spawnSync(
      process.execPath,
      [script, `--assets=${join(dir, 'assets')}`, `--budget=${budgetFile}`],
      { encoding: 'utf8' },
    );
  };

  it('exits 1 when the build is over budget', () => {
    const result = run({ total: 100_000, game: 1 });
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('FAIL');
  });

  it('exits 0 when the build is within budget', () => {
    const result = run({ total: 100_000, game: 50_000 });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('ok   All JavaScript');
  });
});
