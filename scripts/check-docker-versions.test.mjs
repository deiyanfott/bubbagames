import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// The entry runs in a child process so the test sees the exit code that CI sees.
const script = fileURLToPath(new URL('./check-docker-versions.mjs', import.meta.url));

describe('check-docker-versions.mjs', () => {
  /** @type {string} */
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'docker-cli-'));
    writeFileSync(join(dir, 'lock.yaml'), "  '@playwright/test@1.66.0':\n    resolution: {}\n");
    writeFileSync(join(dir, 'package.json'), '{"packageManager":"pnpm@10.28.0"}');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const run = (/** @type {string} */ tag) => {
    writeFileSync(
      join(dir, 'Dockerfile'),
      `FROM mcr.microsoft.com/playwright:${tag}\nRUN npm install --global pnpm@10.28.0\n`,
    );
    return spawnSync(
      process.execPath,
      [
        script,
        `--dockerfile=${join(dir, 'Dockerfile')}`,
        `--lockfile=${join(dir, 'lock.yaml')}`,
        `--package=${join(dir, 'package.json')}`,
      ],
      { encoding: 'utf8' },
    );
  };

  it('exits 1 and names both versions on a mismatch', () => {
    const result = run('v1.65.0-noble');
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('1.65.0');
    expect(result.stderr).toContain('1.66.0');
  });

  it('exits 0 when the versions match', () => {
    expect(run('v1.66.0-noble').status).toBe(0);
  });
});
