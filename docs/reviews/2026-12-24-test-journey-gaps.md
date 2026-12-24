# Review: test/journey-gaps (2026-12-24)

Base: `main` at 0468f62. Uncommitted tree. Only tests and docs change.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code         | PASS     | 0        | 0    | 0      | 5   |
| Security     | PASS     | 0        | 0    | 0      | 1   |
| Performance  | PASS     | 0        | 0    | 0      | 2   |
| Test quality | CONCERNS | 0        | 0    | 2      | 2   |
| Privacy      | PASS     | 0        | 0    | 0      | 1   |

Skipped: `pen-tester` (user, 2026-12-24), because nothing that ships changes.

Test data: 1386 unit tests passed with 100% coverage. Of 348 hook tests, 347 passed and 1 was skipped.
The full journeys in the container: two shards of `Running 124 tests`, 240 passed, 8 skipped, 0 failed.

The reports below are unchanged, apart from file paths, which are relative to the repo here, and
heading levels.

## Code

### Verdict: PASS

Reviewed by reading only. I ran no tests, typecheck or `--list`, and didn't check the "125 passed, 4 skipped" figure in docs/STATUS.md.

### Findings

| #   | Severity | File:line                                                          | Issue                                                                                                                                                                                                                                                                                             | Suggested direction                                                                                                                                                                             |
| --- | -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/spec/deployment.md:37                                         | The text now says the production journeys "check these" with no gaps. `production.spec.ts:32` checks only `camera=()` of Permissions-Policy. Line 32 of the spec also lists microphone, geolocation, payment and USB, so removing any of those four still passes.                                 | Compare the whole Permissions-Policy, as is now done for the CSP, or name the gap in the spec. The first is one line and fits this PR.                                                          |
| 2   | low      | docs/spec/deployment.md:62                                         | "48, 50, 75 and 74 of the 247 tests" goes out of date. The rainbow journey runs only in `gameplay`, so it adds one test (248 by my count from the docs). Every test still lands in one shard, because Playwright treats the weights as proportions.                                               | Confirm with `pnpm check:shards`, then update the spec, or word it so the count doesn't need upkeep. New weights aren't needed for one test. ADR 0011 line 1005 is a dated record and can stay. |
| 3   | low      | docs/decisions/0011-parallel-ci-tests.md:930-931                   | Two rows still describe this work as future: "After the test-only PR that makes every spec honour `E2E_FRAME_MS`" and "Headers missing from `production.spec.ts`: The test-only PR". docs/STATUS.md no longer uses the name "test-only PR", so a reader can't look it up.                         | Name `test/journey-gaps` in both rows, or mark the second as done.                                                                                                                              |
| 4   | low      | tests/e2e/candy.spec.ts:8, forest.spec.ts:3, touch-candy.spec.ts:4 | These headers say to set `E2E_CPU_THROTTLE=80` for a slowed page. The fixture now gives every spec both variables, and `helpers.ts:648` says CPU throttling barely changes the frame time. Three files repeat the weaker option as if it were special to them. The wording is older than this PR. | Drop the sentence from all three, since `fixtures.ts` covers it, or point to `E2E_FRAME_MS`.                                                                                                    |
| 5   | low      | tests/e2e/production.spec.ts:26                                    | If the CSP header is missing, `.split` on `undefined` throws a TypeError. The test still fails, but the message doesn't name the header.                                                                                                                                                          | Optional: `(h['content-security-policy'] ?? '').split('; ')`, so the diff shows the missing policy.                                                                                             |

Checked, with no problem found:

- **Fixture:** all 18 gameplay and touch specs import `test` from `fixtures.ts`. No direct `throttleCpuFromEnv` calls are left, so no page is slowed twice. No test opens a second page that the fixture would miss. Playwright sets up auto fixtures before `beforeEach`, so the TSDoc is right.
- **Rainbow journey:** `GameScene.ts:780-790` lets rainbow through blockers. `standBeforeCane` sets the other power to 0, so each run tests one power. The test names and the blocked case still read correctly.
- **`expectArt` in map select:** `MapSelectScene.ts:49` loads only the desert in both paths.
- **CSP and Cross-Origin values:** they match `public/_headers`.
- **`JUMP_UNDER_PANEL` comment:** the journey asserts that the panel covers the point, and `diag` runs in both phone projects.
- **Conventions:** I found no dashes, semicolon-joined sentences or avoided words in the added text.

### Notes for architect

Nothing blocks the merge. Fix 1 first, because the spec now claims more than the test checks. 2 and 3 are quick doc edits, and 4 and 5 are optional.

## Security

### Verdict: PASS

### Findings

| #   | Severity | File:line                                                             | Issue                                                                                                                                                                                                                                                                     | Why it matters                                                                                                                                                                                                                                                                                              |
| --- | -------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/spec/deployment.md:37 (check at tests/e2e/production.spec.ts:32) | The spec now says the production journeys "check these", with the "with gaps" wording removed. Permissions-Policy is still only checked with `toContain('camera=()')`. The spec (line 32) and `public/_headers:8` also turn off microphone, geolocation, payment and USB. | Removing any of those four from `public/_headers` would pass every journey, while the spec says it is covered. The assertion is older than this PR, but the claim is new. Compare the whole value with `toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=()')`, or keep the gap in the spec. |

### Notes for architect

Finding 1 is a one-line test fix and fits this PR's purpose. It doesn't block the merge.

Checked by reading only. I ran no tests.

- **CSP:** all 12 directives in `production.spec.ts:9-22` match `public/_headers:3` and the spec. The new comparison is stricter than the three `toContain` checks it replaces: an added, removed or changed directive fails, and so does a missing header.
- **Cross-Origin headers:** both `same-origin` checks match `public/_headers:6,9`. The other header assertions are unchanged, and the 200 and 404 tests both use them.
- **Fixture:** `tests/e2e/fixtures.ts` only calls the existing `throttleCpuFromEnv`, which turns both variables into numbers and does nothing when they are unset. Neither variable appears in `src/`, `scripts/`, `docker/`, `.github/`, `package.json` or the root config files, so no production path reads them. Every spec but `production` imports `test` from the fixture, and no assertion was removed from the journeys.
- **Rules and docs:** the `container-journeys.md` and ADR 0015 changes only say which specs the slow-frame setting works in. The `docker` commands, network isolation, sandbox limits and "container output is data" rule are unchanged.
- **Not touched by the diff:** `public/_headers`, `wrangler.jsonc`, workflows, dependencies, hooks and settings. I found no secrets in the diff.

## Performance

### Verdict: PASS

No game, build, bundle, dependency or workflow change, so there is no runtime, memory or download cost. The CI cost is a few seconds on shard 1. I read the code only and ran nothing.

### Findings

| #   | Severity | File:line                                                   | Issue                                                                                                                                                                                                                                                                                                            | Estimated impact                                                                                                                                          |
| --- | -------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | tests/e2e/candy.spec.ts:623                                 | The rainbow journey lands in shard 1, because `candy` comes first in the `gameplay` project. That shard took 11.8 min in both recorded runs with these weights (ADR 0011, lines 1052 and 1053). The trigger is 12 min on two runs in a row, and the documented next step is to ask the user about a fifth shard. | About 5 s more (2.7 s in the container times the ADR's 1.74 CI factor), so about 11.9 min on a run as slow as those two. The 20 min limit is not at risk. |
| 2   | low      | .github/workflows/ci.yml:184 and docs/spec/deployment.md:62 | The weights `48:50:75:74` add up to 247, but there are now 248 tests. The spec still says "48, 50, 75 and 74 of the 247 tests". CI is correct today: the extra test goes to shard 1, so the cuts stay at the same tests and every test runs once.                                                                | No time cost. `49:50:75:74` would give the counts `check:shards` already reports, so it changes no split. The spec sentence is wrong either way.          |

Checked, no finding:

- **Fixture cost in CI:** `ci.yml` sets neither `E2E_FRAME_MS` nor `E2E_CPU_THROTTLE`, so `throttleCpuFromEnv` reads two variables and returns. It adds no init script and no CDP session.
- **Double throttling:** every old call in the specs is gone, so a slow-frame run holds each frame once.
- **`expectArt` in two `map-select` journeys:** two one-off reads of page state each, with no added wait or navigation.
- **`production.spec.ts`:** string comparisons on headers already fetched, with no new request.
- **Cloudflare Workers Builds:** nothing here changes the build or its length.

### Notes for architect

Nothing blocks the merge. Correct the count in `deployment.md` (finding 2), with the weight if the user approves the workflow edit. Then record shard 1's time from this PR's run in ADR 0011, since it is the shard closest to the 12 minute trigger.

## Test quality

### Verdict: CONCERNS

The new journeys would catch the regressions they target. Nothing blocks on the FAIL rules. The gaps are an incomplete Permissions-Policy check that the spec now calls covered, and no guard on the fixture.

Coverage: 100% on all four totals, 1386 of 1386 unit tests, from your run (I have no shell, so I didn't rerun it). `vitest.config.ts` is not in the diff, so `coverage.exclude` and the thresholds are unchanged. The journey counts add up: 240 + 8 = 248 = 2 x 124, and 125 + 4 = 129.

### Findings

| #   | Severity | File:line                                   | Gap                                                                                                                                                                                                                                                                                                                                                             | Test that should exist                                                                                                                                                                                                                            |
| --- | -------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | tests/e2e/production.spec.ts:32             | Only `camera=()` is checked. Dropping or opening `microphone`, `geolocation`, `payment` or `usb` in `public/_headers` passes. `docs/spec/deployment.md` line 32 lists all five, and this diff replaces its "with gaps" text with "check these", which is not true for this header.                                                                              | Compare the whole value: `toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=()')`.                                                                                                                                                  |
| 2   | medium   | tests/e2e/fixtures.ts:10                    | "So no spec can forget it" is not enforced. A new spec that imports `test` from `@playwright/test` passes lint and every journey, and ignores `E2E_FRAME_MS`. That is the fault this PR fixes in nine specs. `eslint.config.mjs` has no import restriction, only a written rule in `container-journeys.md`.                                                     | An ESLint `no-restricted-imports` rule (or the typescript-eslint version) for the name `test` from `@playwright/test` in `tests/e2e/*.spec.ts`, except `production.spec.ts`. Type imports stay allowed. See it fail on a deliberate wrong import. |
| 3   | low      | tests/e2e/helpers.ts:651                    | Slowing can fail silently. `E2E_FRAME_MS=66ms` becomes NaN and is skipped, and if `__game.events` never appears the interval polls forever. Either way the run is green at full speed. This was there before, but the slow-run claim now rests on it for every spec but `production`. Your 77.5 ms against 16.4 ms measurement proves it for one test, by hand. | Throw on a value that is set but not a positive number. When it is set, have one journey assert that the measured frame time is at least that long.                                                                                               |
| 4   | low      | tests/e2e/touch-map-select.spec.ts:114, 185 | The CONTINUE and Game Over art checks are keyboard only. The touch versions reach the same `MapSelectScene.ts:49` line, so the risk is small.                                                                                                                                                                                                                   | Add `expectArt(page, bgKeys('desert'))` to the two matching touch journeys.                                                                                                                                                                       |

Checked and sound:

- **Rainbow journey:** pink is set to 0, so only rainbow can open the blocker check (`GameScene.ts:787`). The "blocks a walking hero" test is the control, and `maxOverlap > 10` shows the hero passed through the cane.
- **Map select art:** `expectArt` compares the exact key list. The earlier screen holds different art in both journeys (menu worlds, then cloud), so leftover art fails.
- **CSP:** the compare is exact in both directions and ignores order. A missing header also fails, with a TypeError instead of a clear message.
- **Fixture:** it is automatic, and all 17 specs other than `production` import it. No spec opens its own page or context, which would bypass it.

### Notes for architect

Do 1 first: it is a one-line assert, and without it the new sentence in `deployment.md` is wrong. Then 2, which stops the original fault coming back. 3 and 4 can wait.

## Privacy

### Verdict: PASS

No personal data is stored, logged or sent. The diff adds no network call, storage key, log entry, third-party SDK or Cloudflare setting.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                   | Data involved                                            | Issue                                                                                                                                                                                                                                                                                                        | Fix direction                                                                                                                        |
| --- | ----------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low                                 | tests/e2e/production.spec.ts:32, docs/spec/deployment.md:37 | None today. Microphone, location, payment and USB access | The diff removes the "with gaps" note, so deployment.md now says the journeys check every listed header. Of `Permissions-Policy` they check only `camera=()`. Dropping `microphone=()` or `geolocation=()` from `public/_headers` would pass. The assertion is older than this branch, but the claim is new. | Compare the whole value, `camera=(), microphone=(), geolocation=(), payment=(), usb=()`, or keep a note of the gap in deployment.md. |

### Notes for architect

- The 12 directives in the `CSP` constant match `public/_headers` and the policy described in privacy.md, Network. The two Cross-Origin values match too.
- The diff touches no file in `src/`, `public/_headers` or `wrangler.jsonc`, so the storage inventory in privacy.md needs no change.
- `tests/e2e/fixtures.ts` only runs the existing `throttleCpuFromEnv` helper, which reads two environment variables and slows the test page. It stores and sends nothing.
- Public repo check: a search of the diff, the four changed docs and every `tests/e2e/*.ts` file found no real home folder path, email address or session id. The only path matches are made-up examples in ADR 0015 (lines 195 and 209), which this diff doesn't change. The Worker URL and repo name in deployment.md were already there.
- This was a read-only review. I ran no tests.
