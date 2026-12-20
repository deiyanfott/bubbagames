// Run with `pnpm check:docker`. Fails when docker/pen-test/Dockerfile pins a different Playwright
// or pnpm version than pnpm-lock.yaml and package.json. Flags --dockerfile=, --lockfile= and
// --package= override the default paths (the tests use them). See scripts/README.md.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkDockerVersions } from './docker-versions.mjs';

/**
 * @param {string} name
 * @param {string} fallbackUrl
 * @returns {string}
 */
function flag(name, fallbackUrl) {
  const prefix = `--${name}=`;
  const given = process.argv.find((a) => a.startsWith(prefix));
  return given ? given.slice(prefix.length) : fileURLToPath(new URL(fallbackUrl, import.meta.url));
}

const problems = checkDockerVersions({
  dockerfile: readFileSync(flag('dockerfile', '../docker/pen-test/Dockerfile'), 'utf8'),
  lockfile: readFileSync(flag('lockfile', '../pnpm-lock.yaml'), 'utf8'),
  packageJson: readFileSync(flag('package', '../package.json'), 'utf8'),
});
for (const problem of problems) process.stderr.write(`FAIL ${problem}\n`);
if (problems.length > 0) process.exitCode = 1;
