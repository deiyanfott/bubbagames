import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const workflow = readFileSync(join(repoRoot, '.github', 'workflows', 'slow-frames.yml'), 'utf8');

/** The spec names in the job's `pnpm test:e2e` command, which goes on after a backslash. */
function nightlySpecs() {
  const command = /pnpm test:e2e (?:[^\n]*\\\n)*[^\n]*/.exec(workflow)?.[0] ?? '';
  return command.match(/[\w-]+\.spec\.ts/g) ?? [];
}

// Playwright takes the names as filters. One that matches no file is ignored as long as another
// matches, so without this a renamed spec would drop out of the nightly run unnoticed.
describe('the nightly run on slow frames', () => {
  it('runs the candy, forest and reef journeys', () => {
    expect(nightlySpecs()).toEqual(['candy.spec.ts', 'forest.spec.ts', 'reef.spec.ts']);
  });

  it('names only specs that exist, each with its touch spec', () => {
    const files = nightlySpecs().flatMap((spec) => [spec, `touch-${spec}`]);
    const missing = files.filter((file) => !existsSync(join(repoRoot, 'tests', 'e2e', file)));

    expect(files).not.toHaveLength(0);
    expect(missing).toEqual([]);
  });
});
