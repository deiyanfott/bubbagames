// Logic for the bundle size check. The entry script scripts/check-bundle-size.mjs only reads
// command line flags and calls runCheck, so everything here can be unit tested.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/**
 * Sorts built JavaScript file names into Phaser and game code. vite.config.ts names the Phaser
 * chunk `phaser-<hash>.js`, so the file name is enough to tell them apart.
 * @param {string} fileName
 * @returns {'phaser' | 'game'}
 */
export function classify(fileName) {
  return /^phaser-.*\.js$/.test(fileName.slice(fileName.lastIndexOf('/') + 1)) ? 'phaser' : 'game';
}

/**
 * Compares measured gzip sizes with the budget. Sizes and budgets are in bytes.
 * @param {{ total: number, game: number }} sizes
 * @param {{ total: number, game: number }} budget
 * @returns {{ name: string, size: number, limit: number, ok: boolean }[]}
 */
export function compare(sizes, budget) {
  return [
    { name: 'All JavaScript', size: sizes.total, limit: budget.total },
    { name: 'Game code outside Phaser', size: sizes.game, limit: budget.game },
  ].map((row) => ({ ...row, ok: row.size <= row.limit }));
}

/**
 * Today's size plus 10%, rounded up to a whole kilobyte (1000 bytes).
 * @param {number} bytes
 * @returns {number}
 */
export function budgetFor(bytes) {
  return Math.ceil((bytes * 11) / 10 / 1000) * 1000;
}

/**
 * Formats the comparison rows as one line each, marking the ones over budget with FAIL.
 * @param {{ name: string, size: number, limit: number, ok: boolean }[]} rows
 * @returns {string}
 */
export function report(rows) {
  return rows
    .map(
      (r) =>
        `${r.ok ? 'ok  ' : 'FAIL'} ${r.name}: ${(r.size / 1000).toFixed(2)} kB gzip, ` +
        `budget ${(r.limit / 1000).toFixed(2)} kB`,
    )
    .join('\n');
}

/**
 * Reads the budget file and checks that `total` and `game` are positive numbers.
 * @param {string} budgetFile
 * @returns {{ budget: { total: number, game: number } } | { error: string }}
 */
function readBudget(budgetFile) {
  let data;
  try {
    data = JSON.parse(readFileSync(budgetFile, 'utf8'));
  } catch (cause) {
    const reason = cause instanceof SyntaxError ? 'is not valid JSON' : 'could not be read';
    return { error: `Budget file ${budgetFile} ${reason}.` };
  }
  for (const key of ['total', 'game']) {
    const value = data?.[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      return { error: `Budget file ${budgetFile} needs a positive number for "${key}".` };
    }
  }
  return { budget: { total: data.total, game: data.game } };
}

/**
 * Measures the gzip size of the JavaScript in `assetsDir` and compares it with the budget.
 * Prints through `print` and never exits the process.
 * @param {{
 *   assetsDir: string,
 *   budgetFile: string,
 *   write: boolean,
 *   print: (text: string, isError?: boolean) => void,
 * }} options
 * @returns {0 | 1} The exit code: 0 when within budget, 1 otherwise.
 */
export function runCheck({ assetsDir, budgetFile, write, print }) {
  if (!existsSync(assetsDir)) {
    print(`No build found at ${assetsDir}. Run pnpm build.`, true);
    return 1;
  }
  const files = readdirSync(assetsDir).filter((f) => f.endsWith('.js'));
  if (!files.some((f) => classify(f) === 'phaser')) {
    print('Expected a phaser-*.js chunk in the assets folder. Run pnpm build.', true);
    return 1;
  }
  if (!files.some((f) => classify(f) === 'game')) {
    print('Expected a game chunk besides phaser-*.js in the assets folder. Run pnpm build.', true);
    return 1;
  }

  const sizes = { total: 0, game: 0 };
  for (const f of files) {
    const bytes = gzipSync(readFileSync(`${assetsDir}/${f}`), { level: 9 }).length;
    sizes.total += bytes;
    if (classify(f) === 'game') sizes.game += bytes;
  }

  if (write) {
    const written = { total: budgetFor(sizes.total), game: budgetFor(sizes.game) };
    writeFileSync(budgetFile, `${JSON.stringify(written, null, 2)}\n`);
    print(`Wrote ${budgetFile}: ${JSON.stringify(written)}`);
  }

  const loaded = readBudget(budgetFile);
  if ('error' in loaded) {
    print(loaded.error, true);
    return 1;
  }
  const rows = compare(sizes, loaded.budget);
  print(report(rows));
  if (rows.some((r) => !r.ok)) {
    print('Over budget. Trim the bundle, or raise scripts/bundle-budget.json with a reason.', true);
    return 1;
  }
  return 0;
}
