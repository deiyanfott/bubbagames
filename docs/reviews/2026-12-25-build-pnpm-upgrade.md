# Review: build/pnpm-upgrade (PR #63), 2026-12-25

Commit a62dd99 against `main` (5de0125). pnpm 10.28.0 to 11.29.1.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | PASS     | 0        | 0    | 0      | 5   |
| Security     | PASS     | 0        | 0    | 1      | 2   |
| Performance  | PASS     | 0        | 0    | 0      | 1   |
| Test quality | CONCERNS | 0        | 0    | 1      | 3   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |

Skipped: `pen-tester` (user's choice). Overall: CONCERNS.

## Test data

- Unit tests: 1527 of 1527 passed, coverage 100%. Every journey is in exactly one shard (260).
- Hook tests: 767 passed, 1 skipped, with pnpm 11.29.1 before the commit, on the same files.
- `pnpm check:docker`: from CI, run 51773645142, on this commit. The guard blocks it for agents.
- CI run 51773645142: green, with all four `e2e-shard` jobs.
- First full container run: 250 passed, 9 skipped, 1 failed (`tests/e2e/diag.spec.ts:150`). That test
  then passed 60 of 60 repeats.
- Second full container run: 251 passed, 9 skipped, 0 failed (halves of 130: 129 and 1, 122 and 8). Both halves exit 0.

After the test report, the recorded frames were checked again. They support its finding 1: the score
rose by 50 at each of the two blue pickups, no enemy was beaten, and the hero moved right past the lake
to the totem. What moved it is hidden behind the diagnostics panel.

The reports below are unchanged, except that paths are shortened and headings are one level lower.

## Code quality

### Verdict: PASS

No critical, high or medium findings. I read files only: I ran no pnpm commands, CI jobs or container builds. Where I cite pnpm 11.29.1 behaviour, I read it in the Corepack copy on this machine, `~/.cache/node/corepack/v1/pnpm/11.29.1/` ("the bundle" below).

### Findings

Paths are under ``.

| #   | Severity | File:line                                                                          | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Suggested direction                                                                                                                                              |
| --- | -------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `.github/workflows/ci.yml:42`, `docs/decisions/0005-pnpm-and-strict-tooling.md:48` | In pnpm 11 `strict-dep-builds` is on by default (bundle, `dist/pnpm.mjs:183973`), and an install with an unapproved dependency build script throws (`:260753`). The recorded-builds check is skipped with `--ignore-scripts` (`:264184`), which every CI install and the Dockerfile use. So a later dependency with a build script could pass CI and then fail on Cloudflare, if Cloudflare installs without that flag (unverified). It doesn't look like a problem today: `node_modules/.modules.yaml` was written by 11.29.1 and lists no ignored builds. That is a macOS install, and I don't know which flags it used. | Add a sentence to the ADR amendment: a dependency with a build script needs an `allowBuilds` entry in `pnpm-workspace.yaml`, and CI may not catch a missing one. |
| 2   | low      | `package.json:42`                                                                  | `engines.node` is `>=22`, but pnpm 11.29.1 requires `>=22.13` (its `package.json:64`). Someone on Node 22.0 to 22.12 meets the repo's stated requirement but not pnpm's. `.nvmrc` (`22`) normally resolves to a recent 22, so CI is unlikely to be affected.                                                                                                                                                                                                                                                                                                                                                               | Change it to `>=22.13`, and say 22.13 or later in `README.md:84`.                                                                                                |
| 3   | low      | `docs/decisions/0005-pnpm-and-strict-tooling.md:45`                                | The amendment covers Cloudflare and Corepack but not Dependabot, which also has to run with this pnpm version. The same ADR (lines 16 to 20) records an earlier Dependabot failure over pnpm settings. Dependabot's support for pnpm 11 is unverified.                                                                                                                                                                                                                                                                                                                                                                     | Check GitHub's docs and record the answer, or add a STATUS step to look at the first Dependabot run after the merge.                                             |
| 4   | low      | `docs/decisions/0005-pnpm-and-strict-tooling.md:37`, `:43`                         | "Which has security fixes" and "Corepack, which Cloudflare uses" have no source. Both help justify the choice, and I can't verify either in the repo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Link the release notes or advisory, and the Cloudflare page.                                                                                                     |
| 5   | low      | `docs/STATUS.md:86`                                                                | The condition for moving to 12 is only that Corepack or Cloudflare supports it. The ADR table (line 43) also lists a failed install in the agents' sandbox, which that support wouldn't necessarily fix.                                                                                                                                                                                                                                                                                                                                                                                                                   | Add "and the install works in the agents' sandbox".                                                                                                              |

Checked and fine:

- **Versions:** `package.json:44`, `docker/pen-test/Dockerfile:15`, `README.md:84` and ADR 0005 agree. By reading `scripts/docker-versions.mjs`, `pnpm check:docker` should pass. The `10.28.0` left in `scripts/*.test.mjs` is fixture data, and in `docs/reviews/` it is history.
- **`verifyDepsBeforeRun: false`:** the bundle defaults to `install` (`:183985`), and `false` does nothing before a script (`:341504`). The new comment in `pnpm-workspace.yaml` and the ADR describe this correctly. The Dockerfile copies `pnpm-workspace.yaml` before the install, and `.dockerignore` allows it, so the setting applies to the build step without a network.
- **`minimumReleaseAge: 1440`:** still a recognised setting, and it equals the 1-day cooldown in `.github/dependabot.yml`.
- **Workflows:** no workflow sets a pnpm version, so `pnpm/action-setup` should take it from `packageManager`. That v6.1.1 of the action works with pnpm 11 is unverified until CI is green.
- **Other docs:** `docs/spec/deployment.md:17`, ADR 0015, `CLAUDE.md` and `.claude/` name no pnpm version and need no change. ADR 0011:946 says a pnpm major changes the lockfile. This one didn't, but that line is a past plan.
- **Writing rules:** no dashes, semicolon-joined sentences or avoid-list words in the added text.

### Notes for architect

Nothing here blocks the merge, but `docs/STATUS.md:27` and `:29` (full journeys in the rebuilt container, green CI) are still open and are the real check on this upgrade. Do #1 and #2 first: both are one-line edits backed by pnpm's own code.

## Security

### Verdict: PASS

No critical or high findings. The PR keeps the existing supply chain controls, and pnpm 11 adds stricter defaults. #1 and #2 are not regressions from this PR.

### Findings

| #   | Severity (critical/high/medium/low)         | File:line                                      | Issue                                                                                                                   | Why it matters                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium (already on `main`, outside this PR) | docs/spec/deployment.md:13                     | The deploy command is `npx wrangler deploy`, and `wrangler` is not in `package.json`. No version is pinned in the repo. | If Cloudflare's build image doesn't supply wrangler, npx downloads the current release in the step that can deploy. That skips the lockfile and `minimumReleaseAge`. Which one happens on Cloudflare is unverified.                                                                                                                                                                                                     |
| 2   | low (accepted before)                       | package.json:44, docker/pen-test/Dockerfile:15 | pnpm is pinned to an exact version with no `+sha512` hash.                                                              | The repo has no fixed hash to compare the download with, so trust rests on the registry. The PR #33 review rejected this (docs/reviews/2026-12-20-build-pen-test-container-fixes.md:253), but its "local-only image" reason doesn't cover `packageManager`, which CI and Cloudflare also use. `check:docker` already accepts a hash in `package.json` (scripts/docker-versions.mjs:39), but not in the Dockerfile line. |
| 3   | low                                         | pnpm-workspace.yaml:6                          | `strictDepBuilds` and `blockExoticSubdeps` are left to pnpm's defaults, while `minimumReleaseAge` is written out.       | Both are on in 11.29.1, so nothing is exposed now. Cloudflare's install command isn't recorded in the deployment spec, so the repo doesn't show that it uses `--ignore-scripts` as CI does. Writing both settings down would keep them if a default changes.                                                                                                                                                            |

**Checked in the pnpm 11.29.1 source** (Corepack's copy on this machine)

- The four defaults you listed are correct (`dist/pnpm.mjs:183952` to `183985`).
- Because `minimumReleaseAge` is set explicitly, pnpm also turns on `minimumReleaseAgeStrict` (`dist/pnpm.mjs:185634`). The setting still does work even though it equals the default.
- `verifyDepsBeforeRun: false` skips the check and the automatic install before scripts (`dist/pnpm.mjs:341504`). This is not a weakening: it stops a script from starting a download. The cost is that a script can run against outdated `node_modules`. CI and the image both install with `--frozen-lockfile` first.
- An environment variable, `pnpm_config_verify_deps_before_run`, can override the setting (`dist/pnpm.mjs:187853`). My search of the workflows, `docker/` and `.claude/` for `npm_config` was cut short in its output, so I can't say for certain that nothing sets it. The Dockerfile and the three workflows I read don't.
- pnpm's own `package.json` showed no install script in my search, so I found nothing extra that runs as root at Dockerfile:15.

**CI:** the install steps in `ci.yml` and `slow-frames.yml` use `--frozen-lockfile --ignore-scripts`. Actions there are pinned to commit SHAs. The PR changes no workflow.

**Pen-test image isolation:** unchanged by the diff. It still switches to `pwuser` before the dependency install, installs with `--ignore-scripts`, and builds with `--network=none`. `.dockerignore` is still an allow list that includes `pnpm-workspace.yaml`, so the new setting reaches the image. The base image is pinned by tag, not digest, which is already open in docs/STATUS.md.

**Lockfile:** I found no git or tarball sources, and every inline `resolution` entry starts with `integrity`.

**Not verified:** I can't run commands, so I didn't build the image, run an install or repeat your audit. These are also unverified: that 11.29.1 has the security fixes ADR 0005 mentions, whether Corepack or `pnpm/action-setup` checks signatures on the pnpm download, and how Cloudflare picks and installs pnpm.

### Notes for architect

Nothing here needs to block the merge. Prioritise #1 in its own PR: find out where Cloudflare gets wrangler, then pin it. For #2, ask the user whether the earlier rejection still stands for `package.json`.

## Performance

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                   | Issue                                                                                                                                                                                                                                                                                                                                        | Estimated impact                                                                                                                                                                         |
| --- | ----------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | .github/workflows/ci.yml:41 | pnpm 11 uses a new store folder (`store/v11`, confirmed in the local `node_modules/.modules.yaml`). The pnpm 10 cache saved by `setup-node` should therefore miss, although the lockfile hash is the same, because the cache lookup also depends on the path. I inferred this from how the cache action works and did not check the CI logs. | One uncached install in the first run on the PR and again in the first run on `main`, then normal caching. Seconds per job (5.4 s for the whole install in the image). No change needed. |

No other performance or cost findings:

- **Bundle:** `src/`, the dependencies, the lockfile and `scripts/bundle-budget.json` are unchanged, so the PR should add no game code. The measured 473.58 kB and 67.11 kB leave 45.42 kB and 4.89 kB of headroom. I had no measurement from `main` to compare with.
- **CI time:** `check` at 1m25s is far below its 15 minute limit. I had no pnpm 10 time, so I can't say whether it got faster or slower. The shard count and weights are unchanged.
- **Script overhead:** `verifyDepsBeforeRun: false` (`pnpm-workspace.yaml:10`) also avoids a dependency check, and a possible install, before each `pnpm` script.
- **Docker layers:** the new pnpm line causes one full rebuild of the pen-test image. The order is still install first, then source, so later source changes reuse the install layer.
- **Cloudflare build minutes:** still one build per merge, with preview builds off. The 5.4 s install and 2.6 s build, measured in the image and not on Cloudflare, give no sign of pressure on the 3,000 minutes a month.

### Notes for architect

Nothing to fix for performance. After the merge, compare the Cloudflare build's duration with the previous one when the user does the dashboard check already listed in `docs/STATUS.md`. That build is the only part not measured here.

## Test quality

### Verdict: CONCERNS

Nothing here blocks the pnpm change itself. The main problem is the explanation of the failed journey: it doesn't fit the code or the failure snapshot, so the approved fix may not stop the failure.

I read files only and ran nothing. I couldn't open `trace.zip`.

Coverage is 100% by your numbers: statements 1377/1377, branches 798/798, functions 347/347, lines 1197/1197. `vitest.config.ts` is not in the diff, so `coverage.exclude` didn't grow and no threshold was lowered. No saves, key bindings, level generation or puzzles changed.

### Findings

| #   | Severity | File:line                      | Gap                                                                                                                                                                                                                                                                                                               | Test that should exist                                                                                                                                                                                                                                                                                                                                                    |
| --- | -------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | tests/e2e/diag.spec.ts:64      | The explanation of the failure is incomplete, and partly contradicted (details below). The run ended with the Puzzle scene open and Game paused, not with the hero standing on lava. `dropOverPit` never notices this, so it polls a paused game until the 30 s timeout. The power-up fix alone doesn't cover it. | In the separate PR, keep the hero from leaving the pit area: no spawned enemies (whirlwinds above all), and no active or placed blue power-up. Make `dropOverPit` throw a clear error if Game is paused or Puzzle is open. Prove it with a run that forces a whirlwind and one that forces blue. Repeats alone are weak proof, because the old code also passed 60 of 60. |
| 2   | low      | pnpm-workspace.yaml:10         | No check reads `verifyDepsBeforeRun`. If the line is lost or misspelt, `check:docker` still passes. CI and the Dockerfile both install just before they run scripts, so they would probably stay green too (inferred, not run).                                                                                   | A small check that the setting is `false`, for example in `scripts/docker-versions.mjs` with unit tests for missing, `true` and correct. Or accept the gap and say so in ADR 0005.                                                                                                                                                                                        |
| 3   | low      | scripts/docker-versions.mjs:48 | `check:docker` fails when the Dockerfile and `packageManager` differ, and a unit test covers that (`docker-versions.test.mjs:28`). It can't notice the same wrong version in both files, or an old version in the README.                                                                                         | None needed for this PR. The diff has 11.29.1 in both files, and CI installs with it.                                                                                                                                                                                                                                                                                     |
| 4   | low      | docs/STATUS.md:73              | The only complete full container run has 1 failure, so it is not a pass under `container-journeys.md`. The box is correctly still unticked. When I looked, both `rev63-s1` and `rev63-s2` logs had no totals yet.                                                                                                 | Tick it only when both halves exit 0 with passed plus skipped equal to 130 each. Otherwise record the known failure beside it.                                                                                                                                                                                                                                            |

### Finding 1: what the evidence shows

Source: `<scratchpad>/pnpm11-s2/pt/results/diag-a-pit-death-with-the--b035e-e-controls-still-hear-a-tap-phone-portrait/error-context.md`

- **End state:** `scenes Game:paused Puzzle:running`, `lives 3 hp 5/14`. `puzzle opened` was logged at 22.9 s, after several `swim enter` and `swim leave` entries.
- **The pit did hurt the hero.** 14 to 5 hp is exactly three pit hits for the Ant (3 each). Enemy hits are ruled out by `invulnUntil`, which the test keeps renewing. Two more pit hits would have cost the life.
- **Blue does make the hero immune.** `hazardHit` returns early on the desert with blue (`GameScene.ts:1770`), and lava becomes solid (line 781). But blue lasts 10 s (`constants.ts:247`), so one pickup can delay the death and can't fill the 30 s alone.
- **A beaten enemy is very unlikely as the source.** The test never attacks before the failure, and the Ant's special only burrows. Contact damages enemies only with rainbow, a slide or a dash, and desert level 1 places no rainbow. It does place two blue power-ups, at tile 7 and two tiles past the checkpoint (`level.ts:501` and `505`).
- **Likely cause, not proven:** a whirlwind carried the hero. It throws the hero at 520 px/s even while invulnerable (`GameScene.ts:1803`), and it spawns on desert level 1. The joystick is held at its exact centre, so it shouldn't move the hero. `dropOverPit` only puts the hero back when a poll finds `blocked.down`, so a hero kept in the air can drift past the lake and the checkpoint's blue power-up to the totem.

To settle it, look in the trace for a whirlwind beside the hero, and for the hero's position when the `power-up` entry with `kind: blue` is logged.

None of this points to pnpm: `src/`, the tests and the lockfile are unchanged, and the cause is random spawns.

### Notes for architect

Correct the failure's explanation before the separate PR starts, and widen that fix to cover whirlwinds and the open puzzle. The user approved it on the power-up explanation, so tell them the scope changed.
For this PR, wait for the second container run. Findings 2 and 3 are optional.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity | File:line | Data involved | Issue       | Fix direction |
| --- | -------- | --------- | ------------- | ----------- | ------------- |
| -   | -        | -         | -             | No findings | -             |

### Notes for architect

- **Game data:** the diff touches no file in `src/`, `public/_headers` or `wrangler.jsonc`. What the game stores, logs and sends stays as listed in docs/spec/privacy.md, which needs no update.
- **Packages:** in `package.json` only `packageManager` changes. No dependency, SDK or script is added.
- **Install settings:** `verifyDepsBeforeRun: false` in `pnpm-workspace.yaml` affects developer and CI tooling only. It stops pnpm 11 from running an install (and so using the network) before a script. `minimumReleaseAge: 1440` is still there.
- **Public repo:** the added lines hold no personal name, email, account id, credential or local path. They say "the user" only.
- **Not checked:** I read the supplied diff, not the git history, so commit messages, author details and the PR description are not covered. I didn't build the game or compare the built output under the two pnpm versions, and didn't look into pnpm 11's own network behaviour during install.
