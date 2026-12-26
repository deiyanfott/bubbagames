// Checks that the pen-test Dockerfile pins the same Playwright and pnpm versions as the repo.
// Pure functions: the entry script reads the files (docs/reviews, P1).

const FROM_RE =
  /^FROM\s+mcr\.microsoft\.com\/playwright:v(\S+?)-noble(?:@sha256:[0-9a-f]{64})?\s*$/m;
const PNPM_RE = /^RUN\s+npm install --global pnpm@(\S+)\s*$/m;
const LOCK_KEY_RE = /^\s*'?@playwright\/test@([^':\s]+)'?:/gm;

/**
 * Compares the versions pinned in the Dockerfile with the lockfile and `package.json`.
 *
 * @param {{ dockerfile: string, lockfile: string, packageJson: string }} files File contents.
 * @returns {string[]} One message per problem. Empty when everything matches.
 */
export function checkDockerVersions({ dockerfile, lockfile, packageJson }) {
  /** @type {string[]} */
  const problems = [];

  const locked = [...new Set([...lockfile.matchAll(LOCK_KEY_RE)].map((m) => m[1]))];
  const from = FROM_RE.exec(dockerfile);
  if (!from) {
    problems.push(
      'Dockerfile has no FROM line like mcr.microsoft.com/playwright:v<version>-noble. Fix the FROM line in docker/pen-test/Dockerfile.',
    );
  }
  if (locked.length === 0) {
    problems.push('pnpm-lock.yaml has no @playwright/test package key. Check pnpm-lock.yaml.');
  } else if (locked.length > 1) {
    problems.push(
      `pnpm-lock.yaml has several @playwright/test versions (${locked.join(', ')}). Keep one in pnpm-lock.yaml.`,
    );
  } else if (from && from[1] !== locked[0]) {
    problems.push(
      `Dockerfile FROM tag is v${from[1]} but pnpm-lock.yaml locks @playwright/test ${locked[0]}. Change the tag and the sha256 digest together in docker/pen-test/Dockerfile (ADR 0015).`,
    );
  }

  const pnpm = PNPM_RE.exec(dockerfile);
  const manager = /^pnpm@([^+\s]+)/.exec(JSON.parse(packageJson).packageManager ?? '');
  if (!pnpm) {
    problems.push(
      'Dockerfile has no "RUN npm install --global pnpm@<version>" line. Add it to docker/pen-test/Dockerfile.',
    );
  } else if (!manager) {
    problems.push(
      'package.json has no packageManager value like pnpm@<version>. Check package.json.',
    );
  } else if (pnpm[1] !== manager[1]) {
    problems.push(
      `Dockerfile installs pnpm@${pnpm[1]} but package.json packageManager is pnpm@${manager[1]}. Change the version in docker/pen-test/Dockerfile.`,
    );
  }
  return problems;
}
