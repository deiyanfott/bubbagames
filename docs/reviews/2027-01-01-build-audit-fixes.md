# Review of PR #93, `build/audit-fixes`

Reviewed on 2027-01-01 at d860110, against `main` at c5679a8. Overall verdict: **PASS**.

| Lens         | Verdict | Critical | High | Medium | Low |
| ------------ | ------- | -------- | ---- | ------ | --- |
| Code         | PASS    | 0        | 0    | 0      | 2   |
| Security     | PASS    | 0        | 0    | 0      | 1   |
| Performance  | PASS    | 0        | 0    | 0      | 0   |
| Test quality | PASS    | 0        | 0    | 0      | 2   |
| Privacy      | PASS    | 0        | 0    | 0      | 0   |

Skipped: `pen-tester` (the user said so).

Test data: 1615 unit tests passed with 100% coverage. `pnpm audit`: no known vulnerabilities. Journeys: CI run 53082160655 on d860110, all five
shards green: 292 passed, 14 skipped.

The reports are unchanged apart from paths, which are relative to the repo here, and heading levels.

## Code

### Verdict: PASS

The override is correct and narrow, and the lockfile agrees with it. I found two low wording issues in the docs.

### Findings

| #   | Severity | File:line                                         | Issue                                                                                                                                                                                                                                      | Suggested direction                                                                                     |
| --- | -------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/decisions/0005-pnpm-and-strict-tooling.md:10 | "is 12.31.0 since the last amendment below" is now wrong. This PR adds a later amendment (line 135), so "the last amendment" points at the `ws` override and not at pnpm 12.                                                               | Name it: "since the amendment on pnpm 12 below".                                                        |
| 2   | low      | docs/STATUS.md:156                                | "`ws` and `minimatch` had known faults, and the audit blocked every PR" reads as if both blocked. ADR 0005:139-140 says only the high faults in `ws` did. The `minimatch` ones are moderate, and CI runs `--audit-level=high` (ci.yml:59). | Say that the four high faults in `ws` blocked every PR, and that `minimatch` was updated along with it. |

### What I checked

- **Override:** the installed miniflare 5.20261217.1 declares `"ws": "8.23.1"` exactly, and its linked `ws` is 8.23.4. In the lockfile, miniflare is the only package that depends on `ws`, so the scoped rule covers every use.
- **Lockfile:**
  - The `overrides` block matches `pnpm-workspace.yaml`, and no entry for `ws` 8.23.1 or the old `minimatch` versions is left.
  - The other changes all follow from `minimatch` 11.0.31: one `@isaacs/nonrecursive-glob-match` (1.1.14), and the old `brace-expansion` 5.1.4 is gone. Nothing unrelated changed.
- **`minimatch` ranges:** `eslint` and `@eslint/config-array` ask for `^11.0.5`, and `typescript-estree` asks for `^11.0.1`. 11.0.31 fits all three.
- **Other files:** the comment, the ADR amendment and the STATUS open item agree on versions, reason and when to remove the override. They also agree with `package.json` (wrangler 4.177.0). `.github/dependabot.yml`, `docs/spec/deployment.md` and the README need no change.
- **Rules:** I found no breaches of the writing-style or comment rules in the added text.

### Not verified (no shell or network here)

- The advisories: their number and severity, that 8.23.4 and 11.0.31 fix them, and that `pnpm audit` now passes.
- That wrangler 4.177.0 is still the newest release, and that the new versions are more than a day old.
- The lockfile integrity hashes against the registry.
- The claim that the build is the same, byte for byte.
- That `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check` and the wrangler dry run pass. A green `check` job covers these and the audit.
- The full commit message and the PR text. I saw only the subject line, which fits the convention.

### Notes for architect

Nothing blocks the merge if `check` is green. Fix #1 first, because this PR made that line wrong. Both fixes are one-line doc edits.

## Security

### Verdict: PASS

One low finding. It doesn't need to block the merge.

### Findings

| #   | Severity | File:line                | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                | Suggested fix                                                                                                                                                                                                                                                                                                                                      |
| --- | -------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `pnpm-workspace.yaml:28` | `miniflare>ws` has no `miniflare` version limit. After a `wrangler` update it would still force `ws` 8.23.4, even if the new `miniflare` asks for a later, fixed version. The safeguards are a manual STATUS item and the CI audit, which fails only at high (`.github/workflows/ci.yml:59`). A moderate `ws` fault would not fail CI, so "the audit would show that" in ADR 0005 holds as a gate only for high and critical faults. | Optional: limit the rule to the current version, `'miniflare@5.20261217.1>ws': 8.23.4`, and regenerate the lockfile. It then stops applying when `miniflare` changes, and if the old `ws` returns, the audit fails on its high faults. I have not tested this selector on pnpm 12. Or keep the rule and say in the ADR that CI fails only at high. |

### Checked, no problem found

- **Install scripts:** none of the three new versions has `preinstall`, `install` or `postinstall`, and `ws` has no `binding.gyp`. `minimatch` and its helper have `prepare`, which doesn't run for registry packages.
- **Package code:** a pattern search of `ws` and of the minified entry files of the other two found no `child_process`, `eval` or `new Function`. The only network calls are the WebSocket client's own in `ws`. This was not a full code review or a diff against the old versions.
- **Lockfile:** no new package names. All 286 `resolution` entries hold only a sha512 hash, with no tarball URL, git source or other registry. I did not compare the hashes with npm.
- **Override scope:** `miniflare` is the only package in the lockfile that depends on `ws`. It asks for exactly 8.23.1, as the ADR says. The override does not hide faults in the installed 8.23.4 from the audit.
- **Minimum age:** still 1440 minutes, with no exclusions. By the release times you gave, the newest version was about 58 hours old at install. The install state records the rule as active and strict.
- **Other settings:** `allowBuilds` is still false for `esbuild` and `workerd`, and `skills.dirs` is still empty. The install state matches both.
- **Audit gate:** the workflow is not in the diff, and the gate is still `pnpm audit --audit-level=high`. I did not run the audit.
- **Game build:** `phaser` is the only runtime dependency, and its only dependency is `eventemitter3`. Neither changed, and `src/` doesn't import the changed packages. I did not check the "byte for byte" claim.
- **Deploy:** `wrangler.jsonc` is unchanged. The new `ws` is in the dependency tree of `wrangler`, the deploy tool, but is not part of the uploaded `dist`. I did not run the deploy dry run.

### Notes for architect

Nothing must be fixed before merging. Finding 1 is a choice between a version-limited override and one clearer sentence in the ADR.

## Performance

### Verdict: PASS

### Findings

None.

| #   | Severity | File:line | Issue | Suggested fix |
| --- | -------- | --------- | ----- | ------------- |

### Checked in the files

- **Game bundle:** `ws` and `minimatch` can't reach it. `phaser` is the only entry in `dependencies`, and its only dependency is `eventemitter3`. The only package `src/` imports is `phaser`. In the lockfile, `ws` is used only by `miniflare`, and `minimatch` only by ESLint and typescript-eslint packages. `package.json`, `src/`, `vite.config.ts` and `scripts/bundle-budget.json` are not in the diff.
- **Install and CI cost:** slightly lower, if it changes at all. The lockfile loses three package versions (duplicates of `minimatch`, `brace-expansion` and `@isaacs/nonrecursive-glob-match`) and gains none beyond the replacements. No workflow file changes, so the CI steps are the same. The pnpm cache will probably miss once because the lockfile changed.
- **Cloudflare build minutes:** nothing in the diff adds a build step or an install script.

Not run by me: the build comparison, `pnpm check:bundle`, `pnpm audit` and any install timing. I had read-only tools, so the "same build" result is the author's. The dependency graph agrees with it.

### Notes for architect

Nothing to fix for performance or cost. The STATUS.md TODO already covers removing the `ws` override later.

## Test quality

### Verdict: PASS

No test is missing for game behaviour. Nothing under `src/`, `tests/` or `vitest.config.ts` changed, so `coverage.exclude` didn't grow and no threshold moved. The local coverage report (`coverage/clover.xml`, 2027-01-01 03:29 UTC) shows 100%: statements 1409/1409, branches 818/818, functions 360/360, lines 1224/1224. I can't tie that report to commit d860110.

### Findings

| #   | Severity | File:line                                                | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Suggested fix                                                                                                                                                                                                                                                                                                        |
| --- | -------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `pnpm-workspace.yaml:28`                                 | `'miniflare>ws'` has no version range, so it applies to whatever `miniflare` asks for. If a later `wrangler` asks for a newer `ws`, the override forces it back to 8.23.4. I found no check for that: the audit passes while 8.23.4 has no high fault, and the dry run doesn't exercise `ws`. The only guard is the manual item at `docs/STATUS.md:136`, while `wrangler` updates can arrive in the grouped weekly Dependabot PR (`.github/dependabot.yml:8-10`). | Limit the rule to the faulty version: `'miniflare>ws@8.23.1': 8.23.4`. It should then stop applying once `miniflare` asks for something else, with no new test. The lockfile's `overrides` must be regenerated to match. I haven't run this syntax with pnpm 12, so confirm that the lockfile still resolves 8.23.4. |
| 2   | low      | `docs/decisions/0005-pnpm-and-strict-tooling.md:148-149` | "the audit would show that" is too broad. CI runs `pnpm audit --audit-level=high` (`.github/workflows/ci.yml:59`), so a new moderate or low fault in the held-back `ws` wouldn't fail CI.                                                                                                                                                                                                                                                                         | Write "and CI fails only if that fault is high or critical".                                                                                                                                                                                                                                                         |

### Would the checks catch a break?

- **Override removed or not applied:** yes, if `ws` 8.23.1 comes back, because its high faults fail the audit step. `--frozen-lockfile` should also reject an override that differs from the lockfile (from my knowledge of pnpm, not run).
- **Override applied now:** confirmed in the files. `miniflare`'s manifest asks for exactly 8.23.1. The `ws` installed beside it is 8.23.4, and the lockfile has no other `ws`.
- **`ws` loads but misbehaves:** no check covers this. `miniflare` uses `ws` for its local WebSocket servers. I found no script, test or workflow here that starts `wrangler dev` or `miniflare`, so I don't recommend a test. The journeys and the unit tests say nothing about `ws`.
- **`minimatch` breaks:** `pnpm lint` uses it with the real config. The installed ESLint, config-array and typescript-estree manifests ask for `^11.0.5`, `^11.0.5` and `^11.0.1`, so 11.0.31 is in range. A lint pass is reasonable evidence, but doesn't prove that every `files` pattern still matches.

### Do the claims fit the evidence?

Yes, apart from finding 2. "`miniflare` loads `ws` 8.23.4" claims loading only, which is accurate. The PR body also says the first Cloudflare build is the real test of the deploy.

### Not verified

I have no shell or network here, so these are the author's results:

- the audit result and the 4 high and 4 moderate counts
- the 1615 passing tests, lint, types, formatting and bundle check
- the dry run and the identical production build
- that 4.177.0 is the newest `wrangler`
- CI run 53082160655, and the repeat of coverage and audit

### Notes for architect

Finding 1 is the one worth doing, because it replaces a manual reminder with a rule that should expire by itself. Wait for the CI `check` job and all five shards to pass before merging.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line | Data involved | Issue       | Fix direction |
| --- | ----------------------------------- | --------- | ------------- | ----------- | ------------- |
| -   | -                                   | -         | -             | No findings | -             |

### Notes for architect

- **Storage, network, log, device data:** the diff touches no file in `src/`, `public/_headers` or `wrangler.jsonc`, so the storage inventory, CSP, diagnostics and hosting settings in `docs/spec/privacy.md` are unaffected.
- **Packages:** the lockfile only changes versions of packages already there (`ws`, `minimatch`, `@isaacs/nonrecursive-glob-match`) and drops the older `brace-expansion`. No new package name, so no analytics, tracking or SDK comes in.
- **Not in the game:** in the lockfile, `ws` is used by `miniflare` and `minimatch` by the ESLint tooling. The only runtime dependency, `phaser`, depends only on `eventemitter3`. Nothing in `src/` imports `ws`, `minimatch`, `miniflare` or `wrangler`.
- **Docs:** the added text in `docs/STATUS.md` and `docs/decisions/0005-pnpm-and-strict-tooling.md` holds no personal data. It says "the user", with no name or email.
- **Not checked:** I did not compare the builds (no shell), so "same file by file" is the author's result. I did not inspect the contents of the new package versions.
