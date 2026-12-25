# Fix list: a broken guard blocks (2026-12-25)

Triage of docs/reviews/2026-12-25-fix-guard-crash.md (`fix/guard-crash`, PR #61, at 822a9ae).
**The user approved all three questions below on 2026-12-25.**

There are 21 findings (4 medium, 17 low): 20 FIX NOW, 1 FIX LATER and 0 REJECT. The fixes are five steps, G1
to G5. The architect read the code and ran nothing. The git commands marked "tried" come from the
report, Checked by the main session.

## Questions for the user

1. **May the block message in `.claude/settings.json` change to the text in G2?** Recommended: yes. Only the
   message changes, not what is blocked.
2. **May sec #6 (empty or unknown input passes) wait for its own PR, with a line in the Limits now?**
   Recommended: yes. The reasons are under The one for later.
3. **May the rest of G1 to G4 go ahead?** Recommended: yes. It is tests, ADR text and STATUS.

## Decisions

| Finding                   | Severity         | Decision  | Reason                                                                                  |
| ------------------------- | ---------------- | --------- | --------------------------------------------------------------------------------------- |
| code #1, sec #1, tests #5 | medium, med, low | FIX NOW   | True. The ADR contradicts itself on what the user approved (G3)                         |
| code #2                   | medium           | FIX NOW   | Tried. The old command leaves a staged wrong line in place (G3)                         |
| code #3                   | medium           | FIX NOW   | Tried for a cherry-pick and a stash pop. The listed commands fail there (G3)            |
| sec #2                    | low              | FIX NOW   | Same row as code #3. An abort can drop work, so the row has to say so (G3)              |
| code #4, sec #7           | low              | FIX NOW   | Tried. The command fails outside the project folder, and the message is read first (G2) |
| code #5                   | low              | FIX NOW   | Tried. One sentence on new files and other staged changes (G3)                          |
| code #6                   | low              | FIX NOW   | True. The comment is out of date (G1)                                                   |
| code #7                   | low              | FIX NOW   | True. The amendment makes the Length bullet wrong (G3)                                  |
| code #8                   | low              | FIX NOW   | True. Two copies already differ, so the rule file keeps the only one (G3)               |
| sec #3                    | low              | FIX NOW   | True. A bare `git stash drop` can delete the user's older stash (G3)                    |
| sec #4                    | low              | FIX NOW   | True. The trial needs a rule for a failed step 1 (G3)                                   |
| sec #5                    | low              | FIX NOW   | Text only. Name the shell in the Limits (G3)                                            |
| sec #6                    | low              | FIX LATER | Older, no known cause, and it changes what the guard blocks. In the Limits now (G3, G4) |
| tests #1                  | low              | FIX NOW   | One word, and it protects the quotes around the path (G1)                               |
| tests #2                  | low              | FIX NOW   | Without a cause, a case could pass for the wrong reason (G1)                            |
| tests #3                  | low              | FIX NOW   | One line. That sentence is what stops an agent (G1)                                     |
| tests #4                  | low              | FIX NOW   | Small, and the ADR claims it (G1)                                                       |
| tests #6                  | low              | FIX NOW   | A tick without a version says little later (G3, G4)                                     |

## Steps

Do them in this order. Before the merge: `pnpm test:hooks`, `pnpm lint`, `pnpm format:check` and green CI.

### G1. Tests

Owner: `test-writer`. File: `.claude/hooks/hooks.test.mjs`.

- **tests #1:** the folder prefix in `runGuardEntry` becomes `'broken guard-'`.
- **tests #2:** each of the nine cases also expects its cause in stderr:

  | Case                          | Expected cause                                                                      |
  | ----------------------------- | ----------------------------------------------------------------------------------- |
  | Syntax error, conflict marker | `SyntaxError`                                                                       |
  | Missing import                | `ERR_MODULE_NOT_FOUND`                                                              |
  | Missing guard                 | `Cannot find module`                                                                |
  | Throws an error               | `Error: x`                                                                          |
  | Input that is no JSON         | `JSON`                                                                              |
  | No node                       | `not found`                                                                         |
  | Exits with 3, is killed       | No stable text. Run the changed copy with node directly: status 3, signal `SIGKILL` |

- **tests #3:** the nine cases also match `/Agent: stop, do not work around it/`. The rest of the wording stays free.
- **tests #4:** for the blocked call, status, stdout and stderr equal those of `runHook('guard.mjs', ...)` with the
  same input.
- **code #6:** the comment above "guard answers quickly to a command made to slow it down" becomes:
  `// A guard that runs into its time limit blocks the call without a reason, so it has to answer in time.`

**Check:** in a scratchpad copy, take out the escaped quotes around the path, then the `Agent:` sentence, then
add a second `echo` before `exit 2`. Each must fail a test.

### G2. The block message

Owner: main session, after the user's yes to question 1. Files: `.claude/settings.json`, and the same line in the
JSON block of ADR 0004, in one commit.

Only the text between the single quotes after `echo` changes. It has no single quote inside:

```text
The guard is broken, so nothing was checked and this call is blocked. Agent: stop, do not work around it, and give the user the error above. User: run this in your own terminal, in the project folder: git stash push -- .claude/hooks. If that does not fix it, see Repairing a broken guard in docs/decisions/0004-agent-workflow.md.
```

"Does not fix it" covers a command that fails and one that runs but doesn't help.

**Check:** `pnpm test:hooks`, and the lines in the settings and the ADR are identical.

### G3. ADR 0004

Owner: `architect`. File: `docs/decisions/0004-agent-workflow.md`. Text only.

**Status line (code #1, sec #1, tests #5):**

```markdown
Status: accepted (2026-12-14), amended 2026-12-24 (reviews fit the change, and how the guard reads
a command) and 2026-12-25 (targets with no scheme and harmful pushes, and a broken guard blocks).
```

**The older limit on a crash (same findings):**

```markdown
- Until the amendment on a broken guard, below: everything, if `guard.mjs` itself crashed. A crash now
  blocks the call.
```

**The older Length bullet (code #7):**

```markdown
- **Length.** A command over 50,000 characters is blocked, because a slow check could run into the
  hook's time limit. Until the amendment on a broken guard, the command would then run. Now it is
  blocked without a reason, and this limit gives the reason at once.
```

**The repair table (code #2, #3, sec #2).** The conflict row becomes two rows, and the settings row changes:

```markdown
| Conflict in a merge, rebase, cherry-pick or revert | Solve it in an editor, or end it with the command for what is running (`git status` names it): `git merge --abort`, `git rebase --abort`, `git cherry-pick --abort` or `git revert --abort`. The stash command fails here. **An abort drops the conflicts you already solved, and may not bring back work that was uncommitted before a merge** |
| Conflict after `git stash pop` | `git restore --source=HEAD --staged --worktree -- .claude/hooks`. There is nothing to abort, and the stash is kept. This drops other uncommitted changes in that folder |
| The settings line is wrong | `git restore --source=HEAD --staged --worktree -- .claude/settings.json`, then a new session if it isn't picked up. If the last commit is wrong too, name a good commit instead of `HEAD`. This drops other uncommitted changes in that file |
```

The main session tried all of these in throwaway repositories. Don't use the `git restore` line in a merge:
the merge would then lose the other branch's hook changes without a word.

**After the table (code #5, sec #7):**

```markdown
The project folder is the one the session runs in, which matters with more than one worktree. New files that
were never added to git stay in `.claude/hooks`, and the stash may also list other staged changes.
```

**Keeping it loadable (code #8).** The three bullets go, and the paragraph becomes:

```markdown
**Keeping it loadable.** `.claude/rules/claude-hooks.md` loads for `.claude/hooks/**`. It says how to
change the hooks so that the guard loads after every edit, and what an agent does if it breaks. Only
that copy counts.
```

**The hand trial (sec #3, #4, tests #6).** Step 1 keeps its settings example, and this goes after it:

```markdown
If `echo hello` runs, check that `/hooks` lists the hook and that `claude --version` is 2.1.295 or later,
then try again. If it still runs, don't merge with `"timeout": 30`: a guard that hangs would let the call
through after 30 seconds. Tell the architect, and the user decides what replaces it.
```

Step 2 becomes:

```markdown
2. In the project, check that `git status --short .claude` prints nothing. Add a line `<<<<<<<` to the top
   of `guard.mjs` in an editor. Ask the agent only for `echo hello`, and check that it is blocked with the
   message. Type `! echo hello` too, to learn whether hooks run for `!`. Then run
   `git restore .claude/hooks/guard.mjs` in your own terminal and check that `echo hello` works. The trial
   makes no stash, so it can't delete an older one.
3. Write the date, the output of `claude --version` and the result of both steps in `docs/STATUS.md`.
```

**New limits (sec #4, #5, #6),** at the end of the list:

```markdown
- A timeout depends on `onFailure` alone. If Claude Code ignores that field, a call gets past a hanging
  guard after 30 seconds.
- The part after `||` needs a shell that reads `sh` syntax. In fish or PowerShell only `onFailure` is left.
  The tests use `/bin/sh`, and which shell Claude Code picks on other systems wasn't checked.
- Empty input, `{}`, or a call without `tool_name` exits with 0, and a missing `file_path` or `command`
  counts as empty text. If Claude Code renamed these fields, the guard would check nothing and say
  nothing. No case is known. Blocking such input is planned for a later PR (docs/STATUS.md).
```

**Check:** `pnpm format:check`, and a read of the changed parts against the settings and the rule file.

### G4. STATUS

Owner: `architect`. File: `docs/STATUS.md`.

- Tick the `/review` item once the fixes are in.
- The trial item becomes the following. The user or main session fills it in after G5:

  ```markdown
  - [ ] The user tries it once for real (ADR 0004, How this is tested). Tried on <date> with Claude Code
        <version>. Step 1: <blocked after about 2 s, or echo ran>. Step 2: <blocked with the message, or
        not>. Hooks run for `!`: <yes or no>.
  ```

- Under Open items, a new heading Guard:

  ```markdown
  - [ ] Block empty or unknown input in `guard.mjs`, which passes today. The load check in
        `.claude/rules/claude-hooks.md` uses `{}` and has to change with it (PR #61 review, sec #6).
  ```

### G5. The hand trial

Owner: the user, after G1 to G4 and before the merge. **If step 1 fails, PR #61 doesn't merge as it is.**

## The one for later: sec #6

| Option                       | For                                                     | Against                                                                                           |
| ---------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Fix it in this PR            | Closes the gap now, with a few lines in `guard.mjs`     | Changes what the guard blocks, after the review. Needs new tests, a new load check and a new look |
| A later PR (recommended)     | This PR stays about a guard that breaks. Time to design | The gap stays open meanwhile, named in the Limits                                                 |
| Leave it, only in the Limits | No work                                                 | The guard would go quiet if Claude Code renamed a field                                           |

The gap is older than this PR, and the review found no way for an agent to cause it. A wrong rule here could
block every call. The user approves the rule before it is built.

**For that PR:** block a call whose `tool_name` isn't one the matcher names, or whose `file_path` or `command` is
missing or not text. `{}` then exits with 2, so the load check in the rule file becomes
`echo '{"tool_name":"Read","tool_input":{"file_path":"README.md"}}' | node <copy>/guard.mjs`, which must exit
with 0. After G3 the ADR no longer has its own copy of that check.
