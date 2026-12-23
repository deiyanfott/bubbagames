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

Thresholds by area, enforced by Vitest in CI and the Stop hook. Below a threshold, the build fails.

| Area                                               | Lines and functions | Branches  |
| -------------------------------------------------- | ------------------- | --------- |
| Overall (logic modules)                            | 85%                 | 80%       |
| Saves, key bindings, level generation, puzzle data | 95%                 | 90%       |
| Scenes, sprites, art and page set-up               | not gated           | not gated |

- Scenes, sprites, art and page set-up are covered by Playwright journeys instead of line counts.
  `vitest.config.ts` lists them under `coverage.exclude`.
- These are minimums. `autoUpdate` raises the thresholds in `vitest.config.ts` whenever coverage
  goes up, so the real bar is the current coverage. Commit the raised numbers with your change.
- New code has no check of its own. The thresholds are at 100% and count new files too, so new code
  outside `coverage.exclude` needs full coverage already (ADR 0011, third amendment).
- Coverage doesn't count shell scripts, so each one needs its own tests (see `scripts/*.test.mjs`).
- Coverage counts lines run, not behaviour checked. A test that runs code without asserting
  anything doesn't count, and `test-quality-reviewer` flags it.
- Never lower a threshold to make CI pass. Add tests, or ask the user.
