# Review of PR #84, `feat/silver-orb`

Reviewed on 2026-12-28 at 4879670, against `main` at 1a49ac2. Overall verdict: **CONCERNS**.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code         | PASS     | 0        | 0    | 0      | 5   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 2   |
| Test quality | CONCERNS | 0        | 0    | 2      | 4   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |

Skipped: `pen-tester` (the user said so).

Test data: 1597 unit tests passed with 100% coverage. Hook tests: 768 passed, 1 skipped. CI run 52213557985: 297
journeys, 283 passed, 14 skipped. Shard jobs 8:08, 8:33, 8:19, 7:14 and 7:34.

The reports are unchanged apart from paths, which are relative to the repo here, and heading levels.

## Code

### Verdict: PASS

No crash, softlock, lost save or unfinishable level found. I read the code, docs and tests but ran nothing (no typecheck, lint, unit tests or journeys).

### Findings

| #   | Severity | File:line                                                      | Issue                                                                                                                                                                                                                                                                                                                                   | Suggested direction                                                                      |
| --- | -------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1   | low      | docs/decisions/0014-map-select-and-king-karrot.md:242          | Amendment 13's cost line says the orb can replace "a small heal that nobody has picked up". It can also wipe out a waiting timed rainbow, because `isKept` (`src/game/king.ts:179`) protects only full heals and event items. The spec (game-design.md:1125) is right. The user is judging the balance, so the cost should be complete. | Say it can replace a waiting starting heal, timed small heal or timed rainbow.           |
| 2   | low      | docs/spec/game-design.md:1131                                  | "At most 10 s later" holds only when the orb already has the slot. If a timed full heal is waiting when the phase starts, the orb queues behind it. A mini boss beaten then has its heal third in line, up to about 20 s away. The queue rule existed before, but silver now makes it possible in phases 1, 3 and 5 too.                | Add the case in one sentence, or limit the claim to an orb that is already in the arena. |
| 3   | low      | docs/decisions/0014-map-select-and-king-karrot.md:152 and :503 | These lines still say only the two heals and rainbow appear, and "Heals and the rainbow are picked up by walking". The header says amendments win, so this isn't a contradiction. Line 153 already points to amendment 5 for the rainbow length, but nothing points to 13.                                                              | Add "(and a silver orb since amendment 13)" at line 152, and the orb at line 503.        |
| 4   | low      | .claude/skills/game-rules/SKILL.md:42                          | The new sentence was put in without rewrapping. The line is about 170 characters in a file wrapped at about 100.                                                                                                                                                                                                                        | Rewrap rule 10.                                                                          |
| 5   | low      | tests/e2e/king.spec.ts:1018                                    | The comment "Set-up shortcut: a hurt mini boss, a waiting full heal..." now sits above the new `silverUntil` read. It describes the `before` block below that.                                                                                                                                                                          | Move the two `silverUntil` lines above the comment.                                      |

### Checked, no problem found

- **Damage:** all six heroes' attacks go through `attackShot`. The tidal wave still uses `playerShot`, and the hip shake and contact damage call `takeDamage` directly, so none of them double.
- **Santa's gift:** `explode` reads `s.dmg`, so the blast does double damage once per foe, including when the gift lands or expires.
- **Ant's bite and piercing shots:** damage is fixed at the throw, and `hitSet` still limits each shot to one hit per foe.
- **King Karrot:** the 75% share and the phase clamp still apply to doubled hits.
- **Tint:** `setTint().setTintMode(FILL)` is the Phaser 4 form and matches bosses.ts. Each shot is a new sprite, so the tint can't leak to other shots.
- **Timers and state:** `init` resets `powers` and `silverWasOn`. `respawn` leaves `powers` alone, so the orb survives a lost life and TRY AGAIN clears it. A second orb sets the end time again and doesn't add up.
- **Item queue:** silver uses the `phase` source, so it queues and replaces like the phase rainbow. The `TimedItem` type keeps it out of the timer.
- **Other maps and gold:** no world level, drop table or puzzle reward can give silver, and the arena has no gold.
- **Both input modes:** the attack code is shared. There is a touch journey for the attack pad.
- **Docs:** the spec tables, log points, privacy.md and code comments match the code. ADR 0014's Fairy figures (26, 18 and 13 hits) are correct. README doesn't mention the arena, which fits the secret.
- **Phaser rules:** no breaches in the changed code.

### Notes for architect

Nothing blocks the merge. Fix 1 and 2 first, because they describe trade-offs the user will weigh when playing the fight. 3 to 5 are tidy-ups.

## Security

### Verdict: PASS

### Findings

| #    | Severity (critical/high/medium/low) | File:line | Issue                | Why it matters |
| ---- | ----------------------------------- | --------- | -------------------- | -------------- |
| none |                                     |           | No security findings |                |

What I checked, by reading the full diff and searching `src`. I ran no build or tests and did not inspect a production bundle.

- **Storage, URL, network, DOM, dynamic code:** the diff adds no use of any of them. `silver` lives only in `GameScene.powers` (`src/scenes/GameScene.ts:323`, reset at 432) and `src/save.ts` is unchanged. HUD and banner text comes from fixed `POWERS` labels (`src/constants.ts:255`) through Phaser text.
- **Untrusted input:** the pickup kind is a fixed literal from `placeSilver()` (`src/scenes/GameScene.ts:1571`), so no stored or URL value reaches the `POWERS` lookup.
- **Dev-only code:** the diff adds no production globals or shortcuts. `window.__game` and `window.__log` stay behind `import.meta.env.DEV` (`src/main.ts:62`). The new `window.__hits` and `window.__orbs` exist only in `tests/e2e`.
- **Log entry:** `silver ended` holds two numbers, `phase` and `ms` (`src/game/king.ts:397`, called at `src/scenes/GameScene.ts:1071`). `docs/spec/privacy.md` covers it. Production records it only after `?diag=1` (`src/log.ts:117`).
- **Skill:** `.claude/skills/game-rules/SKILL.md` changes only game facts (lines 24 to 25 and 40 to 42). Its frontmatter is unchanged, and it still says tuning needs the user's yes.
- **Not in the diff:** `public/_headers`, `wrangler.jsonc`, dependencies, workflows, hooks and permissions.

### Notes for architect

Nothing to fix for security.

## Performance

### Verdict: PASS

Reviewed by reading the diff, `GameScene.ts`, `art.ts`, `ci.yml`, ADR 0011 and Phaser's batch code. I ran nothing and profiled nothing. I could not read the shard times of run 52213557985, so CI time is judged from the test counts and ADR 0011.

### Findings

| #   | Severity | File:line                             | Issue                                                                                                                                                                                                                                                                                                 | Estimated impact                                                                                                                                                                                                                                               |
| --- | -------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | src/scenes/GameScene.ts:957 and :2556 | The HUD and aura loops build an array literal and a closure every frame. The pattern was there before. This PR adds one element to each array. `.claude/rules/phaser.md` says to build such lists once.                                                                                               | One extra element per array per frame, on every map. Not noticeable. Two module-level `readonly TimedPower[]` constants would remove both arrays. Optional.                                                                                                    |
| 2   | low      | .github/workflows/ci.yml:189          | The weights are still `52:48:62:65:53` (280 tests) for a suite of 297. Playwright scales them, giving 56, 51, 66, 68 and 56. All tests are covered, but the balance dates from 2026-12-26. ADR 0011 then had room for about 2.5 minutes of new tests, and I did not work out how much later PRs used. | This PR adds two journeys that run and one portrait entry that is always skipped, and it lengthens three others. My guess is well under a minute in total. No new weights are needed unless the same shard's whole job passes 12 minutes on two runs in a row. |

Checked, no finding:

- **Frame cost:** `checkOrbEnds` returns early outside the arena. Inside it, it does two number comparisons and allocates nothing until an orb ends. The aura adds one `strokeCircle` for up to 10 s a pickup.
- **HUD text:** the powers string changes about once a second per timer, so two orbs give about two text redraws a second.
- **Garbage per attack:** `attackShot` adds one small rest array per throw, at most about 5 a second. Shots expire and are destroyed as before. The PR adds no tweens, listeners or groups to the game.
- **Batching:** Phaser packs the tint mode into each quad's vertex data (`BatchHandlerQuad.js:839`). From that code, a FILL shot should not break the batch. Boss and enemy hit flashes already use the same mode.
- **Texture memory (ADR 0013):** `pw_silver` is 36 by 36 px, about 5 kB on the GPU plus 5 kB of canvas. It is drawn in `kingSpriteArt`, so it is freed with his world and adds nothing at boot.
- **Bundle:** 67.49 of 72 kB game code and 473.84 of 519 kB in all. The budget file and dependencies are unchanged. About 4.5 kB of game code headroom is left. I was not given the size on `main`, so I can't state this PR's own increase.
- **Nightly slow-frame run:** the King Karrot job picks up the new journeys. It last took 7.4 minutes of tests, or about 10.7 on the slowest runner seen, against a 22 minute limit, so there is room.
- **Cloudflare builds:** no change to the build or its frequency beyond the normal PR.

### Notes for architect

Nothing here needs fixing before the merge. Compare the five shard job times of run 52213557985 with the 12 minute rule, and take finding 1 only if those lines are edited anyway.

## Test quality

### Verdict: CONCERNS

The core rule is well tested on keyboard, on touch and at 100 ms a frame. The main gaps are the attacks of four heroes and the silver visuals. No FAIL condition applies.

Coverage is 100% by your figures (1597 passed). I have no way to run tests, so I didn't rerun it. `vitest.config.ts` is not in the diff, so `coverage.exclude` didn't grow and no threshold dropped. `GameScene.ts`, `bosses.ts` and `art.ts` are excluded from coverage, so that 100% says nothing about the wiring in rows 1 to 5.

### Findings

| #   | Severity | File:line                                      | Gap                                                                                                                                                                                                                                                                                                                                                  | Test that should exist                                                                                                                                                                                                                                                           |
| --- | -------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | src/scenes/GameScene.ts:2061, 2074, 2080, 2085 | Each hero calls `attackShot` separately, but only the Mermaid (tests/e2e/king.spec.ts:641) and the Penguin (tests/e2e/touch-king.spec.ts:196) have a damage check with silver running. If the Ant, Fairy, Elfvis or Santa went back to `playerShot`, every test would still pass. Santa also deals damage by a separate path, `explode` (line 2194). | A check for all six heroes that the first normal hit on a mini boss is double with silver running. For Santa, assert health lost to one gift (9.6, not 4.8), using `openGiftRange`. The other heroes can use `standMiniInRange` at a range that suits each attack.               |
| 2   | medium   | src/scenes/GameScene.ts:2048, 2556             | Nothing checks the silver shot tint, the hero's ring or its blink in the last 2 s. Removing either line passes every test. The STATUS item is a manual look at how easy they are to see, not a regression check. The HUD text is covered (king.spec.ts:456).                                                                                         | In the Mermaid journey, record `tintTopLeft` and `tintMode` as shots appear: silver and FILL for a boosted bubble, untinted for the tidal wave and for a bubble after the orb ends. For the ring, record the `lineStyle` colours drawn with silver on, in its last 2 s, and off. |
| 3   | low      | tests/e2e/king-helpers.ts:301                  | `takeItem` sets the hero to 1 hp before every pickup, so all silver pickups happen with a nearly empty bar. If silver were refused at a full bar, as heals are, no journey would notice. The code is correct today (GameScene.ts:1651).                                                                                                              | Take one silver orb with `takeItem(page, 14)` and check that it runs. This only needs the argument in an existing journey.                                                                                                                                                       |
| 4   | low      | src/scenes/GameScene.ts:2111, 2117, 2121       | The spec says the hip shake, slide and dash don't change. Only the tidal wave is checked. These don't use `attackShot`, so a break needs a deliberate edit.                                                                                                                                                                                          | With silver running, Elfvis's hip shake takes exactly 1 hp off a mini boss. It is the cheapest of the three and pairs with his attack in row 1.                                                                                                                                  |
| 5   | low      | docs/spec/game-design.md:178 to 184            | Three written rules have no silver check: a second orb restarts the 10 s and never adds up, a shot thrown before the pickup stays normal, and King Karrot still takes 75% of a doubled hit.                                                                                                                                                          | A second pickup sets `powers.silver` to now plus 10 s. A shot thrown before the pickup deals 1.8. A doubled bubble takes 2.7 off an unshielded King Karrot.                                                                                                                      |
| 6   | low      | tests/e2e/king.spec.ts:652                     | The five broken versions ran before the 200 hp set-up fix, and the full king files were not rerun at 100 ms after it. From reading, the damage assertions should still catch the breaks, because they read each hit and not the health left.                                                                                                         | Not a new test. Rerun the "no boost", "tidal wave boosted" and "settled on landing" versions on the final journey. The nightly job covers the full files at 100 ms after merge. Its `king.spec.ts` filter also matches `touch-king.spec.ts`.                                     |

Checked, with no gap found:

- **Phase order:** bosses.test.ts:359 runs the real `Boss` through all six phases. Journeys confirm silver in phase 1 and rainbow in phase 2 in the real scene.
- **Queue and timer:** unit tests cover silver replacing a timed heal, a heal queued behind silver, silver queued behind a full heal, and the timer never picking silver. The item order journey covers the first two in the game.
- **Duration:** the 10 s journey uses the real pickup and expiry, includes a pause, and would catch 30 s. The Mermaid journey's 999,999 ms shortcut therefore hides nothing.
- **Lost life and TRY AGAIN:** both are asserted in the Game Over journey.
- **Slow frames:** waits are on game state or logs. The Mermaid journey reads the first hit of each press, so extra bubbles don't affect it.
- **Touch:** the attack goes through the real pad. Landscape only is reasonable, because the damage code is shared.

### Notes for architect

Do row 1 first, then row 2, which can mostly extend the Mermaid journey. Row 3 is a one-argument change. Rows 4 to 6 are optional.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity | File:line | Data involved | Issue       | Fix direction |
| --- | -------- | --------- | ------------- | ----------- | ------------- |
| -   | -        | -         | -             | No findings | -             |

### Notes for architect

Read from the diff and source only. I ran no tests or build.

- **New log entry:** `silver ended` (`src/game/king.ts:397`) holds only `phase` and the fixed length from `powerMs`. The changed privacy.md line (Diagnostics, King Karrot state) covers it. It is logged once, on the frame the orb stops running, not every frame.
- **Existing entries with the kind `silver`:** `item placed`, `item queued`, `item gone` and `power-up` keep the same fields. The kind is a constant from code. Positions are the item's game coordinates (`GameScene.ts:1592` to `1600`), which privacy.md allows for placed items. No finger position, stored text or key code is logged.
- **Saves:** the diff doesn't touch `src/save.ts` or `src/controls.ts`. `toStored` writes only version, hero, difficulty, cleared list, map and level, so the orb's timer stays in memory. The storage inventory needs no change.
- **Network, SDKs, device data, URL, hosting:** the diff adds none, and changes no dependency, `public/_headers` or `wrangler.jsonc`. The hit recorder on `window.__hits` is only in the e2e helpers.
- **privacy-rules skill:** no change needed. It covers storage, network and what is never allowed, not single log values.
- **Log points table in game-design.md:** no further change needed. The PR already adds the `silver ended` row, and it matches the code. The item rows describe `kind` without listing its values. There is no `silver placed` entry in the code and the table doesn't claim one.
