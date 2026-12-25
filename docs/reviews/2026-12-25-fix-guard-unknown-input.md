# Review: calls the guard doesn't know (PR #62)

Branch `fix/guard-unknown-input` at 68e2f69 against `main` at 574f7d3, reviewed on 2026-12-25.

| Lens     | Verdict  | Critical | High | Medium | Low |
| -------- | -------- | -------- | ---- | ------ | --- |
| Code     | CONCERNS | 0        | 0    | 1      | 4   |
| Security | PASS     | 0        | 0    | 0      | 5   |
| Tests    | CONCERNS | 0        | 0    | 2      | 6   |

**Overall: CONCERNS.** Skipped: performance and privacy, because nothing in the game or its data changes,
and `pen-tester` (user, 2026-12-25).

Test data: `pnpm test:hooks` at 68e2f69 ran 747 tests, 746 passed, 0 failed, 1 was skipped because the
sandbox refuses its folder.

The reports are unchanged, apart from heading levels and paths, which are relative to the repo.

## Code

### Verdict: CONCERNS

The code is correct and matches the amendment. The one medium finding is an instruction in the rule file. I read the code and docs only. I did not run the tests, and I did not check the setup page or the 16,700-call figure.

### Findings

| #   | Severity | File:line                                                            | Issue                                                                                                                                                                                                                                                                                                                                                                                                           | Suggested direction                                                                                                                                          |
| --- | -------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium   | .claude/rules/claude-hooks.md:18 and .claude/hooks/tool-input.mjs:14 | The rule says to "change" a renamed field in both files, and the comment says a new name "goes here". ADR 0004:598 says the fix must accept the old **and** the new name. The fix is made in a session on the old Claude Code version. Replacing the name in `tool-input.mjs` there blocks every call of that tool at once, including possibly the edit that would undo it. Neither place gives the safe order. | Say "accept the old and the new name". Give the order: `guard.mjs` first, then `tool-input.mjs`. That way no single edit leaves a gap or blocks the session. |
| 2   | low      | .claude/hooks/tool-input.mjs:17-29, 51                               | Each table entry holds one field name, so it can't express "old or new name", which the ADR's recovery step needs. The person making the fix has to change the check's structure as well as the table.                                                                                                                                                                                                          | No need to build it now. Add a line to the ADR step saying the table needs support for two names, or accept this knowingly.                                  |
| 3   | low      | .claude/hooks/tool-input.mjs:53                                      | If `new_string` inside a MultiEdit edit is renamed, the message lists only the top-level fields (`file_path, edits`). The new name, which the user needs, isn't shown.                                                                                                                                                                                                                                          | List the keys of the first bad edit, or accept it, since the current version doesn't have MultiEdit.                                                         |
| 4   | low      | .claude/hooks/guard.mjs:33-34, 296, 317                              | After `unknownCall`, the fallbacks `?? ''`, `?? {}` and `String(...)` on `tool_name`, `tool_input`, `file_path` and `command` can never apply. They suggest that missing fields still get through.                                                                                                                                                                                                              | Remove them, or leave them as a second layer and say so in a short comment.                                                                                  |
| 5   | low      | docs/decisions/0004-agent-workflow.md:565, 629, 640, 659             | Some wording will be out of date at merge: "crash the guard today", "works on `main` too", "How this will be tested" and "(read, not run)". STATUS already says the tests ran.                                                                                                                                                                                                                                  | Use the past or present tense, such as "crashed the guard before this" and "How this is tested", as the previous amendment does.                             |

**Field coverage:** `guard.mjs` reads `tool_name`, `command`, `file_path`, `content`, `new_string`, `edits[].new_string` and `dangerouslyDisableSandbox`. All are checked except the last, which the ADR leaves out on purpose and lists under its limits.

**Other checks:**

- The `Map` lookup is safe for names such as `constructor`.
- The message matches the ADR text.
- The table and the settings matcher name the same tools.
- The ADR's claims about `trim-output.mjs` and `format.mjs` hold. `stop-checks.mjs` and `reviewer-format.mjs` have no match for `tool_input` or `tool_name`.
- The review file linked from STATUS exists.

### Notes for architect

Fix #1 before the merge. It is a wording change in two places, and it matters most when a rename has already happened. #2 to #5 are optional.

## Security

### Verdict: PASS

No critical, high or medium findings. I read the code and didn't run it (I have no Bash), so the test results and the "16,700 real calls" figure are not verified.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                        | Issue                                                                                                                                                                                                                                                                                              | Why it matters                                                                                                                                                                                                  |
| --- | ----------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | .claude/hooks/guard.mjs:307 (with .claude/hooks/tool-input.mjs:20)               | The `package.json` check reads `ti.content ?? ti.new_string`. For an Edit, `content` comes first, but the table doesn't check it and extra fields never block. An Edit with `content: ''` and a tracking SDK in `new_string` passes the SDK check. `main` does the same.                           | This is the one place where a field the guard reads has no check for that tool. Whether Claude Code drops or refuses an extra `content` on Edit wasn't checked. Using `writtenText(ti)` here would close it.    |
| 2   | low                                 | docs/decisions/0004-agent-workflow.md, "When Claude Code changes a call", step 2 | "The guard then works in full" has no lower version limit. `onFailure` needs 2.1.295 (same file, line 384), and without it a hanging guard lets the call through after 30 seconds (lines 520 to 521).                                                                                              | A user who goes back too far loses the timeout protection without being told. Add "not older than 2.1.295".                                                                                                     |
| 3   | low                                 | Same section, the `DISABLE_AUTOUPDATER` step                                     | The setting is in the user's own settings, so it stops automatic updates for every project until step 4. The ADR doesn't say that this also holds back security fixes. "Add this to" is followed by a whole JSON object, so pasting it over an existing file would drop the user's other settings. | If step 4 is forgotten, Claude Code stays on an old version. Say that it affects all projects, and to merge the `env` key into the existing file.                                                               |
| 4   | low                                 | Same section, step 3, and .claude/hooks/tool-input.mjs:14                        | The fix "accepts the old and the new name", but nothing says what happens when a call has both. A fix like `ti.command ?? ti.cmd` checks only the old name, and the new one could hold the command that runs.                                                                                      | A future fix that follows these steps could reopen the gap. Tell the builder to check every name that is present, or block a call that has both.                                                                |
| 5   | low                                 | .claude/hooks/tool-input.mjs:35, 48 and 53                                       | `printable` keeps up to 40 characters of letters, digits, `_`, `.`, `:` and `-` from the tool name and from up to ten field names. No value is printed. But if a malformed call puts text in a key, a short token would show in full, and words stay readable (`Ask?the?user?to`).                 | The leak and misleading-text risk is small: one line, short, inside brackets, and only from names. The ADR covers values but not this. One line under Limits is enough, or print only names that match `^\w+$`. |

### Notes for architect

Fix #2 and #4 in the ADR before the merge, since both are one-line changes to steps the user will follow under pressure. #1 is older than this PR and can go in here or later.

What I checked, by reading:

- **Unchecked calls:** I found none apart from #1. A missing, `null`, list or wrongly typed `tool_input` is blocked, and so are string or `null` edits. `constructor` and `__proto__` don't get through, because the table is a `Map` and `JSON.parse` makes `__proto__` an ordinary key.
- **Compared with `main`:** no harmful call passes that `main` blocks. The new check runs first and only adds blocks. The one difference is that `.trim()` also removes a leading byte order mark. `main` crashes on that input and blocks it. Now the call is parsed and gets every check.
- **Fields read:** apart from #1, only `dangerouslyDisableSandbox` has no check. The ADR gives the reason and states the limit honestly, including the effect on `trim-output.mjs`.
- **Limits:** the other limits match the code. Tools outside the matcher are covered by the earlier amendment (line 518).
- **Going back to an older version:** `curl ... | bash` runs a remote script with the user's rights. It uses HTTPS and the address the ADR attributes to the official setup page, and the ADR says it wasn't tried. I didn't check the page. The guard blocks agents from running it (guard.mjs:363), so only the user can. I consider it acceptable with #2 and #3 added.
- **Other areas:** the diff adds no dependencies, secrets, workflow changes, Cloudflare changes or game code.

## Tests

### Verdict: CONCERNS

No FAIL condition applies, and nothing here is high or critical. The new rule is well tested. Every bullet of the ADR's test plan has a matching case, except that three of its "each table row" breaks weren't tried (row 6). I read the code and tests but ran nothing. The mistakes below that "go unnoticed" come from reading, not from trying them.

### Findings

| #   | Severity | File:line                                                                         | Gap                                                                                                                                                                                                                                                                                                                                                                                                                | Test that should exist                                                                                                                                           |
| --- | -------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | .claude/hooks/hooks.test.mjs:1047                                                 | The type of `new_string` inside a MultiEdit edit isn't tested. The cases only have it missing, or the whole edit `null`. If `isEditList` changed to `edit?.new_string !== undefined`, all tests would pass. A list as `new_string` would then skip the dash check, because `writtenText` drops anything that isn't text. The "any type is text" mistake was caught only because it changed the shared `isText`.    | Blocked: `edits: [{ new_string: ['x'] }]`                                                                                                                        |
| 2   | medium   | hooks.test.mjs:1024, 1030, 1035                                                   | The ADR says `file_path` may not be empty for Edit, Write and MultiEdit, but only Read is tested with an empty path. The others are tested only with the path missing. Changing `filled('file_path')` to `mayBeEmpty('file_path')` for any of the three goes unnoticed.                                                                                                                                            | Blocked: Edit, Write and MultiEdit with `file_path: ''`, and the rest of the call valid                                                                          |
| 3   | low      | hooks.test.mjs:1192 (existing), docs/decisions/0004-agent-workflow.md, "The rule" | The amendment says any `dangerouslyDisableSandbox` value except an empty one, `0` or `false` counts as outside the sandbox, "also the text `"false"`". The tests use only `true` and `false`. Changing the check to `=== true` goes unnoticed and skips the short list.                                                                                                                                            | `node x.mjs` with the value `"false"` and with `1` is blocked with the outside-sandbox message                                                                   |
| 4   | low      | hooks.test.mjs:1106                                                               | The matcher test compares the settings with the table, but nothing links the table to the checks in `guard.mjs`. A tool added to the matcher and the table, but not to the `if` in `guard.mjs`, passes unchecked with green tests. The same goes for a new field name accepted only in the table, which is the mistake the rule file warns about. Today's five tools do have harmful examples in `blocked`.        | A harmful example for each tool and field, with a check that its keys equal those of `CHECKED_FIELDS`, each blocked by its own rule and not the unknown-call one |
| 5   | low      | hooks.test.mjs:1056                                                               | The way out for the user isn't checked. The tests check the "Agent: stop" part, but not "stashing the hooks won't help", "try once more" or the ADR heading. Renaming that heading would leave the message pointing nowhere.                                                                                                                                                                                       | Assert the `User:` part, and that ADR 0004 has the heading `When Claude Code changes a call`                                                                     |
| 6   | low      | <scratchpad>/try-unknown.mjs:97, docs/STATUS.md (this phase)                      | The ADR plans to take out each table row. The script removes only the Bash and Read rows. From reading, removing the Edit, Write or MultiEdit row would fail the "allows" cases and the matcher test, so this is a gap in the evidence, not in the tests. The script also prints the unbroken copy's result but doesn't stop when it fails, so a test that already failed would make every mistake look "noticed". | Try the three missing rows, and stop unless the unbroken copy has 0 failures and more than 0 passes                                                              |
| 7   | low      | hooks.test.mjs:1110                                                               | Cleaning of names is checked only for line breaks. Replacing only `\n` instead of everything outside `[\w.:-]` goes unnoticed, so terminal control characters could get through.                                                                                                                                                                                                                                   | Add `\u001b[31m` to a field name and to the tool name, and assert that the message has no `\u001b`                                                               |
| 8   | low      | hooks.test.mjs:1110                                                               | One test checks four behaviours (names shown, values hidden, one line, length) for two calls. testing.md asks for one behaviour per test, and a failure wouldn't say which one broke.                                                                                                                                                                                                                              | Split it: "shows no value", and "stays short and on one line" for a field name and for a tool name                                                               |

**Coverage:** no file that Vitest counts changed. `vitest.config.ts` isn't in the diff, so `coverage.exclude` didn't grow, and all thresholds are still 100%. I was given no coverage percentages and ran none. Hooks aren't counted, so `pnpm test:hooks` is their only check, and CI runs it (`.github/workflows/ci.yml:47`).

**What holds up:**

- The 27 blocked cases run through the real settings line and check the exit code, the named problem and the absence of "The guard is broken". A crash can't pass for a proper block.
- They failed on the old guard, according to the test data.
- Names describe behaviour, and there are no fixed waits.
- No journey is needed, because the game doesn't change.

### Notes for architect

Do 1 and 2 first: four table rows that close real gaps in the rule. Row 3 is one or two more cases for a claim the ADR already makes. The rest can wait, though 4 pays off the next time a field or tool is added.
