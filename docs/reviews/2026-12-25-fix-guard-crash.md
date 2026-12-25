# Review: a broken guard blocks (2026-12-25)

PR #61, `fix/guard-crash`, commit 822a9ae against `main`. Not run, because nothing in the game changes:
performance, privacy and `pen-tester`.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code         | CONCERNS | 0        | 0    | 3      | 5   |
| Security     | CONCERNS | 0        | 0    | 1      | 6   |
| Test quality | PASS     | 0        | 0    | 0      | 6   |

Test data: 711 hook tests, 710 passed, 1 skipped by design. ESLint, Prettier and CI are clean.

## Checked by the main session

In throwaway repositories, not in the project:

- `git stash push -- .claude/hooks` repairs an unstaged and a staged edit. New files stay in place, and the
  stash also lists other staged changes.
- Outside the project folder that command fails (exit 128), and the guard stays broken.
- `git restore .claude/settings.json` leaves a staged wrong line in place.
  `git restore --source=HEAD --staged --worktree -- .claude/settings.json` repairs it.
- In a conflict from a cherry-pick, the stash command and `git merge --abort` fail.
  `git cherry-pick --abort` works.
- In a conflict from `git stash pop`, both fail too.
  `git restore --source=HEAD --staged --worktree -- .claude/hooks` works, and the stash is kept.

## Code

### Verdict: CONCERNS

The shell command is correct. `$?` inside the braces is node's exit code, a normal block (2) keeps its own reason, and any other failure prints the message and exits 2. It is a long line, but it is readable, and it is identical in the settings and the ADR. Nothing here lets a call through or makes the guard unrepairable. Findings 1 to 3 should be fixed before the merge. The rest need not stop it.

I had no shell, so nothing was run. The git findings (2, 3 and 5) come from known git behaviour. Try them in a scratch repo before rewording the ADR.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                              | Issue                                                                                                                                                                                                                                                                                    | Suggested direction                                                                                                                                                                       |
| --- | ----------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium, **stops the merge**         | `docs/decisions/0004-agent-workflow.md:4-5`, `:340-341`                                | The status says the broken guard amendment "is proposed, not approved", and the older Limits list still says that the command runs after a crash and calls the amendment "proposed". Line 374 says "Approved by the user on 2026-12-25", and STATUS.md:24 agrees with that.              | Put the amendment in the accepted list in the status line. Change the Limits bullet to say that a crash now blocks, with a pointer to the amendment.                                      |
| 2   | medium, **stops the merge**         | `docs/decisions/0004-agent-workflow.md:440`                                            | `git restore .claude/settings.json` restores from the index, not from the last commit. If the wrong line is already staged, it brings the wrong line back. It also refuses a file with a merge conflict, and does nothing if the wrong line is committed.                                | Use `git restore --source=HEAD --staged --worktree -- .claude/settings.json`, and name a good commit instead of `HEAD` if the last one is wrong.                                          |
| 3   | medium, **stops the merge**         | `docs/decisions/0004-agent-workflow.md:438`                                            | The conflict row covers only merge and rebase. A conflict from `git stash pop`, `git cherry-pick` or `git revert` can't be ended with those two commands. After `stash pop` there is nothing to abort at all, and `git stash push` fails too. An editor is then the only listed way out. | Add `git cherry-pick --abort` and `git revert --abort`. For a stash conflict, add `git restore --source=HEAD --staged --worktree -- .claude/hooks`, and say that the stash entry is kept. |
| 4   | low, doesn't stop the merge         | `.claude/settings.json:79`                                                             | The message leaves out "in the project folder", which the ADR has (line 435). The path is relative, so the command fails in a new terminal that opens elsewhere. It also doesn't say that the command fails during a merge conflict.                                                     | Say "in the project folder", and "if that fails, see ADR 0004, Repairing a broken guard". Change the ADR copy at line 404 too.                                                            |
| 5   | low, doesn't stop the merge         | `docs/decisions/0004-agent-workflow.md:437`, `:443-445`                                | Untracked and staged files aren't mentioned. The repair should still work: untracked files stay in place, and the restored `guard.mjs` doesn't import them. But `git stash show -p` won't show them, and it can show changes staged outside `.claude/hooks`.                             | One sentence: new files that were never added stay in the folder, and the stash may also list other staged changes.                                                                       |
| 6   | low, doesn't stop the merge         | `.claude/hooks/hooks.test.mjs:1011`                                                    | Stale comment: "A hook that runs into its time limit gives no answer, and the command would then run." The PR corrected the same statement in `guard.mjs:33` but not here.                                                                                                               | Say that a timeout blocks without a reason, so the guard has to answer in time.                                                                                                           |
| 7   | low, doesn't stop the merge         | `docs/decisions/0004-agent-workflow.md:100-101`                                        | The Length bullet still says that the command would run after a timeout. The new amendment makes that untrue.                                                                                                                                                                            | Add "until the amendment on a broken guard", or reword it like the comment in `guard.mjs`.                                                                                                |
| 8   | low, doesn't stop the merge         | `docs/decisions/0004-agent-workflow.md:450-456`, `.claude/rules/claude-hooks.md:14-16` | The ADR copies the rule file, and the two already differ. The rule file says to give the user the error and that only the user repairs it. It also has a fourth bullet, which the ADR has only at line 162.                                                                              | Keep the text in the rule file, and let the ADR name the file and its purpose in one sentence.                                                                                            |

### Notes for architect

Fix 1 to 3 first. They are small edits to the ADR, which is what the user reads when the guard is down. If the message changes for finding 4, change the settings and the ADR copy together.

CLAUDE.md, STATUS.md and the new rule file otherwise agree with the code. I found no semicolon-joined sentences or words from the avoid list in the added text. The `onFailure` check in a real session is still open in STATUS.md:29 and should be done before the merge, as the ADR says.

## Security

### Verdict: CONCERNS

There are no critical or high findings. By reading, every way `guard.mjs` can crash with an error now ends in exit code 2. The findings are about the approval text, the repair steps and limits the ADR doesn't name. I had no shell, so I ran nothing and rely on your test results.

### Findings

| #   | Severity | File:line                                                                           | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Why it matters                                                                                                                                                 |
| --- | -------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `docs/decisions/0004-agent-workflow.md`:4-5, 340-341 and the amendment's first line | The status says the broken guard amendment "is proposed, not approved", and the older limits list calls it "proposed". The amendment itself says "Approved by the user on 2026-12-25". The older list also still says the command runs after a crash. **New. Fix before the merge** (text only).                                                                                                                                                                                  | The ADR is the record of what the user approved for a guardrail. It contradicts itself on that point, and on what a crash does.                                |
| 2   | low      | Same ADR, repair table, "Merge conflict marker" row                                 | `git merge --abort` and `git rebase --abort` throw away conflict solutions already made. A merge abort can also fail to restore changes that were uncommitted when the merge began. The row gives no warning, though the `git restore` rows do. Markers from a cherry-pick, revert or `stash pop` aren't covered by these commands either. **New. Doesn't stop the merge**, but it is one sentence to add.                                                                        | The user could lose work by following the repair steps.                                                                                                        |
| 3   | low      | Same ADR, "How this is tested", step 2                                              | The step ends with a bare `git stash drop`. If the stash command saved nothing, for example because the test line was already removed by hand, the drop deletes the user's newest older stash. Safer: use `git restore .claude/hooks/guard.mjs` for the trial, since the work is committed. Or drop only after `git stash list` shows the new entry. **New. Doesn't stop the merge, but fix it before the user does the trial.**                                                  | It could delete unrelated work.                                                                                                                                |
| 4   | low      | `.claude/settings.json`:79-80, and the ADR's timeout paragraph and trial step 1     | The shell fallback can't act if the time limit kills the whole hook, so a timeout depends on `onFailure` alone. The ADR says the short limit makes a bypass easier without that field. It doesn't say what to do if trial step 1 fails. Add: if `echo` runs, don't merge with `timeout: 30`. **New. The text doesn't stop the merge, but a failed trial must.**                                                                                                                   | With an ignored `onFailure`, a call would get past a hanging guard after 30 seconds. The default is 600.                                                       |
| 5   | low      | `.claude/settings.json`:79                                                          | The fallback uses `sh` syntax. In fish, `$?` is an error. In PowerShell, `$?` is a boolean and `$CLAUDE_PROJECT_DIR` is not the environment variable. The fallback's exit 2 can't be relied on there, so only `onFailure` is left. The tests use `/bin/sh` only. The ADR says E "relies on the hook running in a shell", but not which kind. **New. Doesn't stop the merge.** Name it in the limits.                                                                              | This matters only if Claude Code runs hooks in such a shell, which I didn't check. This project is used on a Mac.                                              |
| 6   | low      | `.claude/hooks/guard.mjs`:23-25, 404                                                | Empty input, `{}`, or a call without `tool_name` exits with 0. Missing `file_path` or `command` fields are treated as empty text and pass too. So the guard fails open if the input arrives empty or its fields change name. The new rule file relies on `{}` exiting with 0. The ADR's limit covers a guard that "does nothing", not a working guard with input it doesn't know. **Older. Doesn't stop the merge.** Name it in the limits, or block unknown input in a later PR. | This is the one path I found where the guard checks nothing, reports success, and no listed limit describes it. I have no evidence that an agent can cause it. |
| 7   | low      | `.claude/settings.json`:79                                                          | The message gives `git stash push -- .claude/hooks` without saying to run it in the project folder. Only the ADR says that. From a subfolder the path doesn't match. In another worktree the command would act on the wrong copy. **New. Doesn't stop the merge.**                                                                                                                                                                                                                | The user may read only the message, and the repair then fails or stashes other work.                                                                           |

### Answers to the four questions

**1. Ways left to pass**

- **Exit codes and signals:** any non-zero result from node reaches `exit 2`, including a killed node process, a missing node and a failed import. If writing to stderr fails, `exit 2` still runs.
- **Stdout:** `guard.mjs` prints nothing there.
- **`CLAUDE_PROJECT_DIR`:** if unset, the path becomes `/.claude/hooks/guard.mjs`. That is normally missing, so the call is blocked. Special characters are safe when the shell expands the variable, because it is quoted and not parsed again. I didn't check whether Claude Code replaces the text itself first.
- **Caught errors:** those in the guard's imports don't open a new way through. `allowed-hosts.json` falls back to an empty list, and `scratch-path.mjs` to a refusal.
- **Hang:** this depends on `onFailure` (#4). `trim-output.mjs` returns `allow` for some `pnpm` scripts. Its comment says a deny wins, but the trial doesn't cover a guard timeout alongside that `allow`. The exposure is small, because the settings already allow those scripts without file names.

**2. Gains for an agent or a repository file**

- I found none. The message is fixed text and tells the agent to stop. Node's error can quote a line from a broken hook file, but whoever wrote that line could already edit the hooks.
- A broken guard that gets committed can block every session. The repair table covers that.

**3. Repair steps and trial**

- No step reads or prints secrets.
- The risks to work are #2 and #3. The `disableAllHooks` last resort is limited to the user and to the repair.

**4. ADR claims**

- The JSON block matches the settings, and the test list matches the test code.
- The mismatches are #1, #5 and #6.
- The ADR says openly that `onFailure` is untested.

### Notes for architect

Fix #1 before the merge, and #3 and #4 before the user runs the trial, because they change what the user does. The merge should wait for trial step 1 to pass. #2, #5 and #7 are one-line text changes, and #6 can go to a later guard PR.

## Test quality

### Verdict: PASS

No finding should stop the merge. The user's hand trial of `onFailure` is still open in `docs/STATUS.md` and must happen first. I had no way to run anything, so this comes from reading the code, and the test numbers are yours.

### Findings

| #   | Severity | File:line                                          | Gap                                                                                                                                                                                                                                                                                                                                                                                   | Test that should exist                                                                                                                                                                                                                                                                                             |
| --- | -------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low      | .claude/hooks/hooks.test.mjs:906                   | **Surviving change:** remove the escaped quotes around `$CLAUDE_PROJECT_DIR/.claude/hooks/guard.mjs`. The temporary path has no space, so every test still passes. In a project folder with a space, the guard then never loads and every matched call is blocked. That fails closed. **Stops the merge: no.**                                                                        | Put a space in the folder prefix, such as `'broken guard-'`. The "working guard" test then fails without the quotes.                                                                                                                                                                                               |
| 2   | low      | hooks.test.mjs:936-954                             | The nine cases check only exit 2 and `The guard is broken`, never the cause. They are right today (see below). If `startWith` ever produced an unloadable file, "throws an error", "exits with another code" and "is killed" would all become syntax errors and still pass. The ADR's claim that Node's error is shown is also not checked for broken cases. **Stops the merge: no.** | Give each case an expected cause where there is stable text: `SyntaxError` for the syntax error, conflict marker and bad JSON, `ERR_MODULE_NOT_FOUND` for the missing import, `Error: x` for the throw. For exit 3 and SIGKILL, run the changed copy directly with node and check `status` 3 and `signal` SIGKILL. |
| 3   | low      | hooks.test.mjs:927, 953                            | **Surviving change:** any message wording except `The guard is broken` and `git stash push -- .claude/hooks`. For example, `Agent: stop, do not work around it, and give the user the error above.` can be deleted. **Stops the merge: no.**                                                                                                                                          | Also match `/Agent: stop, do not work around it/`. Leave the rest free.                                                                                                                                                                                                                                            |
| 4   | low      | hooks.test.mjs:962-963                             | The ADR says a blocked call "shows only its own reason". The test checks that the reason is there and `BROKEN` is not. **Surviving change:** a second `echo 'text' >&2;` before `exit 2`. **Stops the merge: no.**                                                                                                                                                                    | Compare status, stdout and stderr with those from `runHook('guard.mjs', ...)` for the same input.                                                                                                                                                                                                                  |
| 5   | low      | docs/decisions/0004-agent-workflow.md:4-5, 340-341 | These lines still call the amendment "proposed, not approved". Line 374 says the user approved it. Documentation only. **Stops the merge: no**, but fix it in this PR.                                                                                                                                                                                                                | None.                                                                                                                                                                                                                                                                                                              |
| 6   | low      | docs/decisions/0004-agent-workflow.md:470 onwards  | The hand trial doesn't ask for the Claude Code version or the result to be written down. `onFailure` needs 2.1.295, so a bare tick says little later. **Stops the merge: no.**                                                                                                                                                                                                        | Record `claude --version` and the result of both steps when ticking the box in `docs/STATUS.md`.                                                                                                                                                                                                                   |

**1. Changes that are caught.** These each fail at least one test:

- removing the fallback, `exit 2`, `>&2` or the check for code 2
- changing the matcher, `timeout` or `onFailure`, or adding a field to the hook entry
- using a relative guard path, or adding a second guard entry

Findings 1, 3 and 4 name the survivors I found. I did not run mutations.

**2. The nine breakages.** All nine break the guard as named.

- **Shebang:** `startWith` removes it, so it can't cause a false syntax error on line 2.
- **Hoisted imports:** they load first and are intact, so the throw, `exit(3)` and SIGKILL lines are reached.
- **Copied folder:** the "working guard" test uses the same copy and gets 0 for an allowed call and 2 with the right reason for a blocked one. The copy itself is therefore sound.
- **PATH:** `/bin/sh` is an absolute path, and `[` and `echo` are shell builtins. Only `node` is missing, which gives 127.
- **Imports:** `guard.mjs` imports both `shell-words.mjs` and `scratch-path.mjs` directly.

**3. ADR test plan.** All nine breakages, the settings check and the working-guard check are there. The only looser match is finding 4. The tests also check two things the plan leaves out: `disableAllHooks`, and the repair command in the message.

**4. Flakiness, speed and leftovers.** I found no likely flake. The new tests have no clock or fixed wait, and the input is far smaller than a pipe buffer. The command is plain POSIX shell, so it should behave the same in macOS `sh` and Linux `dash`. The cost is 11 small folder copies and shell runs. The `after` hook removes the copies, so files stay only if the test run itself is killed, as with the existing scratch folders.

**Coverage.** The diff doesn't touch `src/`, `scripts/` or `vitest.config.ts`. `coverage.exclude` did not grow, and all thresholds are still 100. I have no measured coverage figure for this commit, and coverage doesn't count hooks.

### Notes for architect

Finding 1 is a one-word fix and finding 5 is a wording fix, so both fit in this PR. Finding 2 is the most useful of the rest. Findings 3, 4 and 6 are optional.
