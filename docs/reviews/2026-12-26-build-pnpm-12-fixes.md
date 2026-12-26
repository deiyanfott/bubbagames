# Fix list: pnpm 12 (2026-12-26)

Triage of docs/reviews/2026-12-26-build-pnpm-12.md (`build/pnpm-12`, PR #69, at 03e94f2).
**Approved by the user on 2026-12-26: F1 to F3, the three rejections, and question 3 for a PR of its own.**

The report has 15 findings, 2 medium and 13 low: 11 FIX NOW, 3 REJECT, and 1 that is a question of its own
because it changes permissions. Eight of the 11 are mainly about the wording of ADR 0005, so the fixes are three small
steps, F1 to F3. They change text only. The architect read the files behind the findings and ran nothing.

## Questions for the user

1. **May F1 and F2 go ahead, with the three rejections?** Answered: yes (user, 2026-12-26).
2. **May F3 change CLAUDE.md?** It is one line that says who runs `pnpm install`. Answered: yes (user, 2026-12-26). Every
   session loads that file, and nothing an agent loads today says that the install fails in the sandbox.
3. **Should five pnpm commands always ask first?** (security #5, permissions) See "The permission question"
   below. Answered: yes, in a PR of its own (user, 2026-12-26).
4. **Please check Cloudflare's build variables before the merge** (security #2). In the dashboard, open the
   Worker's build settings and look for a name that starts with `COREPACK_`. None is expected. If there is one,
   say which before merging. Only the user can see this. Answered: no build variables or secrets are
   configured (user, 2026-12-26).

## Decisions

| Finding     | Severity | Decision | Reason                                                                                                                                                                                                         |
| ----------- | -------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| code #1     | medium   | FIX NOW  | True. Agents don't run a real install in the repo today, so one line that says so is simpler than the variables (F3, and the table in F1)                                                                      |
| code #2     | low      | FIX NOW  | The image was built with 12.31.0 and the hook tests passed. Only the record is missing (F2)                                                                                                                    |
| code #3     | low      | FIX NOW  | True. `check:docker` fails without the Dockerfile line (F1)                                                                                                                                                    |
| code #4     | low      | FIX NOW  | True, same as security #4 (F1, F2)                                                                                                                                                                             |
| code #5     | low      | FIX NOW  | True. The line retires a statement that still holds (F1)                                                                                                                                                       |
| code #6     | low      | FIX NOW  | True. "It" has no clear subject (F1)                                                                                                                                                                           |
| security #1 | low      | FIX NOW  | True. One sentence stops a reader from trusting the lockfile's hashes for this download (F1). A hash in `packageManager` stays rejected, as in the pnpm 11 review                                              |
| security #2 | low      | FIX NOW  | True. The check has a condition the ADR leaves out (F1). The Cloudflare side is question 4                                                                                                                     |
| perf #1     | low      | FIX NOW  | True, same table row as security #2 (F1)                                                                                                                                                                       |
| security #4 | low      | FIX NOW  | True. The text goes in now, and the first Dependabot PR after the merge becomes an open item (F1, F2)                                                                                                          |
| tests #1    | medium   | FIX NOW  | The check was done on a copy and passed. Only the record is missing (F1, F2)                                                                                                                                   |
| security #5 | low      | ASK      | It changes permissions, which only the user decides (question 3)                                                                                                                                               |
| security #3 | low      | REJECT   | Small gain: the image is local, and it runs pnpm's own program for the install and the build anyway. The flag needs a new `PNPM_RE`, new tests and another image build, and the image works as it is           |
| tests #2    | low      | REJECT   | A misspelt key stops the install. A lost one shows in the diff of a short file where each setting has a comment. The test would only repeat the file. A lost skills setting still needs an approval to do harm |
| tests #3    | low      | REJECT   | `check:docker` reads the real two-part lockfile in every full CI run. A rewrite that reads only the first part would find no Playwright there and fail                                                         |

**What the rejection of tests #2 leaves open:** if `minimumReleaseAge` is lost, no check in the repo fails. Only
the review of the diff would catch it.

No finding concerns players' data. privacy.md needs no edit.

## Steps for this PR

The main session owns all three. Push once, after the last one.

### F1. ADR 0005 (code #1, #3 to #6, security #1, #2, #4, perf #1, tests #1)

File: `docs/decisions/0005-pnpm-and-strict-tooling.md`.

Line 38 becomes:

```markdown
Replaced by the amendment on pnpm 12 below, except for `verifyDepsBeforeRun`, the install scripts and the pnpm
versions that Dependabot supports.
```

In the paragraph before the table (lines 109 and 110), the last sentence becomes:

```markdown
The user chose not to wait, because pnpm 12 ships a start file that Corepack can run, and the other reasons
were answered on a copy of the repo:
```

In the table, the right-hand cells of two rows become:

- "Install fails in the agents' sandbox":

  ```markdown
  It passes when `XDG_RUNTIME_DIR` names a private folder the sandbox can write to, because pnpm keeps its locks in `/tmp` otherwise. The first run of a new pnpm version also needs a writable Corepack folder and `NODE_USE_ENV_PROXY=1`. So the user runs `pnpm install`, not an agent
  ```

- "A second download through Corepack":

  ```markdown
  Still so, on the first run on each computer and possibly on every Cloudflare build. By pnpm's release notes, the program is checked against npm's signature and checksum, but `COREPACK_INTEGRITY_KEYS` can turn the signature check off. The repo doesn't set it. This download doesn't use the hashes in the lockfile
  ```

The bullets on skills, the lockfile and Dependabot become:

```markdown
- **Agent skills are off** (`skills.dirs: []` in `pnpm-workspace.yaml`). pnpm 12 can link the skills that a
  package ships into `.claude/skills`, after an approval. Phaser 4.3.0 ships 33. A skill is instructions for
  Claude, and a package update could change them without a review. Our own skills and agents don't change.
  Tried on a copy with Phaser approved: 33 linked without the setting, none with it.
- **A new pnpm version changes three files:** `packageManager` in `package.json`, `pnpm-lock.yaml` (run
  `pnpm install`) and the pnpm line in `docker/pen-test/Dockerfile`. Commit them together. An old lockfile
  fails `--frozen-lockfile`, and an old Dockerfile fails `pnpm check:docker`.
- **Dependabot:** GitHub closed the bug that hid the packages of such a lockfile on 2026-11-03. Later comments
  there report packages with the wrong production or development label
  ([issue 15904](https://github.com/dependabot/dependabot-core/issues/15904)). `.github/dependabot.yml` groups
  by that label, so Phaser could arrive inside the weekly tooling PR, or a tool outside it.
```

**Check:** `pnpm format`, then `pnpm format:check`, and the dash check finds nothing.

### F2. STATUS.md (code #2, security #4, tests #1, and the closed deploy item of #68)

File: `docs/STATUS.md`.

- Under "pnpm 12", after "Tried on a copy", add:

  ```markdown
  - [x] The hook tests pass, and the pen-test image builds with pnpm 12.31.0
  - [x] Tried on a copy: `skills.dirs: []` keeps Phaser's 33 skills out, and an old lockfile fails
        `--frozen-lockfile`
  ```

- Before "Green CI on the last commit", add this line, and tick it when the user has answered question 4:

  ```markdown
  - [ ] No `COREPACK_` variable is set in Cloudflare's build settings (user)
  ```

- Replace the open `/review` line. Adjust the counts to what the user decides:

  ```markdown
  - [x] `/review`: 15 findings, 11 fixed, 3 rejected and 1 on permissions for the user
        (docs/reviews/2026-12-26-build-pnpm-12-fixes.md)
  ```

- Under "CI and build", add:

  ```markdown
  - [ ] In the first Dependabot PR for packages after #69, check the groups: development tools together,
        Phaser in a PR of its own (ADR 0005, amendment on pnpm 12, and PR #69 review, security #4).
  ```

- Decided by the user on 2026-12-26, not a finding: the Cloudflare build after #68 succeeded. In the finished
  phase of #68, after "(docs/spec/deployment.md, Security headers).", add:

  ```markdown
  The Cloudflare build after the merge succeeded (user).
  ```

Line 18 still says pnpm 11.29.1. That is right for `main` until #69 is merged, so it changes after the merge.

**Check:** as for F1.

### F3. CLAUDE.md (code #1), only with a yes to question 2

File: `CLAUDE.md`, under Commands. After the first line, add:

```markdown
- Agents don't run `pnpm install`: it fails in their sandbox. Ask the user to run it (ADR 0005, pnpm 12)
```

`Bash(pnpm install)` stays in the `allow` list of `.claude/settings.json`. Taking it out would be a permission
change, and the line is enough.

**Check:** as for F1. Without a yes, F1 still records the rule in the ADR.

## The permission question (security #5)

`.claude/settings.json` asks before `pnpm add`, `pnpm remove` and `pnpm dlx`, but not before the pnpm commands
that approve a package's scripts or skills, or that fetch another program. With a yes to question 3, these go
in the `ask` list after `Bash(pnpm dlx *)`:

```json
"Bash(pnpm approve *)",
"Bash(pnpm approve-builds *)",
"Bash(pnpm permissions *)",
"Bash(pnpm self-update *)",
"Bash(pnx *)",
```

- **For:** an agent has no daily need for them, and they can undo what `allowBuilds` decides.
- **Against:** five more lines to maintain, and a list like this never covers every spelling.

The gap doesn't block this PR. The hook tests compare only the `allow` list in full, so no test needs a
change. **Check for that PR:** `pnpm test:hooks` passes, and in a new session `pnpm approve-builds` brings up a
prompt, which the user declines.

## Before the merge

- F1 to F3 done, as far as the user approved them, and question 4 answered.
- `git diff main --stat -- src` shows nothing.
- The coordinator has replaced `JOURNEYS_RESULT` in the report.
- The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.
