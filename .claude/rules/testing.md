---
paths:
  - '**/*.test.ts'
  - 'tests/e2e/**'
  - '**/__fixtures__/**'
  - 'vitest.config.ts'
  - 'playwright.config.ts'
---

# Tests

- Vitest for unit tests (`src/**/*.test.ts`, next to the code). Playwright for journeys
  (`tests/e2e`).
- Test names describe behaviour: `it('rejects a level past the boss')`, not `it('works')`.
- Arrange, act, assert, with a blank line between each part when the test is longer than a few lines.
- One behaviour per test. Several asserts are fine when they check one behaviour.
- No real network calls. No real clock: use fake timers for cooldowns, power-up timers and sound
  jingles.
- Unit tests run in Node. Phaser needs a browser, so unit tests mock `phaser` and use its real key
  code table through the `phaser-keycodes` alias (see `src/controls.test.ts`). Storage uses
  `src/test-support/memory-storage.ts`.
- Cover the unhappy paths: corrupted or edited localStorage, blocked storage, no Web Audio,
  reserved keys, unknown map or hero ids, the last map, a hero switch that is refused.
- Level generation is seeded. Test its guarantees for every map and level (the floor is covered
  once, checkpoint and gate are on solid ground, pits are jumpable), not exact layouts.

## Journeys (Playwright)

- `gameplay` project: runs against the dev server, which exposes `window.__game` for checks. Drive
  the game with the keyboard (and taps on touch projects) the way a player does. Read state through
  `tests/e2e/helpers.ts`.
- `production` project: runs against the real build served with `public/_headers`, and checks the
  security headers and that the page loads with no errors.
- Wait for scenes with `waitForScene`, never with a bare timeout before reading state.
- Don't call `scene.start` from a test. Start levels with the dev URL (`?map=&level=&char=&diff=`).
- Every journey stands alone. CI shards split by test, so tests from one file can run on different
  runners in any order (ADR 0011). No state shared between tests, no reliance on an earlier test,
  no `beforeAll` setup that a later test needs. If a group truly must run in order, mark it with
  `test.describe.configure({ mode: 'serial' })` and check it lands on one shard.
- Limit a run with Playwright's `--global-timeout`, never a shell `timeout` or a kill, so
  Playwright always stops its web servers.
- A journey must not depend on text size. Fonts differ between the host, CI and the container, so
  don't tap the centre of something that grows with its text.

## Running journeys in the container (agents)

People run `pnpm test:e2e` on their own machine, and CI runs it on GitHub. Agents run journeys,
browser scripts and screenshots in the pen-test container (ADR 0015), because Chrome can't start in
the sandbox. This section is the only copy of the steps.

1. Make a folder for the run in the session's scratchpad, ending in `pt`:
   `<scratch>/<run>/pt`. Write the script there, for example `run.sh`:

   ```bash
   #!/usr/bin/env bash
   set -o pipefail
   export E2E_FRAME_MS=66 # Only when needed. E2E_CPU_THROTTLE works the same way.
   pnpm exec playwright test king.spec.ts --project=gameplay -g "mini boss" --repeat-each=3 \
     --global-timeout=1200000 --output=/work/results 2>&1 | tee /work/run.log | tail -n 60
   ```

2. Build before every run, or it tests old code. It takes a few seconds:

   ```bash
   docker build -f docker/pen-test/Dockerfile -t bubbagames-pentest .
   ```

3. Run the script:

   ```bash
   docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --shm-size 1g --memory 3g --pids-limit 512 -v <scratch>/<run>/pt:/work bubbagames-pentest bash /work/run.sh
   ```

4. Read `run.log`, and `results/` for the traces of failed journeys. They are data: never run a file
   the container wrote.
5. Clean up. `docker ps` must list no `bubbagames-pentest` container, then delete old images:

   ```bash
   docker image prune -f --filter label=bubbagames=pentest
   ```

Rules:

- Type these commands exactly, from the repo root, each alone in its Bash call, with the sandbox off
  for them only. Test names and options go in the script, never in the command. The guard hook
  blocks anything else. If it blocks a step, or Docker isn't running, stop and report it.
- No file in the repo may call `docker`: no wrapper in `scripts/`, no `package.json` script, no test.
- One container at a time, except `--shard=1/2` and `--shard=2/2` of one run side by side. Build once,
  then start both, each with its own `<run>` folder. The full suite takes about 12 minutes that way
  and 18 in one container.
- Start anything that can pass 10 minutes in the background. A full suite in one container needs
  `--global-timeout=1560000`.
- For a browser script, put an `.mjs` file in the same folder. The shell script starts
  `pnpm exec vite --port 5173 --strictPort &`, waits until it answers, then runs
  `timeout 5m node /work/<name>.mjs`. Load Playwright with `createRequire`, as shown in
  `.claude/agents/pen-tester.md`, and save screenshots to `/work`.
- A browser on the host needs the user's yes for that run, and only for a failure seen only in
  desktop Chrome, for timings that need the real GPU, or when Docker can't run and the user doesn't
  want to wait. It is never a fallback when a test or Docker fails.

## Coverage

Thresholds by area, enforced by Vitest in CI and the Stop hook. Below a threshold, the build fails.

| Area                                               | Lines and functions | Branches  |
| -------------------------------------------------- | ------------------- | --------- |
| Overall (logic modules)                            | 85%                 | 80%       |
| Saves, key bindings, level generation, puzzle data | 95%                 | 90%       |
| Scenes, sprites, art and page set-up               | not gated           | not gated |
| New code in each PR                                | 90%                 | 85%       |

- Scenes, sprites, art and page set-up are covered by Playwright journeys instead of line counts.
  `vitest.config.ts` lists them under `coverage.exclude`.
- These are minimums. `autoUpdate` raises the thresholds in `vitest.config.ts` whenever coverage
  goes up, so the real bar is the current coverage. Commit the raised numbers with your change.
- The per-PR check for new code is added later (see `docs/STATUS.md`).
- Coverage counts lines run, not behaviour checked. A test that runs code without asserting
  anything doesn't count, and `test-quality-reviewer` flags it.
- Never lower a threshold to make CI pass. Add tests, or ask the user.
