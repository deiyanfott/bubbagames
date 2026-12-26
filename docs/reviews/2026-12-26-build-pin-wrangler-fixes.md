# Fix list: wrangler at an exact version (2026-12-26)

Triage of docs/reviews/2026-12-26-build-pin-wrangler.md (`build/pin-wrangler`, PR #66, at 648a3fa).
**Approved by the user on 2026-12-26: F1 to F5, the deferral, the three rejections and the three `ask`
entries of question 3 (security #1), so 12 findings are fixed.** ADR 0004 names wrangler in its list of what
asks first.

The report has 16 findings (3 medium, 13 low). Two pairs say the same thing, which leaves 14: 9 FIX NOW,
1 FIX LATER, 3 REJECT and 1 that is only a question for the user. The fixes are five small steps, F1 to F5.
The pin itself stays as it is. The architect read the files and ran nothing.

## Questions for the user

1. **May F1 to F5 go ahead, with the deferral and the three rejections?** Recommended: yes. F1 changes
   `.github/workflows/ci.yml`, F2 `wrangler.jsonc` and F5 a rule in `.claude/`, so each of those edits also
   asks for permission.
2. **Will you change the deploy command in Cloudflare's dashboard to `pnpm exec wrangler deploy`, after this
   merge has deployed once?** (security #2) Recommended: yes, but not before. See "Later".

Separate from both, and not part of the approval above:

3. **Do you want three more `ask` entries in `.claude/settings.json`?** (security #1) This changes
   permissions, so it is yours alone, and the architect makes no recommendation. The entries would be:

   ```json
   "Bash(pnpm exec wrangler *)",
   "Bash(pnpm wrangler *)",
   "Bash(node_modules/.bin/wrangler *)",
   ```

   For: on a computer with a Cloudflare login, `wrangler deploy` can replace the live site. `npx *` already
   asks, and these forms do the same thing. Against: a harmless dry run would ask too, and a command written
   another way still wouldn't match.

## Decisions

| Finding                 | Severity | Decision  | Reason                                                                                                                                                 |
| ----------------------- | -------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| code #1, tests #3       | medium   | FIX NOW   | True. The user acts on that line right after the merge, and the log may not show a version (F3, F4)                                                    |
| tests #1                | medium   | FIX NOW   | True. Dropping one flag in `check` does it without a new job (F1)                                                                                      |
| tests #2                | medium   | FIX NOW   | True. One step without a login. A misspelt setting only warns, which gets a sentence in the spec and no check of its own (F1, F4)                      |
| code #2                 | low      | FIX NOW   | True. The sentence was right for its date only (F3)                                                                                                    |
| code #3                 | low      | FIX NOW   | True. Say what was tried (F3)                                                                                                                          |
| code #4                 | low      | FIX NOW   | True. Two sentences (F3)                                                                                                                               |
| security #4, privacy #1 | low      | FIX NOW   | Confirmed for 4.177.0. One line turns the metrics off for every run (F2)                                                                               |
| perf #1                 | low      | FIX NOW   | True. A few words in the rule (F5)                                                                                                                     |
| tests #5                | low      | FIX NOW   | One sentence, as the report suggests. The dry run covers the Node version CI uses (F4)                                                                 |
| security #2             | low      | FIX LATER | True but unlikely: the build needs packages from the same install, so it would fail first. It needs the dashboard and the docs to change together      |
| security #3             | low      | REJECT    | F1 makes CI try both the install scripts and wrangler, which was the reason. A PR of its own would cost another full run of the shards for each update |
| perf #2                 | low      | REJECT    | The report expects seconds, on one build per merge, far below the 3,000 minutes. The number would change no decision                                   |
| tests #4                | low      | REJECT    | The frozen lockfile fixes the installed version even with a `^`, and `package.json` changes are read in review                                         |
| security #1             | low      | QUESTION  | A change to permissions. Only the user decides (question 3)                                                                                            |

No finding concerns players or the game's data.

## Steps for this PR

Owner of all five: main session. Commit them together, because the docs in F3 and F4 describe F1.

### F1. CI tries the install scripts and the deploy (tests #1, #2)

File: `.github/workflows/ci.yml`, job `check` only. Prettier moved the snippets below to the left,
so indent them like the steps around them. The install step (line 42) becomes:

```yaml
# Without --ignore-scripts, unlike the other jobs: pnpm then stops when a dependency has an
# install script that nobody decided on (allowBuilds in pnpm-workspace.yaml). The Cloudflare
# build would stop there too. Only approved scripts run.
- run: pnpm install --frozen-lockfile
```

After `- run: pnpm build` (line 48), add:

```yaml
# Reads wrangler.jsonc and dist as a deploy does, but needs no login and uploads nothing.
- run: pnpm exec wrangler deploy --dry-run
```

`check` starts from a clean checkout, which the first step needs, because pnpm passes over an existing
`node_modules`. The job's token can only read, and `package.json` has no install script of its own. The
shards, the gate, `slow-frames.yml` and the image keep the flag.

File: `scripts/e2e-gate.test.mjs`. Its tests pass without a change, because none of them reads these steps.
Without a new test, someone could put the flag back to match the other jobs and CI would stay green. Add to
`describe('ci.yml check job')`:

```js
it('installs without the flag that skips the decision on install scripts', () => {
  const installs = steps.filter((step) => step.includes('pnpm install'));

  expect(installs.map((step) => step.trimEnd())).toEqual([
    '      - run: pnpm install --frozen-lockfile',
  ]);
});

it('tries the deploy without uploading, after the build', () => {
  const commands = steps.map((step) => step.trimEnd());
  const buildAt = commands.indexOf('      - run: pnpm build');
  const deployAt = commands.indexOf('      - run: pnpm exec wrangler deploy --dry-run');

  expect(buildAt).toBeGreaterThan(-1);
  expect(deployAt).toBeGreaterThan(buildAt);
});
```

**Check:**

- `pnpm exec vitest run scripts/e2e-gate.test.mjs` passes. It fails with the flag put back, and with the
  dry run line removed.
- On a clean copy, the dash check of `ci.yml` still passes after the dry run. It doesn't skip a `.wrangler/`
  folder, and whether the dry run leaves one wasn't checked. If it does and the check fails, add
  `--exclude-dir=.wrangler` to the `grep`.
- `check` is green on this PR. That is the first dry run on Linux. A missing `workerd` entry and a wrong
  `assets.directory` were already seen to fail on macOS, so no red run is needed.

### F2. No usage metrics from wrangler (security #4, privacy #1)

File: `wrangler.jsonc`. After the `"preview_urls": false,` line, add:

```jsonc
  // Wrangler sends usage data to Cloudflare unless this is off. It is about the computer that runs
  // wrangler, never about players.
  "send_metrics": false,
```

The setting in the file covers developers, CI and the Cloudflare build, so CI needs no variable. Without F2,
the new step in F1 would send metrics from CI.

**Check:** `pnpm format:check`, and the dry run passes without a warning about the setting.

### F3. ADR 0005 and the comment on install scripts (code #1, #2, #3, #4)

File: `docs/decisions/0005-pnpm-and-strict-tooling.md`.

**code #2.** The last paragraph of the pnpm 11 amendment (lines 59 to 63) becomes:

```markdown
pnpm 11 also stops an install when a dependency has an install script that nobody decided on. No dependency
needed a decision on 2026-12-25. Two do since the next amendment. `check` in CI installs without
`--ignore-scripts`, so a missing decision turns it red. Then decide whether the script may run, and record
that under `allowBuilds` in `pnpm-workspace.yaml`. The other CI jobs and the image use the flag, which skips
this check.
```

**code #1.** In the wrangler amendment, after the sentence that ends "before anyone had tried it.", add:

```markdown
The Cloudflare build log after #63 showed only the line `Deploy command npx wrangler deploy`, not the version
or where it came from (user, 2026-12-25).
```

**code #3, code #4, and F1.** The last three bullets of that amendment (lines 81 to 87) become:

```markdown
- **Two install scripts are refused** under `allowBuilds`: `esbuild` and `workerd`. They check the program
  for the computer, which comes as a package of its own, and download it when it is missing. On a clean copy
  on macOS, installed without them, `wrangler deploy --dry-run` passed without a network.
- **The game doesn't change.** The built files are the same, byte for byte, with and without the package.
  The build never runs `wrangler`, but the lockfile now gives Vite the `esbuild` that comes with it, as an
  optional peer. A later `wrangler` could change that one, and the comparison covers today's versions only.
- **CI tries both parts.** `check` installs without `--ignore-scripts` and runs the dry run after the build.
  A job of its own would also work, but `check` already starts from a clean checkout, so it would only add
  set-up time.
- **The first deploy after the merge is the real test.** The dry run doesn't log in or upload. If the build
  fails, revert the PR.
```

File: `pnpm-workspace.yaml`, the comment above `allowBuilds` (code #3):

```yaml
# Both come with wrangler. Their install scripts check the program for this computer, which comes
# as a package of its own, and download it when it is missing. A dry run of the deploy passes
# without them, so they don't run (ADR 0005). Without a decision here pnpm 11 stops the install, and
# the Cloudflare build could stop with it.
```

**Check:** `pnpm format:check`, and `git diff` shows only the comment changed in `pnpm-workspace.yaml`.

### F4. STATUS, the deployment spec and the README (code #1, tests #2, #3, #5)

File: `docs/STATUS.md`. The last checkbox of "Pin wrangler" becomes:

```markdown
- [ ] The Cloudflare build after the merge succeeds (user). Also look in its log for a wrangler version or a
      download of wrangler, and note here what it shows. If it shows neither, write "build succeeded,
      version not shown"
```

Once the fixes are done, the `/review` line becomes the one below. Adjust it if the user decides otherwise,
and add the answer to question 3.

```markdown
- [x] `/review`: 16 findings, 11 fixed, 1 for later, 3 rejected and 1 a question for the user
      (docs/reviews/2026-12-26-build-pin-wrangler-fixes.md)
```

Under "CI and build" in the open items, add (security #2):

```markdown
- [ ] After the first good deploy with the pinned wrangler: the user changes the deploy command in
      Cloudflare's dashboard to `pnpm exec wrangler deploy`, which fails when the package is missing instead
      of downloading another version. Change docs/spec/deployment.md and the README with it (PR #66 review,
      security #2).
```

File: `docs/spec/deployment.md`. The paragraph at lines 19 to 21 becomes:

```markdown
The deploy uses the `wrangler` version in `package.json`, an exact one (ADR 0005, amendment of
2026-12-26). Dependabot proposes new versions in its weekly PR. `check` tries the deploy without a login or
an upload (`pnpm exec wrangler deploy --dry-run`). A misspelt setting in `wrangler.jsonc` gives only a
warning there. No check tries a real deploy, so look at the Cloudflare build after a merge that changes
`wrangler`. When a new version needs a newer Node, raise `engines` in `package.json` and the version in the
README too.
```

In the `check` row of the job table, "the build, the bundle size check" becomes "the build, a dry run of the
deploy, the bundle size check".

File: `README.md`, line 137: "the build, the bundle size check" becomes "the build, a dry run of the deploy,
the bundle size check".

**Check:** `pnpm format`, then `pnpm format:check`.

### F5. When the build cache grows (perf #1)

File: `.claude/rules/container-journeys.md`, lines 86 and 87 become:

```markdown
- After a Playwright bump or a change to the packages, tell the user that the build cache has grown. Only
  they clear it (`docker builder prune`), because other projects share it.
```

**Check:** `pnpm format:check`.

## Later: the deploy command (security #2)

`npx` downloads a package it can't find, and `pnpm exec` fails instead. With `pnpm exec`, a green build would
also show that the installed version was used, even if the log names none.

It has to wait for the merge. Until then `main` has no `wrangler` package, so the new command would fail
there. Waiting for one good deploy also keeps two changes from being tried at once. The docs keep
`npx wrangler deploy` until the dashboard has changed. After that, a revert of PR #66 needs the old command
back in the dashboard.

## Before the merge

- F1 to F5 done, as far as the user approved them. If F1 is refused, leave out what F3 and F4 say about
  `check`, and keep the instruction in ADR 0005 to try an install on a clean copy.
- The push changes `ci.yml`, so all five shards run again. The last commit must be green with `check` and all
  five `e2e-shard` jobs run and passed, not skipped.
- In the log of `check`, the dry run names wrangler 4.177.0 or, if it names no version, ends without an error
  or a warning about `wrangler.jsonc`.
