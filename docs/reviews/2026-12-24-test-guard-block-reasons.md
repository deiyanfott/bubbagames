# Review: guard tests that check the reason (`test/guard-block-reasons`, PR #57)

Reviewed at 8d56425 against `main` (e1c4a1d) on 2026-12-24.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | CONCERNS | 0        | 0    | 1      | 6   |
| Security     | CONCERNS | 0        | 0    | 1      | 4   |
| Performance  | PASS     | 0        | 0    | 0      | 0   |
| Test quality | CONCERNS | 0        | 0    | 3      | 8   |

Skipped: `privacy-reviewer`, because nothing about stored or sent data changes, and `pen-tester`
(user, 2026-12-24). Only a comment changes under `src/`.

Test data, all at 8d56425:

- `pnpm test:coverage`: 1386 passed, every figure at 100%.
- `pnpm test:hooks`: 351 passed, 1 skipped (the sandbox refuses the folder it needs).
- `pnpm check:shards`: 249 journeys, each in exactly one shard.
- CI run 51600076119 was still running when this was written. `check` had passed.

## Rule-off counts, corrected after the test quality review

One guard rule switched off at a time in a copy, with the tests named "guard blocks". Test quality #10
is right: two `--body-file` cases fail in the copy with every rule on, because of where the copy
sits. The reviewer was given counts that included them. Without them:

| Rule switched off              | Cases that fail, new file | On `main` |
| ------------------------------ | ------------------------- | --------- |
| Container commands             | 64                        | 63        |
| Live site                      | 8                         | 6         |
| Secret files in a command      | 49                        | 49        |
| Secret files in the file tools | 3                         | 3         |

The reports below are unchanged, except that paths are relative to the repo and headings are one level
lower.

## Code quality

### Verdict: CONCERNS

No code defects. One stale line contradicts the PR's own result, and the rest is low.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                       | Issue                                                                                                                                                                                                                                                                                                         | Suggested direction                                                                                                      |
| --- | ----------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium                              | docs/STATUS.md:298                                              | "A forced cancel is still untested (CI and build)." This PR tested it (lines 25 to 26) and removed the item from CI and build, so STATUS contradicts itself and points to nothing.                                                                                                                            | Say it was tested on PR #57, or drop the sentence.                                                                       |
| 2   | low                                 | docs/STATUS.md:260 and 269                                      | Both send the reader to "Claude setup and hooks". This PR removes that group.                                                                                                                                                                                                                                 | Drop the group name, or say where those items ended up.                                                                  |
| 3   | low                                 | .github/workflows/ci.yml:201, docs/spec/deployment.md:58 and 89 | They state for any forced cancel that the gate has no result (ci.yml: "stops this job before it starts"). Only a cancel while the shards run was tested. ADR 0011 line 911 says a cancel during the gate was not tried.                                                                                       | Add "while the shards run" in ci.yml and in the spec's prose.                                                            |
| 4   | low                                 | .claude/hooks/hooks.test.mjs:184                                | "The spelling with a space was always blocked" made sense beside the `--output` cases. In the docker group it doesn't say which spelling, or why `git log` is there.                                                                                                                                          | Say that `--grep=docker` counts as naming docker, as `--grep docker` does, and that the message points to the Grep tool. |
| 5   | low                                 | .claude/hooks/hooks.test.mjs:577                                | `gh pr view <URL>` is now tested only against the host rule. The `git push` URL case got a replacement that reaches the sandbox list (line 520), but this one didn't. No remaining case gives `gh pr view` a plain word that its `branch` check must refuse. This was hidden before the PR, not caused by it. | Add a form without `https://`, such as `gh pr view github.com:o/r/pull/1`, to `blockedOutsideSandbox`.                   |
| 6   | low                                 | docs/STATUS.md:22                                               | "Four cases were stopped by another rule" matches the four at hooks.test.mjs:574 to 579. The live-site `nikto` case also moved: it sat with the security tool cases, but the live-site rule stops it.                                                                                                         | Say "four cases outside the sandbox", or count five.                                                                     |
| 7   | low                                 | docs/decisions/0011-parallel-ci-tests.md:901                    | "it was feared to leave the gate skipped" is awkward.                                                                                                                                                                                                                                                         | "The worry was that it leaves the gate skipped, which counts as passing."                                                |

Checked by reading (I can't run the tests):

- **Blocked cases:** none was lost. The four taken out of the sandbox lists are at lines 574 to 579, and two have replacements (lines 518 and 520). The `nikto` and `--grep=docker` cases moved groups. One case is new (`nikto` at example.com).
- **Reasons:** every `REASON` pattern matches a message in `guard.mjs`, and no two rules share one. Grouping by reason is clear.
- **Overlays:** the new text matches `PuzzleScene.ts:251-253`, `MenuScenes.ts:714-716` (Select) and `MenuScenes.ts:878-885` (Pause).
- **King Karrot:** 150 x 1.3 = 195 matches `constants.ts:235` and `game-design.md:973`.
- **Forced cancel:** the ADR table matches the evidence you gave. The ruleset, as ADR 0011 describes it, needs no approval, so attempt 2 supports "this alone blocks the merge". I didn't check GitHub itself.

### Notes for architect

Fix #1 before the merge, and #2 with it since it is the same file. The others are optional wording, plus one small test.

For `security-reviewer`: `git push -uf origin main` gets past the force push rule (`guard.mjs:278` matches only `--force` or a separate `-f`). The new case at line 518 shows it is blocked outside the sandbox, but only by the sandbox list. Inside the sandbox, no guard rule I read stops it. The gap is older than this PR.

## Security

### Verdict: CONCERNS

There are no critical or high findings, and the PR weakens no control. The merge gate conclusion holds for the case that was tested, but some of the wording goes further than that. No guard protection lost its test. The one medium finding is a gap already on `main` that the regrouped tests make visible.

I read files only. I ran no tests and did not check the CI run or the live ruleset.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                                                                            | Issue                                                                                                                                                                                                                                                                                                                                                                                                                               | Why it matters                                                                                                                                                                                                                                                                                                                                           |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium                              | .claude/hooks/guard.mjs:295, 299-308; .claude/hooks/hooks.test.mjs:275-277                                                           | **Already on `main`, not caused by this PR.** The case "a security tool aimed at the live game" is blocked only because `https` in the URL matches `FETCH_TOOLS`. Without a scheme, `nikto -h bubbagames.deiyanfott.workers.dev` matches no rule: `hostsIn` needs a scheme, and the bare target check covers only `nmap` and `masscan`. The same goes for `sqlmap -u`, `ffuf`, `nuclei` and the rest, against any third-party host. | CLAUDE.md rule 8 bans probing the live site or third parties, and the guard doesn't stop this form inside the sandbox. The sandbox's network list may still stop it, but I didn't read that user setting. Fix in a separate guard change: apply `LIVE_SITE` to `ATTACK_TOOLS` too, check bare targets for every tool, and test the forms with no scheme. |
| 2   | low                                 | .github/workflows/ci.yml:201-202; docs/spec/deployment.md:58, 90-92; docs/decisions/0011-parallel-ci-tests.md:204; docs/STATUS.md:25 | These lines say without limits that a forced cancel stops the gate before it starts, or leaves it with no result, and blocks the merge. Both attempts were made while shards ran. Only ADR 0011:911-912 says that a cancel during the gate job was not tried.                                                                                                                                                                       | The old advice, not to merge until a new run is green, is gone from the spec. A reader of the spec or `ci.yml` won't learn about the untested case. Fix: say "while the shards run" in the spec and `ci.yml`, or point to the untested case there.                                                                                                       |
| 3   | low                                 | docs/decisions/0011-parallel-ci-tests.md:910-911                                                                                     | "The second attempt shows that this alone blocks the merge" is an inference, and the ADR doesn't give its basis. `BLOCKED` names no cause. The inference is well supported: `check` and `pr-title` had passed, `e2e` was the only required check missing, and ADR 0011:173-174 says no approval is required, so the missing review doesn't explain it.                                                                              | The ADR is the lasting evidence for a merge control. Fix: add one sentence saying that GitHub gives no cause, and that the missing `e2e` is the only unmet rule among those listed under Branch protection.                                                                                                                                              |
| 4   | low                                 | docs/STATUS.md:298-299                                                                                                               | The entry for #48 still says "A forced cancel is still untested (CI and build)". This PR removes that open item and records the test at lines 25-26.                                                                                                                                                                                                                                                                                | The file contradicts itself about a merge control and points to an item that no longer exists.                                                                                                                                                                                                                                                           |
| 5   | low                                 | .claude/hooks/guard.mjs:278; .claude/hooks/hooks.test.mjs:306, 516, 518                                                              | **Already on `main`.** The force push rule matches only `--force` or `-f` at the start of an option. `git push -uf origin main` and `git push origin +main` are blocked only outside the sandbox, by the short list. Inside it the guard allows both.                                                                                                                                                                               | The impact is small: `git push *` is on the ask list (.claude/settings.json:41), and the ruleset blocks force pushes to `main` (ADR 0011:178). Other branches rely on the prompt and on the sandbox. Fix it together with #1.                                                                                                                            |

**Checked, no finding**

- **Moved outside-sandbox rows (hooks.test.mjs:573-583).** `git push --force`, the push to a URL, `gh pr view` with a URL and `git log --output` are all still tested with the sandbox off, now against the rule that really answers. They never reached the short list before, so no coverage of it was lost.
- **Replacement rows.** `git push -uf origin main` and `git push git@example.com:o/r main` get past the earlier rules and do test the short list's option and remote checks. `gh pr view` with a URL has no replacement that reaches the short list's own `branch` check. If github.com were ever added to `allowed-hosts.json`, the `REASON.host` row would fail and show it.
- **Other moved cases.** The `nikto` case with the live URL is now in the live site group, and `nikto -h https://example.com` was added for the attack tool rule. The remaining moved rows are all still there.
- **Reason patterns.** Each matches only its own rule's fixed text in `guard.mjs`. `secret`, `tracking` and `dash` each cover both the file and the Bash form of one rule, which is fine. Some messages repeat a path or host, but no test input contains another rule's text. Within the docker group, the mount checks share one message, so the reason can't tell them apart.
- **Rest of the diff.** `ci.yml` changes only a comment, so permissions, pins and `run:` steps are the same. The `king.ts` comment is right (150 x 1.3 = 195). There are no secrets, dependencies, headers, URL parameters or Cloudflare changes.

### Notes for architect

Before merging, fix the wording in #2 to #4, which is docs and one comment only. Put #1 first in the next guard change, with #5 beside it, since this PR leaves `guard.mjs` alone on purpose.

## Performance

### Verdict: PASS

### Findings

No findings.

### Notes for architect

Nothing to prioritise. I read the diff and the source, but did not run the build, the hook tests or CI.

- `src/game/king.ts:23`: only the doc comment changes. The numbers are right: `DIFFICULTIES.hard.bossHp` is 1.3 (`src/constants.ts:235`), and 150 x 1.3 = 195, which is `KING_HP`. `vite.config.ts` doesn't override minification, and Vite's default strips this comment, so the bundle should not change.
- `.github/workflows/ci.yml:202`: one comment line changes. Jobs, conditions, time limits and shards are the same, so the running cost is too.
- `.claude/hooks/hooks.test.mjs`: a net 3 more node processes per run. The `blocked` list gains 1, `blockedOutsideSandbox` loses 1, the new "earlier rule" loop adds 4, and the "ways to run or write something else" list loses 1. At a guessed 50 ms or so per process, that is under a quarter of a second in `check`, which has a 15 minute limit and is not one of the e2e shards. The added `assert.match` calls read stderr that `runHook` already captured, so they start no processes.
- No dependency, `scripts/bundle-budget.json` or Cloudflare build setting changes.

## Test quality

### Verdict: CONCERNS

The change does what it says. `block()` exits at the first match and each rule has its own message, so a case stopped by another rule now fails. None of the FAIL conditions apply. The findings are mostly older gaps in rule coverage, which the new reason checks don't close.

I only read files and ran nothing. The test and coverage numbers are the ones you gave me.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                              | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Test that should exist                                                                                                                                                               |
| --- | ----------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium                              | `.claude/hooks/guard.mjs:218-237`, `hooks.test.mjs:99-122`, `:300-316` | The secret file check covers Read, Edit, Write and MultiEdit, but every file-tool case for it is a Read. Dash and tracking cases use Write only. Dropping Edit or MultiEdit from line 218, or `new_string` or `edits` from `writtenText`, fails no test. Not caused by this PR.                                                                                                                                                                                                                                              | Write, Edit and MultiEdit to `/repo/.env` (`REASON.secret`). A dash in an Edit `new_string` and in MultiEdit `edits` (`REASON.dash`). A tracking SDK in `package.json` through Edit. |
| 2   | medium                              | `guard.mjs:267-284`, `hooks.test.mjs:305-307`, `:317`                  | Every rule has a case, but several have only one, so most of their branches are untested. Force delete has only `~`. Force push has only `--force`. The pipe rule has only `curl` into `sh`. The dash rule for commands has only `git commit`. Not caused by this PR.                                                                                                                                                                                                                                                        | `rm -fr /`, `rm -rf $HOME`, `rm -rf ..` and `rm -rf *`. `git push -f origin main`. `wget` piped to `sudo bash`. A dash in `git tag -m` and in `gh pr create --title`.                |
| 3   | medium                              | `hooks.test.mjs:174-178`, `:133-136`, `guard.mjs:257`                  | `REASON.docker` covers two checks, the command pattern and `isScratchFolder`, so it can't tell which one blocked. The comment says the `/Users/x/repo/pt` case is "wrong in one way only", but that folder doesn't exist either. If the pattern accepted any path ending in `/pt`, the case would still pass. The "climbs out" mount is also a missing folder.                                                                                                                                                               | Test `isScratchFolder` directly with a real `pt` folder outside the scratch root, and the pattern with a path that is wrong only in its prefix. Otherwise correct the comment.       |
| 4   | low                                 | `hooks.test.mjs:464-539`, `:699-719`                                   | All refusals outside the sandbox share one message, so a row whose base command is never allowed can pass for the wrong reason. Examples are `git log --ext-diff`, `git status \| sh` and `PATH=. git status`. The comment at 462 admits this. Most have a `git fetch` twin, but the `PATH=.` row doesn't.                                                                                                                                                                                                                   | `PATH=. git fetch`.                                                                                                                                                                  |
| 5   | low                                 | `hooks.test.mjs:518`, `:520`, `outside-sandbox.mjs:65`, `:76-81`       | Both replaced rows test what they claim. `-uf` gets past the force push pattern and is refused as an unknown option. `git@example.com:o/r` gets past the host rule and is refused because it isn't `origin`. One gap is left: if `origin` were loosened to any branch-like name, the row would still pass because of its `:`.                                                                                                                                                                                                | `git push upstream main` and `git fetch upstream`.                                                                                                                                   |
| 6   | low                                 | `guard.mjs:278`, `hooks.test.mjs:518`                                  | `git push -uf origin main` is blocked only outside the sandbox. Inside it, the force push pattern matches neither `-uf` nor `origin +main`, and no test records that.                                                                                                                                                                                                                                                                                                                                                        | If this is intended, an allowed case with a comment. If not, blocked cases with `REASON.forcePush`, after a change to the rule.                                                      |
| 7   | low                                 | `hooks.test.mjs:577`                                                   | The `gh pr view https://...` row now tests the host rule, and no row replaces it for the grammar in `outside-sandbox.mjs`. The host rule is case-sensitive on `https`, so a capital spelling reaches the grammar.                                                                                                                                                                                                                                                                                                            | `gh pr view HTTPS://github.com/o/r/pull/1` with `REASON.outsideSandbox`.                                                                                                             |
| 8   | low                                 | `hooks.test.mjs:330`, `guard.mjs:299-308`                              | "a security tool aimed at localhost" passes without using the localhost exemption. `localhost` has no dot, so `bareTarget` never matches, and there is no URL. Removing both `LOCAL_HOST` checks for attack tools fails no test.                                                                                                                                                                                                                                                                                             | Allow `nmap 127.0.0.1` and `nikto -h http://localhost:4173`.                                                                                                                         |
| 9   | low                                 | `hooks.test.mjs:433-446`, `:427-430`                                   | The speed test reads the real clock and ignores the hook's result, so a hook that crashes at once passes. The "only a word" test checks the message but not exit code 2. No other blocked guard test checks only the exit code. Line 454 checks its message.                                                                                                                                                                                                                                                                 | Check the expected status in the speed loop, and the reason where it blocks. Use `assertBlocked` at 428.                                                                             |
| 10  | low                                 | `hooks.test.mjs:533-534`                                               | The switched-off-rule counts look too high by two. The tables hold 64 docker and 8 live site cases, against 66 and 10 reported. The likely cause is that the copy sat under the scratch root, where its own `README.md` is a valid `--body-file`, so these two rows fail with every rule on. That would make the real figures 64 against 63, 8 against 6, and 49 against 49. The gain of 1 and 2 cases holds. The 49 also suggests that only the Bash half of the secret rule was off, because the 3 Read cases didn't fail. | Run the copy once with no rule off and subtract those failures. Switch off the Read, Edit and Write half (`guard.mjs:220`) separately.                                               |
| 11  | low                                 | `docs/STATUS.md:22`                                                    | It says four cases were stopped by another rule. The diff moves five: `nikto` at the live game, `git push --force`, `git push https://...`, `gh pr view https://...` and `git log --output=notes.txt`.                                                                                                                                                                                                                                                                                                                       | None. Correct the number, or say which four.                                                                                                                                         |

**Coverage:** 100% statements (1342/1342), branches (775/775), functions (341/341) and lines (1165/1165). `vitest.config.ts` isn't in the diff, so `coverage.exclude` didn't grow and no threshold was lowered. Coverage doesn't measure the hooks.

**Hook tests:** 351 of 352 passed, 1 skipped. The skipped mount test throws in CI if it can't make its folder, so check there that it ran.

**Reason patterns:** none is too loose. `secret`, `tracking` and `dash` each cover two places in the guard, but the tool name decides which one runs.

**Journeys:** none are needed. The only `src` change is a comment, and its numbers are right (150 x 1.3 = 195). CI run 51600076119 had no result when you wrote, so the journeys are unconfirmed on this commit.

### Notes for architect

Start with #1 and #2, which are a few table rows each and cover the secret and force push rules. #3 needs a small direct test or a corrected comment. Nothing here has to block the merge once CI is green.
