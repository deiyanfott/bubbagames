import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const script = join(repoRoot, 'scripts', 'ci-changes.sh');
const workflow = join(repoRoot, '.github', 'workflows', 'ci.yml');

const ZEROS = '0'.repeat(64);

// Every temporary directory made by a test, removed after it.
/** @type {string[]} */
const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/**
 * Makes a temporary directory and refuses to go on unless it exists and sits outside this
 * repository. Git must never run in the real checkout from a test.
 * @param {string} prefix
 */
function tempDir(prefix) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  dirs.push(dir);
  const rel = relative(realpathSync(repoRoot), dir);
  if (!existsSync(dir) || !(rel.startsWith('..') || isAbsolute(rel))) {
    throw new Error(`Unsafe temporary directory: ${dir}`);
  }
  return dir;
}

/** Real SHA-256 (or SHA-1) repository built the way actions/checkout leaves a pull request. */
function newRepo(format = 'sha256') {
  const dir = tempDir('ci-changes-repo-');
  const env = {
    PATH: process.env.PATH ?? '',
    HOME: dir,
    GIT_CEILING_DIRECTORIES: dirname(dir),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't',
    GIT_COMMITTER_EMAIL: 't@example.invalid',
  };
  /** @param {...string} args */
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  git('init', '-q', `--object-format=${format}`, '-b', 'main');
  // Stop here if git is not looking at the temporary repository.
  if (realpathSync(git('rev-parse', '--show-toplevel')) !== dir) {
    throw new Error('git is not running in the temporary repository');
  }
  let counter = 0;
  /**
   * @param {Record<string, string>} files
   * @returns {string} the new commit
   */
  const commit = (files) => {
    for (const [name, text] of Object.entries(files)) {
      const file = join(dir, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `${text}\n`);
    }
    git('add', '-A');
    git('commit', '-q', '-m', `c${counter++}`);
    return git('rev-parse', 'HEAD');
  };
  return { dir, env, git, commit };
}

/**
 * The common pull request: main at `base`, a branch with a code commit (`p1`) then `p2`, and a
 * merge commit as HEAD whose first parent is the base tip and second parent is p2.
 * @param {{ p2?: Record<string, string>, format?: string, moveBase?: boolean }} [options]
 */
function scenario({ p2 = { 'docs/x.md': 'y' }, format = 'sha256', moveBase = false } = {}) {
  const r = newRepo(format);
  const base = r.commit({ 'src/game.ts': 'a', 'README.md': 'r', 'docs/x.md': 'x' });
  r.git('checkout', '-q', '-b', 'pr');
  const p1 = r.commit({ 'src/game.ts': 'b' });
  const p2sha = r.commit(p2);
  r.git('checkout', '-q', 'main');
  let tip = base;
  if (moveBase) tip = r.commit({ 'src/other.ts': 'o' });
  r.git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');
  const merge = r.git('rev-parse', 'HEAD');
  return { ...r, base, p1, p2: p2sha, tip, merge };
}

/**
 * @typedef {object} Fixture
 * @property {boolean} [runsError]
 * @property {{ id: string, url: string, repo: string }[]} [runs]
 * @property {Record<string, string | null>} [jobs] conclusion of the e2e job, null for no e2e job, "ERR" for a gh failure
 * @property {Record<string, string[] | 'ERR'>} [artifacts]
 */

// A stand-in for gh. It answers what the jq programs in the script would print, from a fixture.
const ghStub = `#!${process.execPath}
const fs = require('node:fs');
const fx = JSON.parse(fs.readFileSync(process.env.GH_FIXTURE, 'utf8'));
const path = process.argv[3] ?? '';
fs.appendFileSync(process.env.GH_CALLS, path + '\\n');
const fail = () => process.exit(1);
let m;
if (process.argv[2] !== 'api') fail();
if (path.includes('/workflows/ci.yml/runs?')) {
  if (fx.runsError) fail();
  for (const r of fx.runs ?? []) console.log([r.id, r.url, r.repo].join('\\t'));
} else if ((m = path.match(/\\/runs\\/([^/]+)\\/jobs/))) {
  const v = (fx.jobs ?? {})[m[1]];
  if (v === 'ERR') fail();
  if (v) console.log(v);
} else if ((m = path.match(/\\/runs\\/([^/]+)\\/artifacts/))) {
  const v = (fx.artifacts ?? {})[m[1]];
  if (v === 'ERR') fail();
  for (const n of v ?? []) console.log(n);
} else fail();
`;

/**
 * Runs the script in the repository with a stub gh first on PATH.
 * @param {{ dir: string, env: Record<string, string> }} repo
 * @param {Record<string, string>} inputs
 * @param {Fixture} [fixture]
 */
function runScript(repo, inputs, fixture = {}) {
  const work = tempDir('ci-changes-work-');
  const bin = join(work, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'gh'), ghStub);
  chmodSync(join(bin, 'gh'), 0o755);
  writeFileSync(join(work, 'fixture.json'), JSON.stringify(fixture));
  const output = join(work, 'output');
  const calls = join(work, 'calls');
  writeFileSync(output, '');
  writeFileSync(calls, '');
  const result = spawnSync('bash', [script], {
    cwd: repo.dir,
    encoding: 'utf8',
    env: {
      ...repo.env,
      PATH: `${bin}:${repo.env.PATH}`,
      GH_TOKEN: 'stub',
      GH_FIXTURE: join(work, 'fixture.json'),
      GH_CALLS: calls,
      GITHUB_OUTPUT: output,
      ...inputs,
    },
  });
  /** @type {Record<string, string>} */
  const out = {};
  for (const line of readFileSync(output, 'utf8').split('\n')) {
    const i = line.indexOf('=');
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 1);
  }
  const ghCalls = readFileSync(calls, 'utf8').split('\n').filter(Boolean);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, out, ghCalls };
}

/** Pull request inputs for a push to the PR branch from `before` to `after`. */
function prInputs(s, extra = {}) {
  return {
    EVENT: 'pull_request',
    ACTION: 'synchronize',
    PR_BASE: s.base,
    PR_HEAD: s.p2,
    BEFORE: s.p1,
    AFTER: s.p2,
    PUSH_BEFORE: '',
    PUSH_AFTER: '',
    HEAD_REPO: 'me/game',
    REPO: 'me/game',
    ...extra,
  };
}

/** One earlier green run whose artifact matches the scenario's base tip. */
function greenFixture(s, overrides = {}) {
  return {
    runs: [{ id: '101', url: 'https://example.invalid/runs/101', repo: 'me/game' }],
    jobs: { 101: 'success' },
    artifacts: { 101: [`ci-base-${s.tip}`] },
    ...overrides,
  };
}

const RUN_URL = 'https://example.invalid/runs/101';

describe('ci-changes.sh, pull request pushes', () => {
  it('skips a docs-only push after a green run with the same base tip', () => {
    const s = scenario();
    const r = runScript(s, prInputs(s), greenFixture(s));
    expect(r.status).toBe(0);
    expect(r.out).toEqual({
      base_tip: s.tip,
      run_url: RUN_URL,
      code: 'false',
      reason: 'incremental',
    });
    expect(r.stdout).toContain(`Only docs changed since ${s.p1}`);
    expect(r.ghCalls[0]).toContain(`head_sha=${s.p1}`);
    expect(r.ghCalls[0]).toContain('status=success');
  });

  it('chains: the earlier run was itself an incremental skip', () => {
    // Run 102 skipped its journeys but its e2e job still concluded success and uploaded the record.
    const s = scenario();
    const fixture = greenFixture(s, {
      runs: [{ id: '102', url: 'https://example.invalid/runs/102', repo: 'me/game' }],
      jobs: { 102: 'success' },
      artifacts: { 102: [`ci-base-${s.tip}`] },
    });
    const r = runScript(s, prInputs(s), fixture);
    expect(r.out.reason).toBe('incremental');
    expect(r.out.run_url).toBe('https://example.invalid/runs/102');
  });

  it('skips a docs-only pull request as a whole without asking gh', () => {
    const s = scenario();
    // The PR base is the pre-PR tip and the head only changed docs, so p1 is not part of it.
    const r = runScript(s, prInputs(s, { PR_BASE: s.p1, PR_HEAD: s.p2 }));
    expect(r.out.code).toBe('false');
    expect(r.out.reason).toBe('whole-pr');
    expect(r.out.run_url).toBeUndefined();
    expect(r.ghCalls).toEqual([]);
    expect(r.stdout).toContain('Only docs or Claude config changed');
  });

  it('counts a code file moved into docs/ as code, when the move is the whole PR', () => {
    const r = newRepo();
    const base = r.commit({ 'src/game.ts': 'a', 'docs/x.md': 'x' });
    r.git('checkout', '-q', '-b', 'pr');
    r.git('mv', 'src/game.ts', 'docs/game.ts');
    r.git('commit', '-q', '-m', 'move');
    const head = r.git('rev-parse', 'HEAD');
    r.git('checkout', '-q', 'main');
    r.git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');

    const result = runScript(r, prInputs({ base, p1: base, p2: head }, { ACTION: 'opened' }));

    expect(result.out.code).toBe('true');
    expect(result.stdout.split('\n')).toContain('- src/game.ts');
  });

  it('counts a code file moved into docs/ as code, when only the latest push moves it', () => {
    const s = scenario();
    s.git('checkout', '-q', 'pr');
    s.git('mv', 'src/game.ts', 'docs/game.ts');
    s.git('commit', '-q', '-m', 'move');
    const head = s.git('rev-parse', 'HEAD');
    s.git('checkout', '-q', 'main');
    s.git('reset', '-q', '--hard', s.tip);
    s.git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');
    const inputs = prInputs(s, { BEFORE: s.p2, AFTER: head, PR_HEAD: head });

    const r = runScript(s, inputs, greenFixture(s));

    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('the push changes more than docs');
    expect(r.ghCalls).toEqual([]);
  });

  it.each(['opened', 'reopened'])('runs the journeys on action %s', (action) => {
    const s = scenario();
    const r = runScript(s, prInputs(s, { ACTION: action }), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.out.reason).toBeUndefined();
    expect(r.ghCalls).toEqual([]);
    expect(r.stdout).toContain('Not a push to a PR');
  });

  it('runs the journeys when before is all zeros', () => {
    const s = scenario();
    const r = runScript(s, prInputs(s, { BEFORE: ZEROS }), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('before is all zeros');
    expect(r.ghCalls).toEqual([]);
  });

  it('runs the journeys when before is missing from the clone', () => {
    const s = scenario();
    const r = runScript(s, prInputs(s, { BEFORE: 'ab'.repeat(32) }), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('is not an ancestor');
    expect(r.ghCalls).toEqual([]);
  });

  it('runs the journeys after a force-push (before is not an ancestor)', () => {
    const s = scenario();
    s.git('checkout', '-q', '-b', 'old', s.base);
    const stray = s.commit({ 'docs/old.md': 'o' });
    s.git('checkout', '-q', 'main');
    const r = runScript(s, prInputs(s, { BEFORE: stray }), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('is not an ancestor');
    expect(r.ghCalls).toEqual([]);
  });

  it('runs the journeys when the push contains a merge commit', () => {
    const s = scenario();
    // A docs-only merge of main into the PR branch between before and after.
    s.git('checkout', '-q', 'pr');
    s.git('checkout', '-q', '-b', 'side', s.p1);
    s.commit({ 'docs/side.md': 's' });
    s.git('checkout', '-q', 'pr');
    s.git('merge', '-q', '--no-ff', '-m', 'sync', 'side');
    const after = s.git('rev-parse', 'HEAD');
    // Rebuild the checkout merge so HEAD^2 is the new PR head, as it would be on the runner.
    s.git('checkout', '-q', 'main');
    s.git('reset', '-q', '--hard', s.tip);
    s.git('merge', '-q', '--no-ff', '-m', 'merge', 'pr');
    const r = runScript(s, prInputs(s, { AFTER: after, PR_HEAD: after }), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('the push contains a merge commit');
    expect(r.ghCalls).toEqual([]);
  });

  it('runs the journeys for a push that mixes docs and code', () => {
    const s = scenario({ p2: { 'docs/x.md': 'y', 'src/game.ts': 'c' } });
    const r = runScript(s, prInputs(s), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('the push changes more than docs');
    expect(r.ghCalls).toEqual([]);
  });

  it.each([
    ['e2e failed', 'failure'],
    ['there is no e2e job', null],
  ])('runs the journeys when %s in the earlier run', (_name, conclusion) => {
    const s = scenario();
    const r = runScript(s, prInputs(s), greenFixture(s, { jobs: { 101: conclusion } }));
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('no earlier green run with e2e passed');
    expect(r.ghCalls.some((c) => c.includes('/artifacts'))).toBe(false);
  });

  it('moves on to the next run when gh fails on one', () => {
    const s = scenario();
    const fixture = greenFixture(s, {
      runs: [
        { id: '201', url: 'https://example.invalid/runs/201', repo: 'me/game' },
        { id: '202', url: 'https://example.invalid/runs/202', repo: 'me/game' },
        { id: '101', url: RUN_URL, repo: 'me/game' },
      ],
      jobs: { 201: 'ERR', 202: 'success', 101: 'success' },
      artifacts: { 202: 'ERR', 101: [`ci-base-${s.tip}`] },
    });
    const r = runScript(s, prInputs(s), fixture);
    expect(r.out.code).toBe('false');
    expect(r.out.run_url).toBe(RUN_URL);
  });

  it('runs the journeys when listing the runs fails', () => {
    const s = scenario();
    const r = runScript(s, prInputs(s), { runsError: true });
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('could not list earlier runs');
  });

  it('skips a run with a non-numeric id without calling gh for it', () => {
    const s = scenario();
    const fixture = greenFixture(s, {
      runs: [{ id: '12x', url: RUN_URL, repo: 'me/game' }],
      jobs: { '12x': 'success' },
      artifacts: { '12x': [`ci-base-${s.tip}`] },
    });
    const r = runScript(s, prInputs(s), fixture);
    expect(r.out.code).toBe('true');
    expect(r.ghCalls).toHaveLength(1);
  });

  it('does not match an artifact name by prefix, suffix or substring', () => {
    const s = scenario();
    const wanted = `ci-base-${s.tip}`;
    const names = [wanted.slice(0, -1), `${wanted}0`, `x${wanted}`, `${wanted}-extra`, 'ci-base-'];
    const r = runScript(s, prInputs(s), greenFixture(s, { artifacts: { 101: names } }));
    expect(r.out.code).toBe('true');
    expect(r.out.run_url).toBeUndefined();
  });

  it('ignores a run from a different head repository', () => {
    const s = scenario();
    const fixture = greenFixture(s, {
      runs: [{ id: '101', url: RUN_URL, repo: 'fork/game' }],
    });
    const r = runScript(s, prInputs(s), fixture);
    expect(r.out.code).toBe('true');
    expect(r.ghCalls).toHaveLength(1);
  });

  it.each(['', 'not a repo', 'a/b/c', 'a;b/c'])('rejects the head repository %j', (repo) => {
    const s = scenario();
    const r = runScript(s, prInputs(s, { HEAD_REPO: repo }), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('head repository is missing or malformed');
    expect(r.ghCalls).toEqual([]);
  });

  it('runs the journeys when the base moved since the earlier run', () => {
    const s = scenario({ moveBase: true });
    // The earlier run recorded the old tip, the new merge commit has a different first parent.
    const old = greenFixture(s, { artifacts: { 101: [`ci-base-${s.base}`] } });
    const r = runScript(s, prInputs(s), old);
    expect(s.tip).not.toBe(s.base);
    expect(r.out.base_tip).toBe(s.tip);
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain(`on base tip ${s.tip}`);
  });

  it('accepts 40-hex SHA-1 inputs and rejects a 39 or 41 character before', () => {
    const s = scenario({ format: 'sha1' });
    expect(s.tip).toHaveLength(40);
    const ok = runScript(s, prInputs(s), greenFixture(s));
    expect(ok.out.code).toBe('false');
    expect(ok.out.base_tip).toBe(s.tip);
    for (const before of [s.p1.slice(0, 39), `${s.p1}a`]) {
      const bad = runScript(s, prInputs(s, { BEFORE: before }), greenFixture(s));
      expect(bad.out.code).toBe('true');
      expect(bad.stdout).toContain('a SHA is missing or malformed');
    }
  });

  it('prints a file name that starts with :: behind a prefix', () => {
    const s = scenario({ p2: { '::warning::boom.ts': 'z' } });
    const r = runScript(s, prInputs(s), greenFixture(s));
    expect(r.out.code).toBe('true');
    expect(r.stdout.split('\n')).toContain('- ::warning::boom.ts');
    expect(r.stdout.split('\n').some((l) => l.startsWith('::'))).toBe(false);
  });
});

describe('ci-changes.sh, base_tip output', () => {
  it('is written for a well-formed merge commit', () => {
    const s = scenario();
    const r = runScript(s, prInputs(s, { ACTION: 'opened' }));
    expect(r.out.base_tip).toBe(s.tip);
  });

  it('is absent when HEAD is not a merge commit', () => {
    const s = scenario();
    s.git('checkout', '-q', 'pr');
    const r = runScript(s, prInputs(s), greenFixture(s));
    expect(r.out.base_tip).toBeUndefined();
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('does not have the expected parents');
  });

  it('is absent for an octopus merge', () => {
    const s = scenario();
    s.git('reset', '-q', '--hard', s.tip);
    s.git('checkout', '-q', '-b', 'other', s.base);
    s.commit({ 'docs/o.md': 'o' });
    s.git('checkout', '-q', 'main');
    s.git('merge', '-q', '--no-ff', '-m', 'octopus', 'pr', 'other');
    expect(s.git('rev-list', '--parents', '-1', 'HEAD').split(' ')).toHaveLength(4);
    const r = runScript(s, prInputs(s), greenFixture(s));
    expect(r.out.base_tip).toBeUndefined();
    expect(r.out.code).toBe('true');
  });

  it('is absent when HEAD^2 is not the PR head', () => {
    const s = scenario();
    const r = runScript(s, prInputs(s, { PR_HEAD: s.p1 }), greenFixture(s));
    expect(r.out.base_tip).toBeUndefined();
    expect(r.out.code).toBe('true');
    expect(r.stdout).toContain('does not have the expected parents');
  });

  it('is absent for a push event', () => {
    const s = scenario();
    const r = runScript(s, { EVENT: 'push', PUSH_BEFORE: s.p1, PUSH_AFTER: s.p2 });
    expect(r.out.base_tip).toBeUndefined();
  });
});

describe('ci-changes.sh, push events', () => {
  it('runs the journeys for a first push with a 64-zero before', () => {
    const s = scenario();
    const r = runScript(s, { EVENT: 'push', PUSH_BEFORE: ZEROS, PUSH_AFTER: s.p2 });
    expect(r.out).toEqual({ code: 'true' });
    expect(r.stdout).toContain('Could not list the changed files');
  });

  it('runs the journeys when before is empty', () => {
    const s = scenario();
    const r = runScript(s, { EVENT: 'push', PUSH_BEFORE: '', PUSH_AFTER: s.p2 });
    expect(r.out).toEqual({ code: 'true' });
  });

  it('skips a docs-only range and runs a code range', () => {
    const s = scenario();
    const docs = runScript(s, { EVENT: 'push', PUSH_BEFORE: s.p1, PUSH_AFTER: s.p2 });
    expect(docs.out).toEqual({ code: 'false', reason: 'whole-pr' });
    expect(docs.ghCalls).toEqual([]);
    const code = runScript(s, { EVENT: 'push', PUSH_BEFORE: s.base, PUSH_AFTER: s.p1 });
    expect(code.out).toEqual({ code: 'true' });
  });
});

describe('ci.yml wiring', () => {
  const text = readFileSync(workflow, 'utf8');

  it('cancels an older run on a pull request, and never one on main', () => {
    // On main a docs push skips the journeys, so it must not cancel those of the push before it.
    expect(text).toContain(
      'concurrency:\n' +
        "  group: ci-${{ github.ref == 'refs/heads/main' && github.run_id || github.ref }}\n" +
        '  cancel-in-progress: true\n',
    );
    // A block on a single job could cancel that job on main again.
    expect(text.match(/^ *concurrency:/gm)).toHaveLength(1);
  });

  it('maps the changes job outputs from the diff step', () => {
    for (const name of ['code', 'reason', 'run_url']) {
      expect(text).toContain(`${name}: \${{ steps.diff.outputs.${name} }}`);
    }
  });

  it('runs the script from the diff step', () => {
    expect(text).toMatch(/id: diff\n(?:.*\n)*?\s+run: bash scripts\/ci-changes\.sh\n/);
  });

  it('reads base_tip for both upload steps and the artifact name', () => {
    const ifs = text.match(/if: .*steps\.diff\.outputs\.base_tip != ''/g) ?? [];
    expect(ifs).toHaveLength(2);
    expect(text).toContain('name: ci-base-${{ steps.diff.outputs.base_tip }}');
  });

  it('writes the same output names the workflow reads', () => {
    const shell = readFileSync(script, 'utf8');
    for (const name of ['code', 'reason', 'run_url', 'base_tip']) {
      expect(shell).toContain(`echo "${name}=`);
    }
  });
});
