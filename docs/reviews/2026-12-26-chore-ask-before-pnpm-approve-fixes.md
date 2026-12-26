# Fix list: ask before pnpm approves packages (2026-12-26)

Triage of docs/reviews/2026-12-26-chore-ask-before-pnpm-approve.md (`chore/ask-before-pnpm-approve`, PR #70, at
ded0a39). **Approved by the user on 2026-12-26**, with the answers below.

The report has 10 findings, 2 medium and 8 low: 6 FIX NOW, 3 that are a question because they add permission
entries, and 1 REJECT. Nothing is for later. Security #5 and tests #1 are the same finding. The architect read
the files behind the findings and ran nothing.

## Questions for the user

1. **May F1 to F3 go ahead, with the rejection?** They change text in STATUS.md, ADR 0005 and ADR 0004.
   Answered: yes.
2. **May F4 add one short test to `.claude/hooks/hooks.test.mjs`?** Files in that folder need an explicit yes.
   Answered: yes.
3. **Which new `ask` entries may F5 add?** None of them was on the list approved for this PR.
   Answered: the three recommended ones.

   | Entry                         | Finding     | Recommended | Why                                                                                                                                       |
   | ----------------------------- | ----------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
   | `Bash(pnpx *)`                | security #1 | Yes         | The older spelling of `pnx`, and the likeliest to be typed by habit. It downloads and runs a package                                      |
   | `Bash(pn *)`                  | security #2 | Yes         | The short name of `pnpm`. One entry covers all its commands, and the project never uses it                                                |
   | `Edit(./pnpm-workspace.yaml)` | security #4 | Yes         | The file holds `allowBuilds`, `minimumReleaseAge` and `skills.dirs`. It rarely changes, and `wrangler.jsonc` already asks in the same way |
   | `Bash(pnpm create *)`         | security #3 | No          | It starts a new project, which nobody does in this repo                                                                                   |
   | `Bash(pnpm config set *)`     | security #4 | No          | An unusual way to approve a package. A list like this never covers every spelling                                                         |

4. **Was the prompt for `pnpm approve-builds` in auto mode?** F1 has the wording for both answers.
   Answered: yes.
5. **Does the log of the Cloudflare build after #69 show pnpm 12.31.0?** F1 and F2 have the wording for both
   answers. If it shows another version, stop and tell the architect. Answered: yes, it shows 12.31.0.

## Decisions

| Finding     | Severity | Decision | Reason                                                                                                                  |
| ----------- | -------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| code #1     | low      | FIX NOW  | True. The check asked for the version too, and STATUS.md records only the success (F1)                                  |
| code #2     | low      | FIX NOW  | True. The wrangler amendment records its result in the same place (F2)                                                  |
| code #3     | low      | FIX NOW  | True. A few words in the summary of the settings (F3)                                                                   |
| security #1 | medium   | ASK      | True, and older than this PR. A new permission entry (question 3), recommended                                          |
| security #2 | low      | ASK      | As security #1, recommended                                                                                             |
| security #4 | low      | ASK      | True. The `Edit` entry is recommended, `pnpm config set` is not (question 3)                                            |
| security #5 | low      | FIX NOW  | True. Outside auto mode the prompt would probably appear without the entry too, so the record must name the mode (F1)   |
| tests #1    | medium   | FIX NOW  | The same finding as security #5 (F1)                                                                                    |
| tests #2    | low      | FIX NOW  | True. Nothing notices a lost entry, and the test is a few lines (F4, only with a yes to question 2)                     |
| security #3 | low      | REJECT   | `pnpm create` starts a new project, so an agent has no reason to run it here. The user can still choose it (question 3) |

No finding concerns players' data. privacy.md needs no edit.

## Steps for this PR

The main session owns all of them. Push once, after the last one.

### F1. STATUS.md (code #1, security #5, tests #1)

File: `docs/STATUS.md`.

**The prompt.** Replace the open step "In a new session, `pnpm approve-builds` brings up a prompt (user)".

- If it was in auto mode:

  ```markdown
  - [x] In a new session in auto mode, `pnpm approve-builds` brings up a prompt (user, 2026-12-26)
  ```

- If it was in another mode:

  ```markdown
  - [x] In a new session outside auto mode, `pnpm approve-builds` brings up a prompt (user, 2026-12-26). That
        mode probably asks without the entry too
  - [ ] The same in auto mode (user). If no prompt appears, record that here: auto mode can also run a push
        without one (ADR 0004)
  ```

  The second step is a short check before the merge. A missing prompt is a limit to record and doesn't block
  the merge, because the entries loosen nothing.

**The Cloudflare build.** In the finished phase "pnpm 12", replace "The Cloudflare build after the merge succeeded
(user)."

- If the log shows the version:

  ```markdown
  The Cloudflare build after the merge succeeded and its log shows pnpm 12.31.0 (user).
  ```

- If it wasn't checked:

  ```markdown
  The Cloudflare build after the merge succeeded (user). The pnpm version in its log wasn't checked.
  ```

**The review.** Replace the open `/review` step. The counts assume a yes to every recommendation, so adjust them
to what the user decides:

```markdown
- [x] `/review`: 10 findings, 9 fixed (one in part) and 1 rejected
      (docs/reviews/2026-12-26-chore-ask-before-pnpm-approve-fixes.md)
```

**Check:** `pnpm format`, then `pnpm format:check`, and the dash check finds nothing.

### F2. ADR 0005 (code #2)

File: `docs/decisions/0005-pnpm-and-strict-tooling.md`. Replace the last bullet.

- If the log shows the version:

  ```markdown
  - **The first deploy after the merge is the real test**, as before. If the build fails, revert the PR. It
    succeeded, and the log shows pnpm 12.31.0 (user, 2026-12-26).
  ```

- If it wasn't checked:

  ```markdown
  - **The first deploy after the merge is the real test**, as before. If the build fails, revert the PR. It
    succeeded (user, 2026-12-26). The pnpm version in the log wasn't checked.
  ```

**Check:** as for F1.

### F3. ADR 0004 (code #3)

File: `docs/decisions/0004-agent-workflow.md`, Guardrails, item 1. The second sentence becomes:

```markdown
They ask before editing `.claude/`, CLAUDE.md, the licence, the privacy spec, `_headers`, `wrangler.jsonc` or CI,
adding packages, approving their scripts or skills, updating pnpm, running npx or wrangler, or pushing.
```

If the user approves `Edit(./pnpm-workspace.yaml)`, write "`wrangler.jsonc`, `pnpm-workspace.yaml` or CI".

**Check:** as for F1.

### F4. A test for the `ask` entries (tests #2), only with a yes to question 2

File: `.claude/hooks/hooks.test.mjs`, after the test "the settings deny fetching the live site". Leave out any of
the last three rules that the user doesn't approve:

```js
// Without this, a lost or misspelt entry goes unnoticed. It can't show that Claude Code prompts.
test('the settings ask before pnpm approves a package or runs a downloaded one', () => {
  for (const rule of [
    'Bash(pnpm dlx *)',
    'Bash(pnpm approve *)',
    'Bash(pnpm approve-builds *)',
    'Bash(pnpm permissions *)',
    'Bash(pnpm self-update *)',
    'Bash(pnx *)',
    'Bash(pnpx *)',
    'Bash(pn *)',
    'Edit(./pnpm-workspace.yaml)',
  ]) {
    assert.ok(permissions.ask.includes(rule), rule);
  }
});
```

**Check:** `pnpm test:hooks` passes. With one rule misspelt in the test, it fails and names that rule.

### F5. New `ask` entries (security #1, #2, #4), only those the user names in question 3

File: `.claude/settings.json`, in `ask`. After `"Bash(pnx *)",` add:

```json
"Bash(pnpx *)",
"Bash(pn *)",
```

After `"Edit(./wrangler.jsonc)",` add:

```json
"Edit(./pnpm-workspace.yaml)",
```

In STATUS.md, after the step that lists the first five entries, add this, with only the approved ones:

```markdown
- [x] `pnpx`, `pn` and edits to `pnpm-workspace.yaml` are in the `ask` list too (user, 2026-12-26)
```

**Check:** `pnpm test:hooks` passes, with F4 if it is approved.

## Before the merge

- The approved steps are done, and questions 4 and 5 are answered.
- The last commit is green in CI.
