import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { budgetFor, classify, compare, report, runCheck } from './bundle-size.mjs';

describe('classify', () => {
  it('finds the Phaser chunk by name, with or without a folder', () => {
    expect(classify('phaser-DBMRJHOE.js')).toBe('phaser');
    expect(classify('assets/phaser-abc.js')).toBe('phaser');
  });
  it('treats everything else as game code', () => {
    expect(classify('index-DWewtT-O.js')).toBe('game');
    expect(classify('phaser-extras.css')).toBe('game');
    expect(classify('my-phaser-x.js')).toBe('game');
  });
});

describe('budgetFor', () => {
  it('adds 10% and rounds up to the next kB', () => {
    expect(budgetFor(100_000)).toBe(110_000);
    expect(budgetFor(100_001)).toBe(111_000);
    expect(budgetFor(46_820)).toBe(52_000);
  });
});

describe('compare', () => {
  const budget = { total: 1000, game: 500 };
  it('passes at or under both limits', () => {
    expect(compare({ total: 1000, game: 500 }, budget).every((r) => r.ok)).toBe(true);
  });
  it('fails only the number that is over', () => {
    const [total, game] = compare({ total: 1001, game: 400 }, budget);
    expect(total?.ok).toBe(false);
    expect(game?.ok).toBe(true);
    expect(compare({ total: 900, game: 501 }, budget).map((r) => r.ok)).toEqual([true, false]);
  });
});

describe('report', () => {
  it('prints both sizes and marks failures', () => {
    const text = report(compare({ total: 1500, game: 400 }, { total: 1000, game: 500 }));
    expect(text).toContain('FAIL All JavaScript: 1.50 kB gzip, budget 1.00 kB');
    expect(text).toContain('ok   Game code outside Phaser: 0.40 kB gzip, budget 0.50 kB');
  });
});

describe('runCheck', () => {
  /** @type {string} */
  let dir;
  /** @type {string} */
  let assetsDir;
  /** @type {string} */
  let budgetFile;
  /** @type {{ text: string, isError: boolean }[]} */
  let lines;
  const print = (/** @type {string} */ text, isError = false) => lines.push({ text, isError });
  const output = () => lines.map((l) => l.text).join('\n');
  const gz = (/** @type {string} */ text) => gzipSync(text, { level: 9 }).length;
  const phaserSource = 'phaser '.repeat(400);
  const gameSource = 'game '.repeat(200);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'bundle-size-'));
    assetsDir = join(dir, 'assets');
    budgetFile = join(dir, 'budget.json');
    mkdirSync(assetsDir);
    writeFileSync(join(assetsDir, 'phaser-x.js'), phaserSource);
    writeFileSync(join(assetsDir, 'index-y.js'), gameSource);
    writeFileSync(budgetFile, JSON.stringify({ total: 100_000, game: 50_000 }));
    lines = [];
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const run = (write = false) => runCheck({ assetsDir, budgetFile, write, print });

  it('returns 0 and prints ok rows when within budget', () => {
    expect(run()).toBe(0);
    expect(output()).toContain('ok   All JavaScript');
    expect(output()).not.toContain('FAIL');
  });

  it('returns 1 and prints FAIL when over budget', () => {
    writeFileSync(budgetFile, JSON.stringify({ total: 100_000, game: 1 }));
    expect(run()).toBe(1);
    expect(output()).toContain('FAIL Game code outside Phaser');
    expect(lines.at(-1)).toMatchObject({ isError: true });
    expect(lines.at(-1)?.text).toContain('Over budget');
  });

  it('counts the game code apart from the Phaser chunk', () => {
    writeFileSync(
      budgetFile,
      JSON.stringify({ total: gz(phaserSource) + gz(gameSource), game: gz(gameSource) }),
    );
    expect(run()).toBe(0);
    writeFileSync(
      budgetFile,
      JSON.stringify({ total: gz(phaserSource) + gz(gameSource) - 1, game: gz(gameSource) }),
    );
    expect(run()).toBe(1);
  });

  it('fails when there is no Phaser chunk', () => {
    rmSync(join(assetsDir, 'phaser-x.js'));
    expect(run()).toBe(1);
    expect(output()).toContain('Expected a phaser-*.js chunk');
  });

  it('fails when there is no game chunk', () => {
    rmSync(join(assetsDir, 'index-y.js'));
    expect(run()).toBe(1);
    expect(output()).toContain('Expected a game chunk');
  });

  it('ignores files that are not JavaScript', () => {
    rmSync(join(assetsDir, 'index-y.js'));
    writeFileSync(join(assetsDir, 'index-y.css'), 'body{}');
    expect(run()).toBe(1);
  });

  it('writes the budget as today plus 10% with a trailing newline and returns 0', () => {
    const game = gz(gameSource);
    const total = game + gz(phaserSource);
    expect(run(true)).toBe(0);
    const text = readFileSync(budgetFile, 'utf8');
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text)).toEqual({ total: budgetFor(total), game: budgetFor(game) });
    expect(output()).toContain('Wrote');
  });

  it('returns 1 with the build message when the assets folder is missing', () => {
    assetsDir = join(dir, 'nope');
    expect(run()).toBe(1);
    expect(output()).toContain('Run pnpm build');
    expect(lines[0]?.isError).toBe(true);
  });

  it('returns 1 naming the file when the budget file is missing', () => {
    rmSync(budgetFile);
    expect(run()).toBe(1);
    expect(output()).toContain(budgetFile);
    expect(output()).toContain('could not be read');
  });

  it('returns 1 when the budget file is not JSON', () => {
    writeFileSync(budgetFile, 'not json');
    expect(run()).toBe(1);
    expect(output()).toContain(budgetFile);
    expect(output()).toContain('not valid JSON');
  });

  it.each([
    ['total', { game: 5 }],
    ['game', { total: 5 }],
    ['total', { total: 0, game: 5 }],
    ['game', { total: 5, game: -1 }],
    ['total', { total: '5', game: 5 }],
    ['game', { total: 5, game: null }],
    ['total', null],
  ])('returns 1 naming "%s" when the budget is %j', (key, budget) => {
    writeFileSync(budgetFile, JSON.stringify(budget));
    expect(run()).toBe(1);
    expect(output()).toContain(budgetFile);
    expect(output()).toContain(`"${key}"`);
  });
});
