# Review: wrangler at an exact version (PR #66)

Branch `build/pin-wrangler` at 648a3fa against `main` at 418ddfd, reviewed on 2026-12-26.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | CONCERNS | 0        | 0    | 1      | 3   |
| Security     | PASS     | 0        | 0    | 0      | 4   |
| Performance  | PASS     | 0        | 0    | 0      | 2   |
| Test quality | CONCERNS | 0        | 0    | 2      | 3   |
| Privacy      | PASS     | 0        | 0    | 0      | 1   |

Skipped: `pen-tester`, by the user's choice.

Test data: CI run 51876109600 on the same commit. 1527 unit tests in 33 files pass with 100% coverage, 764
hook tests pass and 4 are skipped, the version check of the pen-test image passes, and all five
`e2e-shard` jobs passed: 251 journeys passed and 9 were skipped, with no retries.

The reports are unchanged, except that local paths are now paths in the repo and the headings are one
level lower.

Checked by the main session after the reports came in, on a clean copy on macOS with wrangler 4.177.0:

- Usage metrics are on by default (privacy #1, security #4). `"send_metrics": false` in `wrangler.jsonc`
  turns them off, and the dry run passes with it.
- With the `workerd` entry missing, `pnpm install --frozen-lockfile` stops on a clean checkout. It passes
  over an existing `node_modules`, also one made with `--ignore-scripts` (tests #1).
- `wrangler deploy --dry-run` fails for a wrong `assets.directory` and for a value of the wrong type. A
  misspelt setting gives only a warning and passes (tests #2).

## Code quality

### Verdict: CONCERNS

The pin, the lockfile, `allowBuilds` and `engines` are correct and agree with each other. Nothing blocks the merge. The findings are about documentation, and #1 affects the check after the merge.

### Findings

| #   | Severity | File:line                                            | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Suggested direction                                                                                                                                                                                                                                           |
| --- | -------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | docs/STATUS.md:32                                    | The user is asked to confirm that the Cloudflare build "succeeds with wrangler 4.177.0". The Open item this PR removes said the build log after #63 shows only the deploy command, "not the version or where it came from" (user, 2026-12-25). As written, a green build may not show that the pin was used. That log observation is now recorded nowhere else: `docs/reviews/2026-12-25-build-pnpm-upgrade-fixes.md:110-113` only asks the user to look, and the ADR amendment doesn't mention it. | Keep the observation in the ADR 0005 amendment, as part of the reason. Reword the STATUS check to something the user can see, for example that the build succeeds and the log shows no wrangler download, or say that the version can't be read from the log. |
| 2   | low      | docs/decisions/0005-pnpm-and-strict-tooling.md:59-60 | "No dependency needs approval today: an install without `--ignore-scripts` passes on a clean copy" is no longer true. `esbuild` and `workerd` now need a decision, and the install passes only because `allowBuilds` has one.                                                                                                                                                                                                                                                                       | Date the sentence ("needed approval on 2026-12-25") and point to the new amendment.                                                                                                                                                                           |
| 3   | low      | pnpm-workspace.yaml:13-14, and ADR 0005:82-83        | The comment says "The deploy works without them" as a fact, and the ADR says "Neither is needed". The evidence is one `--dry-run` on macOS, and ADR lines 86-87 say the first real deploy on Linux is still the test.                                                                                                                                                                                                                                                                               | Say what was tried: "A dry run of the deploy passed without them". Firm it up after the first real deploy if wanted.                                                                                                                                          |
| 4   | low      | docs/decisions/0005-pnpm-and-strict-tooling.md:84-85 | "`wrangler` is never part of the build" leaves out a side effect. The lockfile now resolves Vite with wrangler's `esbuild@0.28.2` as its optional peer (`pnpm-lock.yaml:47`, before: no esbuild). A later wrangler bump can therefore change what Vite resolves. The byte comparison covers today's versions only.                                                                                                                                                                                  | Add one sentence: Vite now sees esbuild as an optional peer, and the built files were still identical.                                                                                                                                                        |

### Notes for architect

Fix #1 before the merge, because the user acts on that line right after it. #2 to #4 are one-sentence edits that fit in the same commit.

**Checked and fine**

- Wrangler is exactly 4.177.0 in `package.json` and in both the lockfile's specifier and version.
- Its `engines` is `>=22.19.0`, which matches `package.json`, README and the ADR. `.nvmrc` is 22.
- I counted 94 added packages in the lockfile diff, as the ADR says.
- Both install scripts do what the comment says: they look for the platform package, download it if missing, then check its version. They also swap the JS launcher for the binary, which is only an optimisation.
- The Dependabot claims match `.github/dependabot.yml` (weekly, one dev group, one-day cooldown).
- The README and deployment spec agree with the change. I found no writing-style violations in the added text.

**Not checked**

- I have no shell, so I ran no install, build or dry run. I relied on the saved `dry-run.txt`, which doesn't show the platform or that the network was off.
- I didn't verify the 220 MB figure, the "four days old" claim, the byte comparison or the linked Cloudflare page.

**For other reviewers**

- Performance: the pen-test image and every CI install now include wrangler (`docker/pen-test/Dockerfile:23`).
- Security: the 94 new packages and the refused scripts.

## Security

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                             | Issue                                                                                                                                                                                                                                              | Why it matters                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | ----------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | .claude/settings.json:39 (exposed by package.json:40) | The `ask` list covers `npx *` and `pnpm dlx *`, but not `pnpm exec wrangler ...`, `pnpm wrangler ...` or `node_modules/.bin/wrangler ...`. The hook scripts have no rule for wrangler either. After this PR those forms work from a plain install. | They aren't on the `allow` list, so the default mode still prompts. In auto mode no `ask` rule catches them. On a machine with a Cloudflare login, `wrangler deploy` can replace the live site, and other subcommands can change the account. ADR 0004:28-29 intends that running npx needs a yes. Possible fix: ask for the `pnpm exec wrangler`, `pnpm wrangler` and direct binary forms. That is a settings change, so the user decides. |
| 2   | low                                 | docs/spec/deployment.md:13, README.md:125             | The deploy command stays `npx wrangler deploy`. npx downloads a package when it finds no local copy, so the pin fails open. `pnpm exec wrangler deploy` or `npx --no-install wrangler deploy` would fail instead.                                  | If the local package were ever missing, an unpinned release could deploy the live site, which is the risk this PR removes. It is unlikely today: `vite` and `typescript` are dev dependencies too, so the build would fail first. The fix is a dashboard change for the user, plus these two docs.                                                                                                                                          |
| 3   | low                                 | .github/dependabot.yml:8-10                           | wrangler falls into the `dev-tooling` group, so a new deploy tool arrives in the same weekly PR as lint and test updates. CI never runs wrangler, and it installs with `--ignore-scripts` (ci.yml:42).                                             | Green CI says nothing about the one package that runs with deploy credentials. A new install script would also first show up in the Cloudflare build. deployment.md:19-21 and ADR 0005 already say to check by hand. Leaving wrangler out of the group would make its updates visible.                                                                                                                                                      |
| 4   | low                                 | wrangler.jsonc:1-16                                   | `send_metrics` is not set. From general knowledge, wrangler sends usage data to Cloudflare by default. I could not confirm this for 4.177.0, because the package isn't in this checkout's `node_modules`.                                          | It affects only people or builds that run wrangler, never players. The Cloudflare build already ran wrangler before this PR. What is new is a local copy on developer machines. If confirmed in the package, `"send_metrics": false` turns it off.                                                                                                                                                                                          |

**Checked and fine**

- **Lockfile sources:** all 272 `resolution` entries hold only a full SHA-512 integrity value. There are no tarball URLs, git sources, overrides or patches. The added entries come to 94, as ADR 0005 says, and I saw no existing package change version in the diff.
- **Install scripts:** both copied scripts match the ADR's description. When the platform package is missing, they run `npm install` or download from registry.npmjs.org. The esbuild script checks a SHA-256 of the binary, but the workerd script has no hash check of its own. Refusing both at pnpm-workspace.yaml:16-18 is right. The entries go by name, so they also cover later versions.
- **Release age:** `minimumReleaseAge: 1440` is unchanged and still equals Dependabot's one-day cooldown.
- **Shipped game:** nothing in `src/` mentions wrangler, esbuild, workerd, miniflare or undici, and `vite.config.ts` imports only `vite`. The lockfile now gives Vite its optional `esbuild` peer. Your byte-for-byte comparison covers that for the macOS build.
- **CI:** no workflow file changes. No workflow calls wrangler or holds a Cloudflare token.
- **Pen-test image:** it installs with `--ignore-scripts` (docker/pen-test/Dockerfile:23) and builds without a network (line 29).
- **Local state:** `.wrangler/`, `.dev.vars*` and `.env*` are in `.gitignore`.
- **Public docs:** no account ID, token, email or local path in the diff. The Worker name, address and deploy command were already public.

**Not verified:** I read files only. I did not check package contents beyond the two scripts, publish dates, the Linux install, the Cloudflare docs claim in ADR 0005, or dashboard settings. `dry-run.txt` doesn't show the wrangler version or that the network was off, so those two claims rest on the author's run. The audit, licence and identical-build facts are yours, not repeated here.

### Notes for architect

Nothing blocks the merge. Prioritise #1 (user's yes needed for the settings change), then #2 as a small dashboard and docs change. After the merge, check that the Cloudflare build log shows wrangler 4.177.0.

## Performance

### Verdict: PASS

Nothing here affects the game at run time, the bundle or the CI limits. I read the diff, the lockfile diff, `ci.yml`, `dependabot.yml`, the Dockerfile and `tsconfig.json`. I ran nothing: the timings, sizes and byte comparison are the ones you gave me.

### Findings

| #   | Severity | File:line                                                                       | Issue                                                                                                                                                                                                                                                                                                                                          | Estimated impact                                                                                                                                                                                                                                                                             |
| --- | -------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `docker/pen-test/Dockerfile:22-23` and `.claude/rules/container-journeys.md:86` | The image installs all dev dependencies, so it now carries wrangler and workerd, which its build and journeys don't use. Each change to `package.json`, the lockfile or `pnpm-workspace.yaml` makes a new install layer, and the old one stays in the build cache. The rule tells agents to mention cache growth only after a Playwright bump. | Roughly 220 MB more per install layer, going by the macOS figure (Linux not measured). It adds up with each dependency update until the user clears the cache. Fix: say "after a dependency or Playwright bump" in the rule. Leaving wrangler out of the image isn't worth the extra set-up. |
| 2   | low      | `docs/decisions/0005-pnpm-and-strict-tooling.md:113`                            | The Cloudflare build time is not measured. The install step gets bigger, but `npx` no longer has to fetch wrangler at deploy if it did so before. The repo's notes say the build log didn't show where it came from.                                                                                                                           | Probably seconds either way, on one build per merge with previews off. That is no threat to 3,000 minutes a month. Fix: compare the build's duration with the one after #65 when doing the post-merge check already in `docs/STATUS.md`.                                                     |

Checked, no finding:

- **Bundle:** 475.60 of 519.00 kB, and 67.42 of 72.00 kB outside Phaser. `scripts/bundle-budget.json` is unchanged and the output is the same byte for byte. The lockfile now links `esbuild` to Vite as an optional peer. `vite.config.ts` doesn't mention esbuild, and the identical output shows no effect today.
- **CI install:** 3.5 to 5.8 s a job with the cache in use. The first run after a lockfile change can miss the exact cache key and download more. That case isn't measured, but the job limits (15 and 20 min) leave plenty of room.
- **`check`, 2m07s against 1m49s:** 18 s over one run each is too little to blame on this PR. The install is at most 5.8 s of the job, the dash check skips `node_modules`, and `tsconfig.json` lists its `types`, so the new `@types` packages aren't loaded. The job is far from its 15 minute limit and doesn't set the wall time.
- **Shards:** the slowest, 11m05s, is in line with #65 (11m10s and 11m23s). The spread comes from the tests and runners, not the install.
- **Dependabot:** wrangler joins the existing weekly `dev-tooling` group, so it adds no separate PR. In a week with no other update it would cause one extra full CI run.

### Notes for architect

Nothing blocks the merge. Finding 1 is a one-line wording change, and finding 2 is one number to note during the post-merge Cloudflare check.

## Test quality

### Verdict: CONCERNS

No game logic, scene, control or save changes, so no unit test or journey is missing. None of the FAIL conditions apply. The gap is that neither a missing `allowBuilds` entry nor a wrangler that can't read `wrangler.jsonc` would turn CI red. Both would first show in the Cloudflare build after the merge.

I read the files and ran nothing. The CI numbers are the ones you gave me.

### Findings

| #   | Severity | File:line                                                                      | Gap                                                                                                                                                                                                                                                                                                                                         | Test that should exist                                                                                                                                                                                                                                                                                             |
| --- | -------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium   | .github/workflows/ci.yml:42 (also 175, 221, and docker/pen-test/Dockerfile:23) | Every automated install uses `--ignore-scripts`, which skips the `allowBuilds` check. A Dependabot update that adds a package with an install script, or a deleted entry in `pnpm-workspace.yaml`, passes CI and can stop the Cloudflare build. The only guard is the manual step in ADR 0005, and nothing in CI shows whether it was done. | A small CI job with its own clean checkout that runs `pnpm install --frozen-lockfile` without the flag. Keep it separate, because an install over an existing `node_modules` may not repeat the check. Prove it once: remove the `workerd` entry, see the job go red, then restore it.                             |
| 2   | medium   | .github/workflows/ci.yml:48                                                    | CI never runs wrangler. The dry run was done by hand, once, on macOS. A later version that rejects `wrangler.jsonc`, needs a newer Node, or fails on Linux with the install scripts refused would pass CI.                                                                                                                                  | After `pnpm build`, run `pnpm exec wrangler deploy --dry-run` with no Cloudflare token. Prove it once with a broken `assets.directory`. It won't cover login, upload or the dashboard. An unknown setting may only give a warning, so check whether a misspelt `preview_urls` fails before relying on it for that. |
| 3   | low      | docs/STATUS.md, "Pin wrangler", last checkbox                                  | The step asks the user to confirm that the build succeeds "with wrangler 4.177.0". The open item this PR removes says the log after #63 showed only the command, not the version or its source. A green build could be ticked off without showing which version ran.                                                                        | Say what counts as proof, such as a version line in the build log. If the log shows none, record "build succeeded, version not shown".                                                                                                                                                                             |
| 4   | low      | package.json:40                                                                | Nothing checks that the version is exact. A change to `^4.177.0` passes CI. The effect is small, because the frozen lockfile still fixes the installed version until someone updates it.                                                                                                                                                    | A unit test or small script check that `devDependencies.wrangler` matches `^\d+\.\d+\.\d+$`. It must not name 4.177.0, or every Dependabot update would break it.                                                                                                                                                  |
| 5   | low      | package.json:43                                                                | `engines.node` is kept equal to wrangler's minimum (22.19) by hand. A later wrangler can raise its minimum and leave `engines` and the README out of date.                                                                                                                                                                                  | Finding 2 covers the Node version CI uses. For the stated minimum, a line in the ADR 0005 update step is enough.                                                                                                                                                                                                   |

**Numbers from CI run 51876109600 (648a3fa)**

- **Coverage:** 100% in all four columns. The PR doesn't touch `vitest.config.ts`, so `coverage.exclude` didn't grow and no threshold was lowered.
- **Unit tests:** 1527 pass in 33 files.
- **Hook tests:** 764 pass, 0 fail, 4 skipped. I wasn't given the reason for the 4 skips.
- **Journeys:** the passed counts add up to 251 (47 + 40 + 54 + 45 + 65), against 260 listed by `check:shards`. The missing 9 are 1 in shard 1 and 8 in shard 4, going by the weights `48:40:54:53:65`. They look like the known skips: touch journeys that run in landscape only, plus the frame-time journey. I inferred that from the `test.skip` calls and ADR 0011, not from the CI log. Quote it as 251 passed and 9 not run, not 260 passed.

### Notes for architect

Prioritise 1 and 2: two short CI steps that replace manual checks on every later Dependabot PR. They can go in this PR or a follow-up, because the current version was checked by hand for both. Fix the wording in 3 before the merge, since the user acts on it straight after.

## Privacy

### Verdict: PASS

The PR changes nothing the game collects, stores, logs or sends. The one finding is low, was possible before this PR, and concerns the deploy tool, not players.

### Findings

| #   | Severity | File:line                                           | Data involved                                                                   | Issue                                                                                                                                                                                                                                                                                                                                                         | Fix direction                                                                                                                                                                                  |
| --- | -------- | --------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | wrangler.jsonc:2 (not in the diff), package.json:40 | Wrangler usage metrics about the machine or build that runs it. No player data. | Neither `send_metrics` nor `WRANGLER_SEND_METRICS` is set anywhere in the repo, so wrangler's default applies. The unpinned `npx wrangler deploy` had the same exposure. The new part is that wrangler is now installed for every developer, so local runs are more likely. Installing it alone does not run it, and both listed install scripts are refused. | Optional: add `"send_metrics": false` to `wrangler.jsonc`, which covers local runs and the Cloudflare build. The file is permission-protected, so the user decides. It need not block this PR. |

### Notes for architect

- **Game:** the diff touches no file in `src/`, `public/`, `index.html`, `vite.config.ts` or `wrangler.jsonc`. A search of those game files found no reference to wrangler, miniflare or Cloudflare, and no external URL except a placeholder in `src/diag.test.ts`. `wrangler` is a dev dependency only.
- **Spec:** the storage inventory, Network and Hosting sections of docs/spec/privacy.md stay correct. No Cloudflare logging or analytics setting is added.
- **Docs and lockfile diff:** a pattern search of both diffs found no email addresses or local paths (`/Users/`, `/home/`, `/private/`). Reading the docs diff showed no personal data. The lockfile search found no added tarball or http URLs, and no package named for Sentry, telemetry or analytics.
- **Not checked:** I can only read files, so I did not rebuild to confirm the byte-for-byte claim. It fits the diff. Wrangler is not in the repo's `node_modules` or the scratchpad, so I did not confirm from the 4.177.0 source what its metrics contain, whether they are sent by default, or how it handles error reports. Finding 1 relies on your description and general knowledge of the tool.
