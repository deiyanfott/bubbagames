import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, onTestFinished } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const gate = join(repoRoot, 'scripts', 'e2e-gate.sh');
const changes = join(repoRoot, 'scripts', 'ci-changes.sh');
const workflows = join(repoRoot, '.github', 'workflows');

const RUN_URL = 'https://github.com/me/game/actions/runs/101';

// The three green cases: the journeys ran, or they were skipped for one of two reasons.
const RAN = { CHANGES_RESULT: 'success', CODE: 'true', SHARD_RESULT: 'success' };
const WHOLE_PR = {
  CHANGES_RESULT: 'success',
  CODE: 'false',
  SHARD_RESULT: 'skipped',
  REASON: 'whole-pr',
};
const INCREMENTAL = { ...WHOLE_PR, REASON: 'incremental', RUN_URL };

/**
 * Runs the gate with only the given inputs in its environment, so nothing leaks in from CI.
 * @param {Record<string, string>} inputs
 * @param {string} [cwd]
 */
function run(inputs, cwd) {
  const result = spawnSync('bash', [gate], {
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', ...inputs },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

/**
 * @param {Record<string, string>} inputs
 * @param {string} why the words that name the rule that turned it red
 */
function expectRed(inputs, why) {
  const r = run(inputs);
  expect(r.status).toBe(1);
  expect(r.stdout).toMatch(/^Red: [^\n]*\n$/);
  expect(r.stdout).toContain(`Red: ${why} (`);
  expect(r.stderr).toBe('');
}

/** @param {Record<string, string>} inputs */
function expectGreen(inputs) {
  const r = run(inputs);
  expect(r.stderr).toBe('');
  expect(r.stdout).toMatch(/^Green: [^\n]*\n$/);
  expect(r.status).toBe(0);
  return r.stdout;
}

const NOT_SUCCESS = ['failure', 'cancelled', 'skipped', '', 'neutral', 'Success', 'success\nx'];

describe('e2e-gate.sh, green', () => {
  it('passes when code changed and every shard passed', () => {
    expect(expectGreen(RAN)).toBe('Green: every shard passed.\n');
  });

  it('passes when the whole PR has no code and the shards were skipped', () => {
    expect(expectGreen(WHOLE_PR)).toContain('no code changed in this PR');
  });

  it('passes a docs-only push and links the run that passed the journeys', () => {
    expect(expectGreen(INCREMENTAL)).toContain(`same base tip: ${RUN_URL}\n`);
  });
});

describe('e2e-gate.sh, red', () => {
  it.each(NOT_SUCCESS)('fails every green case when the changes job result is %j', (result) => {
    for (const inputs of [RAN, WHOLE_PR, INCREMENTAL]) {
      expectRed({ ...inputs, CHANGES_RESULT: result }, 'the changes job did not succeed');
    }
  });

  it.each(NOT_SUCCESS)('fails changed code when the shard result is %j', (result) => {
    expectRed({ ...RAN, SHARD_RESULT: result }, 'code changed and the shards did not all pass');
  });

  it.each(['success', 'failure', 'cancelled', '', 'neutral', 'Skipped', 'skipped\nx'])(
    'fails a skip when the shard result is %j',
    (result) => {
      for (const inputs of [WHOLE_PR, INCREMENTAL]) {
        expectRed(
          { ...inputs, SHARD_RESULT: result },
          'no code changed but the shards were not skipped',
        );
      }
    },
  );

  it.each(['', 'TRUE', 'False', 'yes', ' true', 'true\n', 'true\nfalse', 'false\ntrue'])(
    'fails when code is %j',
    (code) => {
      for (const inputs of [RAN, WHOLE_PR, INCREMENTAL]) {
        expectRed({ ...inputs, CODE: code }, 'the changes job did not say whether code changed');
      }
    },
  );

  it.each(['', 'docs', 'WHOLE-PR', 'whole-pr\n', 'whole-pr\nincremental'])(
    'fails a skip when the reason is %j',
    (reason) => {
      expectRed(
        { ...INCREMENTAL, REASON: reason },
        'the reason for skipping is missing or unknown',
      );
    },
  );

  it.each([
    '',
    'http://github.com/me/game/actions/runs/101',
    'https://',
    'github.com/me/game',
    `see ${RUN_URL}`,
    `${RUN_URL} x`,
    `${RUN_URL}\n::error::x`,
    `x\n${RUN_URL}`,
  ])('fails an incremental skip when the run link is %j', (url) => {
    expectRed({ ...INCREMENTAL, RUN_URL: url }, "the earlier run's link is missing or malformed");
  });

  it.each(['whole-pr', 'incremental', 'unknown'])(
    'fails changed code that also carries the reason %j',
    (reason) => {
      expectRed({ ...RAN, REASON: reason, RUN_URL }, 'code changed but there is a reason to skip');
    },
  );

  it('fails with no inputs at all', () => {
    expectRed({}, 'the changes job did not succeed');
  });
});

/** @param {string} value the value as bash's %q writes it */
function quoted(value) {
  return spawnSync('bash', ['-c', 'printf %q "$1"', '_', value], { encoding: 'utf8' }).stdout;
}

describe('e2e-gate.sh, values with shell characters', () => {
  // The quotes are balanced on purpose: a script that evaluated the value would then run it, not
  // stop at a syntax error.
  const nasty = '$(touch ran1); `touch ran2` && touch ran3 | "a" \'b\'\n::error::boom';

  function emptyDir() {
    const dir = mkdtempSync(join(tmpdir(), 'e2e-gate-'));
    onTestFinished(() => {
      rmSync(dir, { recursive: true, force: true });
    });
    return dir;
  }

  it.each([
    ['CHANGES_RESULT', 'changes'],
    ['SHARD_RESULT', 'e2e-shard'],
    ['CODE', 'code'],
    ['REASON', 'reason'],
  ])('prints %s quoted on one line and runs nothing', (name, label) => {
    const dir = emptyDir();

    const r = run({ ...WHOLE_PR, [name]: nasty }, dir);

    expect(r.status).toBe(1);
    expect(r.stderr).toBe('');
    expect(r.stdout).toMatch(/^Red: [^\n]*\n$/);
    expect(r.stdout).toContain(`${label}=${quoted(nasty)}`);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('runs nothing in a run link it accepts', () => {
    const dir = emptyDir();
    const url = 'https://x/$(touch${IFS}ran1);`touch${IFS}ran2`';

    const r = run({ ...INCREMENTAL, RUN_URL: url }, dir);

    expect(r.status).toBe(0);
    expect(r.stdout.endsWith(`: ${url}\n`)).toBe(true);
    expect(readdirSync(dir)).toEqual([]);
  });
});

/**
 * The sets of outputs ci-changes.sh writes together, read from its source. Each run of
 * consecutive `echo "name=value" >> "$GITHUB_OUTPUT"` lines is one set.
 */
function outputSets() {
  const source = readFileSync(changes, 'utf8')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'));
  /** @type {Record<string, string>[]} */
  const sets = [];
  let isOpen = false;
  let parsed = 0;
  for (const line of source) {
    const write = /^\s*echo "(\w+)=([^"]*)" >> "\$GITHUB_OUTPUT"$/.exec(line);
    if (write) {
      if (!isOpen) sets.push({});
      sets[sets.length - 1][write[1]] = write[2];
      parsed += 1;
    }
    isOpen = write !== null;
  }
  return { sets, parsed, mentions: source.join('\n').split('GITHUB_OUTPUT').length - 1 };
}

describe('the contract between ci-changes.sh and e2e-gate.sh', () => {
  const { sets, parsed, mentions } = outputSets();
  const decisions = sets.filter((set) => 'code' in set);

  it('reads every output ci-changes.sh writes', () => {
    // A write in another form would go unread, and the cases below would miss it.
    expect(parsed).toBe(mentions);
    const names = sets.flatMap((set) => Object.keys(set));
    expect(new Set(names)).toEqual(new Set(['base_tip', 'run_url', 'code', 'reason']));
    expect(sets.filter((set) => 'run_url' in set)).toEqual([{ run_url: '$url' }]);
  });

  it('knows every decision ci-changes.sh can make', () => {
    expect(new Set(decisions.map((set) => JSON.stringify(set)))).toEqual(
      new Set([
        '{"code":"true"}',
        '{"code":"false","reason":"whole-pr"}',
        '{"code":"false","reason":"incremental"}',
      ]),
    );
  });

  it.each(decisions)('is green for the outputs %j once the shards have done their part', (set) => {
    // The shard job runs only when code is "true" (checked against ci.yml below), and only an
    // incremental skip has a run link, which GitHub gives as an https URL.
    expectGreen({
      CHANGES_RESULT: 'success',
      SHARD_RESULT: set.code === 'true' ? 'success' : 'skipped',
      CODE: set.code,
      REASON: set.reason ?? '',
      RUN_URL: set.reason === 'incremental' ? RUN_URL : '',
    });
  });
});

/** @param {string} file the workflow's text without comment lines */
function readWorkflow(file) {
  return readFileSync(join(workflows, file), 'utf8')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');
}

/**
 * The text of each job, by job id.
 * @param {string} text
 */
function jobs(text) {
  const body = text.slice(text.indexOf('\njobs:\n') + '\njobs:\n'.length);
  return new Map(
    body.split(/^(?= {2}[\w-]+:$)/m).flatMap((block) => {
      const id = /^ {2}([\w-]+):$/m.exec(block);
      return id ? [[id[1], block]] : [];
    }),
  );
}

describe('ci.yml gate wiring', () => {
  const ci = jobs(readWorkflow('ci.yml'));
  const e2e = ci.get('e2e') ?? '';
  const steps = e2e.split(/^(?= {6}- )/m).slice(1);
  const checkout = steps.find((step) => step.includes('uses: actions/checkout@')) ?? '';
  const decision = steps.find((step) => step.includes('scripts/e2e-gate.sh')) ?? '';
  const always = '${{ always() }}';

  it('runs the e2e job even when the run is cancelled, after both jobs it reads', () => {
    expect(e2e).toContain(`\n    if: ${always}\n`);
    expect(e2e).toContain('\n    needs: [changes, e2e-shard]\n');
  });

  it('checks out and decides even when the run is cancelled', () => {
    expect(checkout).toContain(`\n        if: ${always}\n`);
    expect(decision).toContain(`\n        if: ${always}\n`);
    expect(steps.indexOf(checkout)).toBe(0);
  });

  it('merges the report only after failed shards, never for a cancelled run', () => {
    const report = steps.filter((step) => step !== checkout && step !== decision);

    expect(report).toHaveLength(6);
    for (const step of report) {
      // The lookahead refuses a condition that carries on to a second line.
      expect(step).toMatch(/\n {8}if: needs\.e2e-shard\.result == 'failure'\n(?! {9})/);
    }
  });

  it('never lets a failed step or job pass', () => {
    expect(e2e).not.toContain('continue-on-error');
  });

  it.each([
    ['CHANGES_RESULT', 'needs.changes.result'],
    ['SHARD_RESULT', 'needs.e2e-shard.result'],
    ['CODE', 'needs.changes.outputs.code'],
    ['REASON', 'needs.changes.outputs.reason'],
    ['RUN_URL', 'needs.changes.outputs.run_url'],
  ])('passes %s from %s', (name, source) => {
    expect(decision).toContain(`\n          ${name}: \${{ ${source} }}\n`);
  });

  it('runs the gate script and nothing else in the decision step', () => {
    expect(decision.trimEnd().endsWith('\n        run: bash scripts/e2e-gate.sh')).toBe(true);
  });

  it('runs the shards exactly when code is "true"', () => {
    expect(ci.get('e2e-shard')).toContain("\n    if: needs.changes.outputs.code == 'true'\n");
  });

  it('gives one positive weight to each shard', () => {
    const shard = ci.get('e2e-shard') ?? '';
    const indexes = /shardIndex: \[([\d, ]+)\]/.exec(shard)?.[1].split(',').map(Number);
    const total = Number(/shardTotal: \[(\d+)\]/.exec(shard)?.[1]);
    const weights = /PWTEST_SHARD_WEIGHTS: '([\d:]+)'/.exec(shard)?.[1].split(':').map(Number);

    expect(indexes).toEqual(Array.from({ length: total }, (_, i) => i + 1));
    expect(weights).toHaveLength(total);
    expect(weights?.every((weight) => weight > 0)).toBe(true);
  });
});

describe('typescript-7-watch.yml', () => {
  it('has no job that could answer for a required check', () => {
    const all = jobs(readWorkflow('typescript-7-watch.yml'));
    const names = [...all].flatMap(([id, block]) => [id, /^ {4}name: (.+)$/m.exec(block)?.[1]]);

    expect(all.size).toBeGreaterThan(0);
    for (const required of ['check', 'e2e', 'pr-title']) expect(names).not.toContain(required);
  });
});
