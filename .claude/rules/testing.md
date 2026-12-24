---
paths:
  - '**/*.test.ts'
  - '**/*.test.mjs'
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
- Agents run journeys in the container, not on the host (`.claude/rules/container-journeys.md`).

## Coverage

Every threshold in `vitest.config.ts` is 100%, checked in CI. Below it, the build fails. New files
count from the start (ADR 0011, third amendment). The Stop hook checks it too, but only while a
TypeScript file has uncommitted changes and no background agent is working. After any other
change, such as one to `scripts/*.mjs` alone, run `pnpm test:coverage` yourself.

- Scenes, `src/ui/`, sprites (`src/game/enemies.ts` and `src/game/bosses.ts` too), art and page
  set-up are covered by Playwright journeys and not by line counts. `vitest.config.ts` lists them
  under `coverage.exclude`, with two thin script entries. Adding a file there lowers the bar, so it
  needs the user's yes. A new rule goes in a file that is counted, or gets a test of its own.
- Coverage doesn't count shell scripts, so each one needs its own tests (see `scripts/*.test.mjs`).
- Coverage counts lines run, not behaviour checked. A test that runs code without asserting
  anything doesn't count, and `test-quality-reviewer` flags it.
- Never lower a threshold to make CI pass. Add tests, or ask the user.

## Fixing a bug

1. Reproduce it, and write down the steps. If you can't, say so and stop. Add it to docs/STATUS.md
   under Waiting for it to happen again. Don't fix a guess.
2. Write a test that the bug makes fail, and see it fail: a unit test for logic, a journey for what
   only shows in the browser. If no test can catch it, such as a fault on one device, say why in the
   PR.
3. Fix the cause. See the test pass, and run the tests around it.
4. Add a rule only when the same mistake could be made elsewhere. Put it in the rules that load for
   that code, in one or two lines. For a one-off, the test is enough.
