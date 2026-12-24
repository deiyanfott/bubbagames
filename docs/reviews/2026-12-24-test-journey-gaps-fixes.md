# Fix list: the journey gaps branch (2026-12-24)

Triage of docs/reviews/2026-12-24-test-journey-gaps.md (`test/journey-gaps`, uncommitted on 0468f62).
**The user approved G1 to G5 on 2026-12-24.**

There are 13 findings (2 medium, 11 low). Two are split below, because their parts get different
answers. With duplicates merged, the work is five steps, G1 to G5. Each claim was checked by reading the
code. Nothing was run.

## Decisions

| Finding                               | Decision  | Reason                                                                                                           |
| ------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------- |
| code #1, sec #1, tests #1, privacy #1 | FIX NOW   | True. The spec says the journeys check the header, and they check one of its five parts (G1)                     |
| code #5                               | FIX NOW   | True. Same function, one line (G1)                                                                               |
| tests #2                              | FIX NOW   | True. Nine specs had this fault, and a short lint rule stops it coming back (G2)                                 |
| tests #3, invalid values              | FIX NOW   | True. A typing mistake gives a green run at full speed, and every spec now relies on this helper (G3)            |
| tests #3, frame-time check            | FIX LATER | It only matters on a slow run, so it belongs with the slow-frame CI job (G5 records it)                          |
| code #4                               | FIX NOW   | True. The three headers recommend the weaker setting (G4)                                                        |
| code #2, perf #2, the spec sentence   | FIX NOW   | True. There are 248 tests (G5)                                                                                   |
| perf #2, the weight in `ci.yml`       | REJECT    | The weights are proportions. 48 already gives 49, 50, 75 and 74, so 49 would change no split                     |
| code #3                               | FIX NOW   | True. Both rows describe finished work as future (G5)                                                            |
| perf #1                               | FIX LATER | No change to make now. Read the shard times of this PR's run (see Fix later)                                     |
| tests #4                              | REJECT    | `MapSelectScene.ts:49` picks the art from the run mode, not the input, and the keyboard journeys cover that line |

## Steps

### G1. Compare the whole Permissions-Policy

Owner: `test-writer`. File: `tests/e2e/production.spec.ts`, in `expectSecurityHeaders`.

1. Replace the `toContain('camera=()')` line with
   `expect(h['permissions-policy']).toBe('camera=(), microphone=(), geolocation=(), payment=(), usb=()');`
2. Above the CSP comparison, add
   `expect(h['content-security-policy'], 'the Content-Security-Policy header').toBeDefined();`
   Don't use `?? ''` as the review suggests. The type is `string`, so the strict lint rules should
   refuse it (`no-unnecessary-condition`).

Check: the `production` project passes in the container. Once, take `, usb=()` out of the expected
value, see both header tests fail, and revert it.

### G2. A lint rule for the wrong `test`

Owner: `game-dev`. File: `eslint.config.mjs`, a new block before `prettier`:

```js
{
  // Playwright's own `test` ignores E2E_FRAME_MS. The production build has nothing to slow down.
  files: ['tests/e2e/**/*.spec.ts'],
  ignores: ['tests/e2e/production.spec.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        name: '@playwright/test',
        importNames: ['test'],
        message: 'Import test from ./fixtures, so E2E_FRAME_MS works.',
      },
    ],
  },
},
```

It belongs in this PR because it guards what the PR fixes. It needs no new package, and only the name
`test` is refused, so the type imports of `Page`, `JSHandle` and `CDPSession` stay valid. `fixtures.ts`
and `helpers.ts` don't match `*.spec.ts`, and `production.spec.ts` is ignored.

Check: `pnpm lint` passes. Once, import `test` from `@playwright/test` in `levels.spec.ts`, see
`pnpm lint` fail with the message, and revert it.

### G3. Refuse an invalid slow-down value

Owner: `test-writer`. File: `tests/e2e/helpers.ts`, at `throttleCpuFromEnv`.

1. Add a helper, not exported, that reads one variable by name. Unset gives `undefined`. Anything but a
   finite number of 1 or more, an empty value included, throws an `Error` such as
   `E2E_FRAME_MS must be a number of 1 or more, not "66ms".`
2. Use it for both variables, before either one slows the page. A CPU rate of 1 stays valid and does
   nothing.
3. Add to the TSDoc that an invalid value throws.

Check, in the container with one `menus` journey: it fails with the message for `E2E_FRAME_MS=66ms`
and for `E2E_CPU_THROTTLE=fast`, and passes with `E2E_FRAME_MS=66` and with neither set.

### G4. Old advice in three spec headers

Owner: `test-writer`. Files: `tests/e2e/candy.spec.ts`, `forest.spec.ts` and `touch-candy.spec.ts`.
Remove the sentence that starts with "Set `E2E_CPU_THROTTLE=80`". Rewrap the comment by hand.

Check: `E2E_CPU_THROTTLE` is left only in `helpers.ts` and `fixtures.ts` under `tests/e2e`.

### G5. Docs

Owner: main session.

1. `docs/spec/deployment.md`, line 62: "`PWTEST_SHARD_WEIGHTS` in `ci.yml` splits the tests between them
   in the proportion 48:50:75:74, because the slow journeys come first in the list (ADR 0011, third
   amendment). `pnpm check:shards` prints the current counts." In the sentence on run 51339301151,
   "before the last four tests" becomes "before later tests were added".
2. `docs/decisions/0011-parallel-ci-tests.md`, lines 930 and 931: the slow-frame job comes "After
   `test/journey-gaps`, which makes every spec but `production` honour `E2E_FRAME_MS`". The headers row
   gets `test/journey-gaps` under When and "Done there" at the start of Why. Line 1005 is a dated record
   and stays.
3. `docs/STATUS.md`: add G1 to G3 to this phase. Add to the slow-frame CI job item that one journey
   checks the measured frame time is at least `E2E_FRAME_MS` (this review, tests #3).

Check: `pnpm format:check` passes, and `pnpm check:shards` still gives 49, 50, 75 and 74, 248 in all.

Acceptance for all steps: `pnpm lint`, `pnpm typecheck` and `pnpm format:check` pass, and CI is green.
No new review round is needed.

## Fix later

- **tests #3, frame-time check:** with the slow-frame CI job in docs/STATUS.md.
- **perf #1, shard 1:** the last full run of PR #52 (51484415881) had 11.8 minutes of tests in shard 1,
  12m16s with set-up. The trigger in ADR 0011 counts minutes of tests, so it isn't met. This PR adds
  about 5 s. After its CI run, add the times to the open item in docs/STATUS.md. If a shard passes 12
  minutes of tests twice in a row, ask the user about a fifth shard, as docs/spec/deployment.md says.
