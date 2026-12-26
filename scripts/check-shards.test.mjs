import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, onTestFinished } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const script = join(repoRoot, 'scripts', 'check-shards.sh');

const LIST_ARGS = 'exec playwright test --list --reporter=list';

// A stand-in for pnpm. It logs its arguments and the weights it was given, then prints the listing
// prepared for that shard. In bash, because every test starts it several times.
const pnpmStub = `#!/usr/bin/env bash
printf '%s|%s\\n' "$*" "\${PWTEST_SHARD_WEIGHTS-unset}" >> "$STUB_DIR/calls"
name=full
for arg in "$@"; do
  case "$arg" in --shard=*) name="\${arg#--shard=}" name="shard-\${name%/*}" ;; esac
done
cat "$STUB_DIR/$name"
[ ! -e "$STUB_DIR/$name.fail" ]
`;

const A = '  [gameplay] › a.spec.ts:1:1 › jumps';
const B = '  [gameplay] › a.spec.ts:9:1 › lands';
const C = '  [phone-portrait] › touch.spec.ts:3:1 › taps';

/**
 * A listing as Playwright prints it. The header and footer differ between calls, so they must not
 * be compared.
 * @param {string[]} tests
 */
const listing = (tests) =>
  ['Listing tests:', ...tests, `Total: ${tests.length} tests in 2 files`, ''].join('\n');

const workflowText = ({ total = '        shardTotal: [2]', weights = "'2:1'" } = {}) =>
  [
    'jobs:',
    '  e2e-shard:',
    total,
    '        env:',
    weights && `          PWTEST_SHARD_WEIGHTS: ${weights}`,
    '',
  ].join('\n');

/**
 * Runs the script with the stub first on PATH.
 * @param {object} [options]
 * @param {string[]} [options.full] the tests in the full list
 * @param {string[][]} [options.shards] the tests in each shard's list
 * @param {string} [options.workflow] text of the workflow, or the real one when `cwd` is given
 * @param {string} [options.cwd] a folder to run in without CI_WORKFLOW
 * @param {string[]} [options.failing] names of the listings whose command fails
 */
function run({
  full = [A, B, C],
  shards = [[A, B], [C]],
  workflow = workflowText(),
  cwd,
  failing = [],
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'check-shards-test-'));
  onTestFinished(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const scratch = join(dir, 'tmp');
  mkdirSync(scratch);
  writeFileSync(join(dir, 'pnpm'), pnpmStub);
  chmodSync(join(dir, 'pnpm'), 0o755);
  writeFileSync(join(dir, 'calls'), '');
  writeFileSync(join(dir, 'full'), listing(full));
  shards.forEach((tests, i) => {
    writeFileSync(join(dir, `shard-${i + 1}`), listing(tests));
  });
  for (const name of failing) writeFileSync(join(dir, `${name}.fail`), '');
  writeFileSync(join(dir, 'ci.yml'), workflow);
  const result = spawnSync('bash', [script], {
    cwd: cwd ?? dir,
    encoding: 'utf8',
    env: {
      PATH: `${dir}:${process.env.PATH ?? ''}`,
      STUB_DIR: dir,
      TMPDIR: scratch,
      ...(cwd ? {} : { CI_WORKFLOW: join(dir, 'ci.yml') }),
    },
  });
  return {
    status: result.status,
    stdout: result.stdout,
    calls: readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean),
    leftover: existsSync(scratch) ? readdirSync(scratch) : [],
  };
}

describe('check-shards.sh, a full split', () => {
  it('passes, counting the tests in each shard', () => {
    const r = run();

    expect(r.stdout).toBe(
      'Shard 1 of 2: 2 tests\nShard 2 of 2: 1 tests\n' +
        'check:shards: 3 tests, each in exactly one shard.\n',
    );
    expect(r.status).toBe(0);
  });

  it('gives the weights to every shard call and not to the full list', () => {
    expect(run().calls).toEqual([
      `${LIST_ARGS}|unset`,
      `${LIST_ARGS} --shard=1/2|2:1`,
      `${LIST_ARGS} --shard=2/2|2:1`,
    ]);
  });

  it('does not mind the order the shards list the tests in', () => {
    expect(run({ shards: [[C], [B, A]] }).status).toBe(0);
  });

  it('reads the total and weights from the real workflow', () => {
    const real = readFileSync(join(repoRoot, '.github', 'workflows', 'ci.yml'), 'utf8');
    const weights = /^ *PWTEST_SHARD_WEIGHTS: '([\d:]+)'$/m.exec(real)?.[1] ?? '';

    const r = run({ cwd: repoRoot, shards: [[A], [B], [C], [], []] });

    expect(r.status).toBe(0);
    expect(r.calls.slice(1)).toEqual(
      [1, 2, 3, 4, 5].map((i) => `${LIST_ARGS} --shard=${i}/5|${weights}`),
    );
  });

  it('removes its temporary folder', () => {
    expect(run().leftover).toEqual([]);
    expect(run({ shards: [[A], [C]] }).leftover).toEqual([]);
  });
});

describe('check-shards.sh, red', () => {
  it.each([
    ['a test is in no shard', [[A], [C]], `< ${B}`],
    [
      'a test is in two shards',
      [
        [A, B],
        [B, C],
      ],
      `> ${B}`,
    ],
    ['one test is missing and another is repeated, so the counts agree', [[A, A], [C]], `< ${B}`],
  ])('fails when %s', (_name, shards, difference) => {
    const r = run({ shards });

    expect(r.status).toBe(1);
    expect(r.stdout).toContain(difference);
    expect(r.stdout).toContain("check:shards: the shards don't match the full list\n");
    expect(r.stdout).not.toContain('each in exactly one shard');
  });

  it('fails when the full list names no test, even if the shards agree', () => {
    const r = run({ full: [], shards: [[], []] });

    expect(r.status).toBe(1);
    expect(r.stdout).toBe('check:shards: the full list names no test\n');
  });

  it.each(['full', 'shard-1', 'shard-2'])(
    'fails when the command for the %s list fails, though it printed every test',
    (name) => {
      const r = run({ failing: [name] });

      expect(r.status).toBe(1);
      expect(r.stdout).toContain('check:shards: listing the tests failed\n');
      // Playwright's output is shown, prefixed so it can't start a workflow command.
      expect(r.stdout).toContain('- Listing tests:\n');
    },
  );

  it.each([
    ['the weights are missing', { weights: '' }, 'PWTEST_SHARD_WEIGHTS'],
    ['the weights are not numbers', { weights: "'a:b'" }, 'PWTEST_SHARD_WEIGHTS'],
    [
      'the weights are set twice',
      { weights: "'2:1'\n          PWTEST_SHARD_WEIGHTS: '1:2'" },
      'PWTEST_SHARD_WEIGHTS',
    ],
    ['the shard total is missing', { total: '' }, 'shardTotal'],
    ['the shard total is zero', { total: '        shardTotal: [0]' }, 'shardTotal'],
    [
      'the shard total is set twice',
      { total: '        shardTotal: [2]\n        shardTotal: [3]' },
      'shardTotal',
    ],
  ])('fails before listing anything when %s', (_name, change, missing) => {
    const r = run({ workflow: workflowText(change) });

    expect(r.status).toBe(1);
    expect(r.stdout).toContain(`check:shards: no single ${missing} in `);
    expect(r.calls).toEqual([]);
  });
});
