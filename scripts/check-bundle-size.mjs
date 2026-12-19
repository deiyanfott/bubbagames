// Run after `pnpm build`. Measures the gzip size of the JavaScript in dist and fails when it
// passes the budget in scripts/bundle-budget.json (ADR 0013, W2). Flags: --write sets the budget
// to today's sizes plus 10%, --assets=<dir> and --budget=<file> override the default paths (the
// tests use them). See scripts/README.md.
import { fileURLToPath } from 'node:url';
import { runCheck } from './bundle-size.mjs';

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

process.exitCode = runCheck({
  assetsDir: flag('assets', '../dist/assets').replace(/\/$/, ''),
  budgetFile: flag('budget', './bundle-budget.json'),
  write: process.argv.includes('--write'),
  print: (text, isError) => (isError ? process.stderr : process.stdout).write(`${text}\n`),
});
