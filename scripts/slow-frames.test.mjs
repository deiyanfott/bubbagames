import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const workflow = readFileSync(join(repoRoot, '.github', 'workflows', 'slow-frames.yml'), 'utf8');

/** The spec names of each parallel job, from the `specs` lines of the matrix. */
function nightlyJobs() {
  const lines = [...workflow.matchAll(/^ +specs: (.*)$/gm)];
  return lines.map(([, specs]) => specs.split(' '));
}

// Playwright takes the names as filters. One that matches no file is ignored as long as another
// matches, so without this a renamed spec would drop out of the nightly run unnoticed.
describe('the nightly run on slow frames', () => {
  it('runs the candy, forest and reef journeys in one job and King Karrot in another', () => {
    expect(nightlyJobs()).toEqual([
      ['candy.spec.ts', 'forest.spec.ts', 'reef.spec.ts'],
      ['king.spec.ts'],
    ]);
  });

  it('gives each job its own specs', () => {
    // Without them the command would run every journey, in both jobs.
    expect(workflow).toContain('pnpm test:e2e ${{ matrix.specs }} ');
  });

  it('names only specs that exist, each with its touch spec', () => {
    const files = nightlyJobs()
      .flat()
      .flatMap((spec) => [spec, `touch-${spec}`]);
    const missing = files.filter((file) => !existsSync(join(repoRoot, 'tests', 'e2e', file)));

    expect(files).not.toHaveLength(0);
    expect(missing).toEqual([]);
  });
});
