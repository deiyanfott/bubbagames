# Review of PR #78: running bosses stay on the screen on slow frames

Branch `fix/boss-runs-on-slow-frames` against `main`, at 1ed60de, on 2026-12-27. PR 3 of ADR 0018.

| Lens        | Verdict  | Critical/high/medium/low |
| ----------- | -------- | ------------------------ |
| Code        | PASS     | 0/0/0/3                  |
| Security    | PASS     | 0/0/0/0                  |
| Performance | PASS     | 0/0/1/1                  |
| Test        | CONCERNS | 0/0/1/5                  |
| Privacy     | PASS     | 0/0/0/0                  |

`pen-tester` was skipped (user). The reports are as the reviewers wrote them, with repo paths in place of full paths
and smaller headings.

## Code

### Verdict: PASS

I reviewed by reading only. I ran no tests, typecheck or lint.

### Findings

| #   | Severity | File:line                    | Issue                                                                                                                                                                                                                                                                                                                                                                                 | Suggested direction                                                                                                                          |
| --- | -------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | src/game/bosses.ts:878       | "His next look ends the run" is wrong when the guard fires in a physics step. The `update` in that same frame still judges from the old `this.x`, so it can set the run speed again, and the check after `update` stops him again. The run ends one update later. That is why the second call exists, but the comment doesn't say so. The `stopAtEdge` comment (enemies.ts:413) does. | Say that an update judges from the place before the frame's steps and can send him at the wall again. The run ends at most one update later. |
| 2   | low      | src/game/bosses.ts:878-879   | "On a fast frame he has stopped long before, so this does nothing" is stronger than the PR's own measurement. ADR 0018 lines 108-109 record the guard acting once at 17 ms, in a frame that held more than one step.                                                                                                                                                                  | Say "when a frame holds one step" instead of "on a fast frame".                                                                              |
| 3   | low      | src/game/step-guard.ts:28-29 | "That is where King Karrot and the Nutcracker are put back in each update" leaves out the Evil Pirate Queen, one of the three bosses the rule is for. Her update ends in the same clamp to `T` and `W - T` (bosses.ts:721). A reader would think her limit differs.                                                                                                                   | Name all three, or say "where these bosses are put back in each update".                                                                     |

### What I checked

- **Drawn-place formula: correct for Phaser 4.3.0.**
  - `Body.updateFromGameObject` (Body.js:1066) sets `position.x = x + scaleX * (offset.x - displayOriginX)`. With `scaleX` 1 that inverts to the PR's formula.
  - `bosses.ts` and the boss code in `GameScene.ts` never scale a boss. Minis use half-size textures and boxes. A later `setScale` on a boss would break the formula.
  - `postUpdate` adds the body's travel to the sprite, so the result is the place he is drawn. The only difference is the warning shudder (up to 1.5 px), when his speed is 0.
  - The queen's 4 px is right: her box centre is 28 + 40 = 68. I took the sprite's centre of 72 from the PR and didn't check the texture width.
- **Step order:** `worldstep` fires after the first step and each extra one, after colliders (World.js:1088 and 1138). The scene's `update` runs before `postUpdate`. Both guard calls are therefore needed, and they are in the right places.
- **No softlock:** the guard only stops a boss within one step of 48 px. The fastest step is 19.5 px, so he stops nearer than about 68 px, inside the 110 px margin. The next look at his new place ends the run. The time limits are still there as a fallback.
- **Rules of play:** speed, damage, warnings and the 110 px margin are unchanged in the diff. With one step a frame, the fastest run ends before the guard can act.
- **State:** `boss` and `mini` are cleared in `init`, a beaten mini is set to `undefined`, and `stopAtWall` checks `active`. The guard adds no timers, listeners or per-step allocations.
- **Input modes:** no input code changed, so keyboard and touch behave the same.
- **Journeys:** the bullet journey now reads the body after each step, which fits the fault described. Dropping the live `intro` look loses nothing, because the logged length (over 1,900 ms) still checks the entrance.

### Notes for architect

Nothing blocks the merge. All three findings are comment wording and fit in one small commit. Fix #1 first, because it hides why the call after `update` must stay.

## Security

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line | Issue       | Why it matters |
| --- | ----------------------------------- | --------- | ----------- | -------------- |
| -   | -                                   | -         | No findings | -              |

What the verdict rests on:

- **Runtime code:** `src/game/step-guard.ts`, `stopAtWall` in `src/game/bosses.ts` and `src/scenes/GameScene.ts:379,386,2219` only do arithmetic on physics state and set a velocity. They add no DOM writes, storage, URL or network use.
- **Dev-only code:** the diff doesn't touch it. `window.__game` and `window.__log` are still behind `import.meta.env.DEV` (`src/main.ts:62-64`), and `diag` is still compared with `=== '1'` (`src/diag.ts:43`). The new `window.__reach` global is set only in `tests/e2e/king.spec.ts`.
- **Config:** headers, dependencies, workflows, `wrangler.jsonc`, hooks and permissions are not in the diff. The only `.claude/` change is two table rows in the `codebase-overview` skill.
- **`send_metrics` note:** `docs/spec/deployment.md:27` matches `wrangler.jsonc:18`. I did not check wrangler's own documentation on what it sends.
- **Private or local data:** I read the full diff and searched the 13 changed files. I found no local paths, email addresses, usernames, tokens or secrets. The docs mention only PR numbers, commit hashes and a CI run number.

Not checked: commit messages, commit author details and the PR description (I have no git or `gh` access). Nothing was run.

### Notes for architect

Nothing to fix for security. Since the repo is public, give the PR description and commit messages a quick look for private details, because this review didn't cover them.

## Performance

### Verdict: PASS

I read the diff, the Phaser calls it uses and the CI settings. I ran nothing. The bundle sizes and journey times are the ones you gave me.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                 | Issue                                                                                                                                                                                                                                                        | Estimated impact                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --- | ----------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium                              | tests/e2e/king.spec.ts:732, 751 (weights in .github/workflows/ci.yml:189) | The three journeys add about 59 s of tests. They sit next to each other in the file, so they probably land in the same shard. The weights `52:48:62:65:53` add up to 280 tests and were set before these journeys. I did not work out which shard gets them. | About 1.0 min, or up to 1.7 min with ADR 0011's 1.74 container-to-CI factor. That factor probably reads high here, because most of the time is held frames. A shard of about 8.2 min would go to 9.2 to 9.9 min, less any tests that move to the next shard. ADR 0011 says a job passes 12 min on a 1.33x runner once its shard holds about 8.6 min. The suite had about 3.5 min of room by the ADR's earlier estimate, so this uses 30 to 50% of it. The 20 min job limit is not at risk. |
| 2   | low                                 | tests/e2e/king.spec.ts:751                                                | The longest new journey (24 s) keeps the default 60 s test timeout.                                                                                                                                                                                          | 24 s x 1.74 is about 42 s. On the slowest runner seen (1.44x) it is about 60 s, if the time scaled fully, which held frames mostly don't. A timeout would cost a retry. Check the first CI time. If it is over 40 s, use `test.setTimeout(90_000)`, as two journeys in this file already do.                                                                                                                                                                                               |

**Checked, no problem**

- **Allocation:** none in the new code. `stopBossesAtWall` makes two optional calls. `stopAtWall` returns after up to three string comparisons unless the boss is running. The rest is number arithmetic, a plain `displayOriginX` getter and `Body.setVelocityX`, which sets the existing vector. No closures, arrays or objects.
- **Cost per frame:** at most two bosses, once per physics step and once per update. At 100 ms a frame that is about 7 passes, too little to notice on a mid-range phone.
- **The second call, after the boss updates** (GameScene.ts:2219), is needed: an update can set a new velocity before the next step.
- **Leaks:** no new listener, tween, object or texture in the game. The guard uses the existing `worldstep` listener, which goes with the world at each level start. `boss` and `mini` are cleared at level start, and `mini` when it is beaten. The `worldstep` listeners in the journeys last only as long as the test page.
- **Bundle:** +0.38 kB (+0.12 kB gzip), no new dependency, and `scripts/bundle-budget.json` is not in the diff.
- **Start-up and Cloudflare:** `generateArt` is untouched. The build steps don't change, so build minutes per merge stay the same.
- **Nightly run:** `slow-frames.yml` doesn't run `king.spec.ts`, so its time doesn't change.

### Notes for architect

Nothing to fix before merging. After the first full CI run, read the slowest shard's time and the time of the 24 s journey. Work out new weights only if the 12 minute rule in docs/spec/deployment.md is met.

## Test

### Verdict: CONCERNS

Nothing here blocks the merge once CI run 52094503834 is green. I ran nothing. I read the code and rely on your figures.

**Would the tests catch the fault coming back?** Yes for the fault itself.

- **Whole guard removed:** at 100 ms a mini queen covers 90 px a frame, the Nutcracker 85 and an enraged King Karrot 97.5. The boss's look uses last frame's place, so a run that ends at the wall overshoots by one to two frames of travel. By my arithmetic it always ends below 48 px, which fits your 0 of 6.
- **Call after a step removed:** caught, 6 of 6.
- **Call after an update removed:** caught 6 of 6, but it depends on frame phase (finding 2).
- **Drawn-place correction reverted:** mostly missed (finding 1).

**Did the repairs weaken the two journeys?**

- **Mini boss shot:** no. The bounds, the health check and the shield check are the same, and it now reads every physics step.
- **CONTINUE:** slightly (finding 3). The length check still catches the old-clock fault it was written for.

**Coverage:** 1544 of 1544 unit tests pass, with 100% lines, functions, statements and branches (your run). `vitest.config.ts` is not in the diff, so `coverage.exclude` did not grow and no threshold dropped. `src/game/step-guard.ts` is counted. `stopAtWall` is in `src/game/bosses.ts`, which was already excluded, so the 100% says nothing about it.

### Findings

| #   | Severity | File:line                    | Gap                                                                                                                                                                                                                                                                                                                                                    | Test that should exist                                                                                                                                                                                                                                                                                                                                                                     |
| --- | -------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium   | `src/game/bosses.ts:881`     | No unit test runs `stopAtWall`. Only the journeys do. Going back to the body's centre shifts the mini queen by 2 px, which shows only when a run to the right stops in the last 2 px. Your earlier version did exactly this and failed 1 of 12, so CI would usually stay green.                                                                        | In `bosses.test.ts`, run the real `Boss` as a full-size and a mini queen, with the body placed so that the drawn place and the body's centre give different answers, at both walls. Also check that a move such as `shoot` and an inactive boss are left alone. `FakeBody` in `src/test-support/fake-boss-host.ts` needs `position` and `offset`, and `FakeSprite` needs `displayOriginX`. |
| 2   | low      | `tests/e2e/king.spec.ts:682` | The call after an update matters only when the step guard stops the boss while his last drawn place is still outside the 110 px margin. I estimate that at about half of runs for the queen, so three runs could miss it now and then. The 0.17 px margin is not a flake risk: once he is relaunched after a stop, the next step always ends below 48. | Start one run from a chosen place that forces this case, or record that it happened at least once. More random repeats are the weaker choice.                                                                                                                                                                                                                                              |
| 3   | low      | `tests/e2e/king.spec.ts:845` | With the live `intro` look gone, only the log gap of over 1900 ms shows the entrance. Those times are real page time, so a long hitch after `arena difficulty` could hide a shortened entrance. Nothing shows he was in `intro`.                                                                                                                       | Record his state from the first Game update with a listener set before ENTER, and assert that it was `intro` and how much game time it lasted. That works at any frame rate.                                                                                                                                                                                                               |
| 4   | low      | `tests/e2e/king.spec.ts:693` | The journey works out the drawn place with the same formula as the guard, so an error in the formula would be in both.                                                                                                                                                                                                                                 | Also record the sprite's own `x` once a frame at `postupdate`, and check it against the same limits.                                                                                                                                                                                                                                                                                       |
| 5   | low      | `tests/e2e/king.spec.ts:751` | The full-size queen and Nutcracker have no journey. Below half health they run 1.3 times faster than the minis. King Karrot covers the `this.boss` call and the ADR table covers them by measurement, so the risk is small.                                                                                                                            | The full-size queen case in finding 1 is enough.                                                                                                                                                                                                                                                                                                                                           |
| 6   | low      | `tests/e2e/king.spec.ts:655` | Older than this PR: the bounds let a shot break up to 100 px short of King Karrot's centre, though his body edge is only 36 px from it. Reading every step now allows a tighter check.                                                                                                                                                                 | Assert that the shot's last place is within about one step (6.7 px at 400 px/s) of touching his body's left edge.                                                                                                                                                                                                                                                                          |

**What could make the new journeys flaky**

- **Limits:** low risk. The guard acts before the step, so 48 and 912 hold at any frame length. A boss can rest exactly on 48 through the clamp, and the test allows equality.
- **Slow runner:** a frame longer than 100 ms still passes, because the frame check only has a lower bound. The likelier failure is time: page load, the entrance, 30 measured frames (3 s) and three runs share the 60 s test limit, and the run wait has 30 s. You gave no durations, so check them in the CI run.
- **Hidden flakes:** CI retries once, so look for "flaky" in that run and not only for green.
- **Starting mid-move:** handled. A run already under way only adds to the count, and the wait still needs a different move after it.

**Other checks**

- **Touch:** no touch journey is needed, because the guard doesn't depend on input.
- **Shards:** the weights still add up to 280 for 289 tests. That is allowed, but check the shard times.
- **Riddle failure:** its level has no boss and this guard acts only on bosses, so I see no link to this change. The enemy hit is still a guess, as STATUS says.

### Notes for architect

Do finding 1 first: it is cheap, and it covers a mistake already made once on this branch. Finding 3 is next, and the rest can wait. Before merging, confirm that the CI run is green with no flaky `king.spec.ts` journeys.

## Privacy

### Verdict: PASS

### Findings

| #    | Severity | File:line | Data involved | Issue               | Fix direction |
| ---- | -------- | --------- | ------------- | ------------------- | ------------- |
| none |          |           |               | No privacy findings |               |

### Notes for architect

Checked by reading the full diff, `docs/spec/privacy.md`, `wrangler.jsonc` and parts of the installed wrangler code. I ran nothing.

- **Storage, network, SDKs, device data:** the `src/` changes (`step-guard.ts`, `bosses.ts`, `GameScene.ts`) only do position and velocity arithmetic and set a velocity. They add no storage, requests, dependencies, device reads or URL parameters, so the privacy.md inventory needs no change.
- **Log entries:** none added or changed in `src/`. The new journeys only read existing `move` entries.
- **Tests:** `window.__shot` and `window.__reach` in `tests/e2e/king.spec.ts` hold game coordinates in page memory only, and are not in the shipped game.
- **`send_metrics` note (`docs/spec/deployment.md:115`):** it matches `wrangler.jsonc:16-18` and doesn't conflict with privacy.md, Hosting. The setting was already on `main`. This PR only documents it.
  - The installed wrangler (`node_modules/wrangler/wrangler-dist/cli.js:56860-56871`) turns metrics off when the setting is false, unless the `WRANGLER_SEND_METRICS` environment variable is set, which wins over the file. I didn't check whether the Cloudflare build sets it.
  - Wrangler's error reports are a separate switch, `WRANGLER_SEND_ERROR_REPORTS`, which defaults to false (`cli.js:10336-10339`). The note claims only usage data, so it is correct as written.
- **Cloudflare settings:** `wrangler.jsonc` is not in the diff and has no `observability` or analytics setting. Dashboard settings can't be seen from the repo.
- **Docs:** no personal data in the changed docs.
