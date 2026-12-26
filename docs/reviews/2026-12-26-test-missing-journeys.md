# Review: the missing browser journeys (PR #67)

Branch `test/missing-journeys` at 0362291 against `main` at 585c926, reviewed on 2026-12-26. A later docs commit,
e7af263, only moved the cache item in docs/STATUS.md.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | CONCERNS | 0        | 0    | 1      | 6   |
| Security     | PASS     | 0        | 0    | 0      | 5   |
| Performance  | PASS     | 0        | 0    | 0      | 3   |
| Test quality | CONCERNS | 0        | 0    | 3      | 8   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |

Skipped: `pen-tester`, by the user's choice.

Test data: 1529 unit tests in 33 files pass with 100% coverage. The full suite in the container ran 140 and
140 tests: 267 passed, 13 were skipped and none failed. CI run 51886188822 at cf5e686 is green in `check`,
which includes the version check of the pen-test image, and in all five `e2e-shard` jobs. Only docs changed
after cf5e686.

The reports are unchanged, except that local paths are now paths in the repo and the headings are one level
lower.

Checked by the main session after the reports came in:

- **Retries (tests #11):** the logs of run 51886188822 show no failed try and no flaky test. All 267 journeys
  passed at the first try.
- **CI time of the new journeys (performance #1):** in that run the new and changed journeys took 1.58 times as
  long as in the container, corrected for the speed of each runner. The note in ADR 0011 assumes 1.74. The five
  shard jobs took 8.0, 8.1, 9.5, 9.9 and 8.8 minutes.
- **The digest (security, not checked):** the build of the image by its tag alone printed this digest for
  `v1.66.1-noble`. The build by digest then took every layer up to the source from the cache.

## Code quality

### Verdict: CONCERNS

No critical or high findings. `src/` is unchanged, so nothing here can crash the game, lose a save or softlock a player. I read the code and ran nothing. I did not check the image digest, the workers-sdk source or the CI run times.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                                                                                                        | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Suggested direction                                                                                                                                                                      |
| --- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium                              | tests/e2e/helpers.ts (`spawnWatched`, the `g.events.on('update', ...)` leap recorder), used by candy.spec.ts, `leaps[1].atMs - leaps[0].atMs >= MINI_HOP_GAP_MS` | The Mini's gap check can fail with correct game code. Phaser emits `update` before the scene's own update (`Systems.js:357-359`), so each hop is stamped one frame late. The measured gap is the real gap plus the difference between two frame lengths. On normal the second hop comes on the first frame after 800 ms, because the hop itself lasts only about 530 ms at 60 fps. If the frame after hop 1 is longer than the one after hop 2, the result can be under 800. This is worked out from the code, not seen failing. The nightly slow-frame job runs `candy` with no retries, though at about 15 fps the longer hop should hide it. The risk is highest near full speed with uneven frames. | Record leaps on `postupdate`, which fires in the same step as the hop, so `time.now` is the hop's own time. The strict `t > nextAction` in `updateGingerMini` then guarantees the bound. |
| 2   | low                                 | tests/e2e/production.spec.ts:26 and tests/e2e/serve-dist.mjs:40                                                                                                  | Stale comments. They say Cloudflare's handling of a 404 is open or not confirmed and point to docs/STATUS.md. This PR removes that item and answers the question in docs/spec/deployment.md.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Point both at docs/spec/deployment.md, Security headers, and keep its caveat that the live site was not asked.                                                                           |
| 3   | low                                 | tests/e2e/touch.spec.ts:350                                                                                                                                      | The new fullscreen journey was inserted between the comment "`openPuzzle` and `dropPower` below are set-up shortcuts. The taps are real." and the test it describes. It now sits on a test that uses neither.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Move the comment back above `riddle answers and hangman letters are tapped`.                                                                                                             |
| 4   | low                                 | docker/pen-test/Dockerfile:11, with scripts/docker-versions.mjs:5                                                                                                | The check accepts any digest and compares only the tag. A bump that changes the tag and keeps the old digest passes `check:docker` and uses the old image. The Dockerfile and ADR 0015 both say so, so it is a known gap that relies on memory.                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Accept it, or have the check compare the tag and digest with a recorded pair. That is a separate change if wanted.                                                                       |
| 5   | low                                 | docs/STATUS.md:124-128                                                                                                                                           | Accessibility is still an unchecked open item, and a loose line below it says "not for now (user, 2026-12-26)". The two read as a contradiction.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Put the decision inside the item, or replace the item with it.                                                                                                                           |
| 6   | low                                 | tests/e2e/levels.spec.ts (`dropIntoLava`, `g.hp < 14`)                                                                                                           | The full life bar is hard-coded in what is now a shared helper. The line was moved, not new. If `HP_MAX` rises, the "hit" goal is never seen correctly.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Pass `HP_MAX` into the page function, as the other specs do.                                                                                                                             |
| 7   | low                                 | tests/e2e/touch-candy.spec.ts:83 and touch-forest.spec.ts:67                                                                                                     | The two jump journeys are the same steps with a different map and blocker.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Move the finger steps into one helper in touch-helpers.ts that takes the blocker kind. Optional.                                                                                         |

**Checked and in agreement**

- **Test counts:** 20 new tests take 260 to 280. Skips go from 9 to 13, which leaves 16 new ones that run. The weights 52:48:62:65:53 add up to 280 and match in ci.yml, ADR 0011 and deployment.md.
- **ADR 0011 note:** the 30 runner speeds are six runs of five shards. The 2.5 minutes of room follows from 8.6 minutes a shard.
- **STATUS:** ten test items are removed and one is left, as "ten of the eleven" says.
- **Deploy command:** README, deployment.md, ADR 0005 and STATUS agree. The remaining `npx wrangler preview` is the unused default.
- **Journeys against `src/`:** these match:
  - drop tables and the reward's place
  - enemy states and ranges
  - fire ant score
  - one warning per life, reset on respawn
  - lava on the last life
  - lock failure log
  - held clock for a hidden tab
- **`isFoeInAir`:** reliable, because the enemy and floor collider runs before the hero overlap.

### Notes for architect

Fix 1 first, since a flaky journey costs reruns on every PR. Findings 2 and 3 are quick comment fixes that belong in this PR, and the rest can wait.

## Security

### Verdict: PASS

No critical, high or medium findings. There are five low ones, all about wording or upkeep.

### Findings

| #   | Severity | File:line                                                                                                         | Issue                                                                                                                                                                                                                                                                                       | Why it matters                                                                                                                                                                                                                                                          |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `scripts/docker-versions.mjs:34`, `scripts/README.md:40-42`                                                       | After a Playwright bump, the CI error says "Change the tag in docker/pen-test/Dockerfile", and the README says the same. Neither mentions the digest. If someone changes only the tag, `FROM_RE` (lines 4 to 5) and the comparison at line 32 pass, and the build still uses the old image. | This PR makes the digest the part that counts, so the existing instruction now leads to the mismatch that ADR 0015:379-381 warns about. The pen-test container would keep an old Chromium and OS while CI is green. Fix: name the digest in the message and the README. |
| 2   | low      | `docs/spec/deployment.md:33` against line 37, `docs/STATUS.md:30`, `docs/decisions/0011-parallel-ci-tests.md:948` | The spec opens with "A 404 gets the same security headers" as a fact, then ends with "whether it runs the same code is not proven". STATUS and ADR 0011 say "answered" with no caveat.                                                                                                      | The first sentence is stronger than the evidence for the live site. Suggested opening: "By Cloudflare's public code and a local run, a 404 gets the same security headers".                                                                                             |
| 3   | low      | `tests/e2e/production.spec.ts:26`, `tests/e2e/serve-dist.mjs:40`                                                  | Both comments send the reader to `docs/STATUS.md` for the Cloudflare 404 question. The first calls it "open". This PR removes that open item.                                                                                                                                               | The pointers are stale and contradict the spec. Point them at `docs/spec/deployment.md`, Security headers.                                                                                                                                                              |
| 4   | low      | `docs/decisions/0005-pnpm-and-strict-tooling.md:92-95`                                                            | "If the build fails, revert the PR" now sits beside the new deploy command. Reverting #66 removes `wrangler`, so `pnpm exec wrangler deploy` would fail until the dashboard has the old command back. Only `docs/reviews/2026-12-26-build-pin-wrangler-fixes.md:243-244` says so.           | It fails closed, but someone reverting in a hurry would block deploys, security fixes included. Add that sentence to the ADR.                                                                                                                                           |
| 5   | low      | `README.md:126`                                                                                                   | The preview command is still `npx wrangler preview`. This was there before the PR, and preview builds are documented as off.                                                                                                                                                                | If previews are turned on, this command keeps the `npx` download fallback that the PR removes from deploys. No action needed while they are off.                                                                                                                        |

**Checked, no finding**

- **404 claim:** the asset-worker code bundled in the installed miniflare 5.20261217.1 matches the spec. `handleRequest` returns through `attachCustomHeaders`, which has no status check. Only a path outside the base path returns earlier, and "a path on this site" covers that. This is the bundled copy, not the GitHub source or what Cloudflare runs live.
- **Cache note in STATUS:** it fits the same code and the `/assets/*` rule in `public/_headers:12-13`.
- **Dockerfile:** the digest is well formed and the regex accepts it. Its comment that only the digest counts is right.
- **`ci.yml`:** the diff changes only the shard weights. Permissions, action SHAs and `run:` steps are untouched.
- **Tests:** the new code adds no requests to outside hosts, secrets or dependencies. `window.__game` and `window.__log` are used only from test code. `src/` and `public/` are not in the diff.
- **Private details:** a search of the diff for home paths, temp paths, the local user name and two common email domains found nothing. The CI run IDs, repo name and Worker address are not secret.

**Not checked**

- Whether the digest belongs to `v1.66.1-noble`. That needs the registry or the build output, and I had neither.
- The `wrangler dev` 404 run and the dashboard change. I have only the docs' word for both.
- Whether Cloudflare's build image has its own `wrangler` on the PATH, which could affect "fails when the package is missing".

### Notes for architect

Do finding 1 first: it is a small text change that stops the next Playwright bump from leaving an old image in place. Findings 2 to 4 are one-sentence edits that fit in this PR, and 5 can wait.

## Performance

### Verdict: PASS

No critical, high or medium findings. I read the diff, workflows and ADR but ran nothing and had no access to the CI logs. The per-test medians and `check:shards` output are therefore taken as given.

### Findings

| #   | Severity | File:line                                                  | Issue                                                                                                                                                                   | Estimated impact                                                                                                                                                                                                                                                             |
| --- | -------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/decisions/0011-parallel-ci-tests.md:1238              | The new journeys' times rest on a guessed factor of 1.74, with observed values of 1.3 and 2.8. The note says so, but doesn't give the range it implies.                 | About 62 s in the container becomes 1.3 to 2.9 minutes on CI. At 2.8, the room left falls from 2.5 to about 1.4 minutes. Even five average new journeys on one shard would add only about 0.35 minutes to it, so the weights still hold. Check against this PR's own CI run. |
| 2   | low      | .github/workflows/ci.yml:92                                | "The journeys cost about 42 runner minutes" is slightly old.                                                                                                            | Now about 43.5: 40.5 of tests plus 5 x 0.6 of set-up. Only worth changing if `ci.yml` is edited anyway, because an edit there reruns all the shards.                                                                                                                         |
| 3   | low      | tests/e2e/levels.spec.ts (`HIDDEN_MS`, hidden tab journey) | 3.3 s of fixed waiting, the only fixed waits in the new journeys. The hidden time only has to be clearly longer than the 500 ms slack, so 1,500 ms would also prove it. | Saves about 1.5 s a run. Optional.                                                                                                                                                                                                                                           |

### Checks that hold

**Counts**

- The weights add up to 280, which is 260 + 16 + 4. Always skipped is 9 + 4 = 13.

**Shard times**

- The rows add up to 40.7 (before), 40.5 (chosen) and 40.7 (six shards) minutes, equal within rounding.
- 5 x 8.6 - 40.5 = 2.5 minutes of room, as stated.
- 16% is consistent with the model. An 8.2 minute shard passes 12 minutes on a runner about 1.39 times slower. If 1 of the 30 speeds is that slow, five shards give 1 - (29/30)^5 = 16%.
- 43% before also fits, because the 10.9 minute shard needs a runner only 1.05 times slower.
- Six shards need one about 1.68 times slower, so "almost none" is fair within the model's stated limits.
- The new weights are worth having: the slowest shard drops from 10.9 to 8.2 minutes. A sixth shard isn't needed yet.

**Journey speed and set-up**

- The new journeys wait on game state, not on fixed times, apart from finding 3.
- Each one loads its own page. Sharing that would break the rule that every journey stands alone, and 2 to 7 s each leaves little to save.
- The skipped touch journeys skip before the game loads.
- Hooks and listeners added by the helpers go away with the page, so nothing carries over between tests.

**Nightly `Slow frames` job (not mentioned in the PR's figures)**

- It gains 12 of the 16 journeys: 4 candy, 5 forest and 3 touch.
- At 6 to 14 s each and the same 1.74, that is about 2 to 4 minutes. The job took 6.5 minutes when it was added, so it stays well inside its 22 minute test limit. I didn't see a more recent time.

**Pen-test image**

- Pinning by digest adds no layers or build steps. If the digest is the image the tag already gave, nothing new needs downloading. I didn't check that the two match.
- CI never builds this image, so CI time doesn't change.

**Cloudflare and bundle**

- Still one build per merge, with no new dependency, no `src/` change and no budget change. `pnpm exec` avoids a possible download of wrangler during the deploy.

### Notes for architect

Nothing blocks the merge. After this PR's first full CI run, compare the 16 real times and the five shard times with the note, and replace the 1.74 guess if they differ much.

## Test quality

### Verdict: CONCERNS

Nothing here triggers a FAIL. `src/` is unchanged, coverage is 100% on statements, branches, functions and lines (1529 unit tests, your figures), and `vitest.config.ts` isn't in the diff, so no threshold dropped and `coverage.exclude` didn't grow. All ten removed STATUS items have a journey. The 20 new test entries (16 run, 4 skip on the other orientation) fit your totals of 280 tests and 13 skipped.

I read the diff, the helpers and the game code behind each journey. I ran nothing. "Would survive" below comes from reading the code, not from a trial.

### Findings

| #   | Severity | File:line                                                               | Gap                                                                                                                                                                                                                                                                                                                                                                                                   | Test that should exist                                                                                                                                                                      |
| --- | -------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `tests/e2e/helpers.ts:1009-1019`, `candy.spec.ts:524`                   | Confirms the other reviewer's finding. Phaser emits the scene's `update` event before it calls `GameScene.update`, so each hop is stamped one frame late. If the frame after hop 2 is shorter than the frame after hop 1, a correct gap can read under 800 ms. Hops are also found by polling for `v.y < 0`. The rise lasts about 267 ms, so a longer frame could miss a hop and fail `[true, true]`. | Record the hop where it happens. Wrap `foe.body.setVelocity`, and note `g.time.now` and the direction when `y < 0`. That fixes both problems.                                               |
| 2   | medium   | `helpers.ts:989-993`, `candy.spec.ts:484-506`, `forest.spec.ts:696-722` | The marshmallow, elf, chimp and evil fairy titles promise a warning first, but only state names are recorded. A squat, throw, crouch or flash of 0 ms would survive. No unit test names `MARSHMALLOW_SQUAT_MS`, `ELF_THROW_MS`, `CHIMP_CROUCH_MS` or `FAIRY_FLASH_MS` either. The warning is what lets a player dodge.                                                                                | Store `t` with each state and assert the time from warning to action is at least the spec value (400, 300, 300, 400 ms). `setState2` already receives `t`, so this adds no frame-rate risk. |
| 3   | medium   | `levels.spec.ts:225-266`                                                | The enemy half only asserts that nothing drops. It catches the wrong table, but deleting the `rollDrop`/`dropPower` lines in `onEnemyKilled` would survive. The unit tests cover `rollDrop`, not that call.                                                                                                                                                                                           | A second kill with the roll fixed at 0.05 that leaves one `blue` where the enemy died.                                                                                                      |
| 4   | low      | `forest.spec.ts:669-690`                                                | The set-up pins the mosquito 45 px from the hero during the glow. This is a fair answer to slow frames, but it hides whether the dart reaches from its real hover distance (about 150 px). Speed 0 was caught. A much slower dart would probably survive.                                                                                                                                             | Also assert the dart's velocity when it starts (360 px/s on normal), or its reach over 500 ms of physics steps.                                                                             |
| 5   | low      | `forest.spec.ts:709-722`, `candy.spec.ts:497-506`                       | The fairy title says "one thorn bolt", but only `shots[0]` is checked, so a double shot passes. The same applies to the elf. Shots aren't ordered against states, so firing at the start of the flash would pass too.                                                                                                                                                                                 | Assert the shots up to the first hit equal `['thornbolt']` and `['peppermint']`, and record the foe's state with each shot.                                                                 |
| 6   | low      | `levels.spec.ts:278-326`                                                | The test holds back `requestAnimationFrame` itself, so "the loop stands still while hidden" checks the simulation, not the game. The title's "stops the game" claims too much. The power-up assertion is real: it failed when `clock.resumed()` was removed.                                                                                                                                          | Keep the frame check as a set-up guard, and title the test after the power-up time.                                                                                                         |
| 7   | low      | `levels.spec.ts:303`                                                    | The fixed 300 ms wait assumes the frame in flight has finished. On a slower frame, `hidden.frame` is read too early and the test fails for no reason. The 3 s wait is justified, because real time passing is what is tested.                                                                                                                                                                         | Expose `held` and wait for `held.length > 0` with `polling: 100`. Don't use `raf` polling while frames are held.                                                                            |
| 8   | low      | `reef.spec.ts:475-497`                                                  | The gap is read once, after the key is released. A hero that jitters at the edge can pass if the sample is lucky, which may be why the 12 px breakage survived.                                                                                                                                                                                                                                       | Record the largest gap over the 30 frames after first contact, with the key still held, and assert on that.                                                                                 |
| 9   | low      | `candy.spec.ts:523-524`                                                 | The hop gap has only a lower bound, taken from the game's own constant. Changing `MINI_HOP_GAP_MS` itself, or hopping far too rarely, would survive.                                                                                                                                                                                                                                                  | Assert the spec's 800 as a literal, plus a loose upper bound.                                                                                                                               |
| 10  | low      | `touch.spec.ts:350-351`                                                 | The new test sits between the comment about `openPuzzle` and `dropPower` and the riddle test it describes. The comment now reads as if it covers the fullscreen test.                                                                                                                                                                                                                                 | No test. Move the comment back above the riddle test.                                                                                                                                       |
| 11  | low      | `playwright.config.ts:25`                                               | CI allows 1 retry, so five green shards don't rule out a flaky pass. The "no retries" evidence covers only the container.                                                                                                                                                                                                                                                                             | No test. Look for "flaky" in the logs of run 51886188822 before the merge.                                                                                                                  |

**Checked and sound:**

- **Boulder:** the second ending does overlap the boulder, as your breakage showed, and the respawn is the game's own.
- **GAME OVER:** the lava does the damage, and the cause and lives are asserted.
- **Nutcracker:** exact counts are read after the following move begins.
- **Touch:** jump and attack use real touches, and the fire ant's score of 40 rules out a death by falling.
- **Fullscreen:** the failed step and the error name are both asserted.

### Notes for architect

Fix 1 before the merge, because it can fail CI at random, and do 2 and 5 with it since all three change `spawnWatched`. Then do 3, and check 11. The rest can wait.

## Privacy

### Verdict: PASS

Nothing new is stored, logged or sent, and the docs reveal nothing personal.

### Findings

| #   | Severity | File:line | Data involved | Issue | Fix direction |
| --- | -------- | --------- | ------------- | ----- | ------------- |
| -   | -        | -         | -             | None  | -             |

### Notes for architect

I read the full diff against `docs/spec/privacy.md`. This was a read-only review and I ran no tests.

- **Game:** the diff touches no file in `src/`, `public/` or `wrangler.jsonc`, so the storage inventory, log contents, CSP and Cloudflare logging settings don't change. There is no new network call or SDK.
- **New test recordings:** `__foe`, `__ant`, `__lastDropAt`, `__realRandom` and `__showTab` live on the test page's `window`. They hold only game state, timings and saved functions. The tests add no storage writes, uploads or console output.
- **Log reads:** the new journeys check the existing `loseLife`, `hero inside blocker` and `lock failed` entries. The values they check (cause, lives, step and error name) are ones privacy.md, Diagnostics allows.
- **Test artifacts:** the PR changes only the shard weights in `ci.yml`. Traces are still kept only on failure, from localhost pages. Retention is 1 day for blob reports and 7 days for the merged report.
- **Docs:** I searched the diff for email addresses, home folder paths and account ids, and found none. The new text holds CI run ids, commit hashes, a public image digest and "user" with dates. The `deiyanfott` GitHub name was already in the README and deployment.md.
- **Docker digest:** it pins the image the pen-test container already uses and adds no data flow. I didn't check that the digest matches the tag, which is a question for the security review.
