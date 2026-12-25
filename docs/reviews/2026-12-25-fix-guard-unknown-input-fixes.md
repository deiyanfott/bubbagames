# Fix list: calls the guard doesn't know (2026-12-25)

Triage of docs/reviews/2026-12-25-fix-guard-unknown-input.md (`fix/guard-unknown-input`, PR #62, at 68e2f69).
The user approved all of it on 2026-12-25, with yes to the three questions, and it is done.

There are 18 findings (3 medium, 15 low): 17 FIX NOW, 0 FIX LATER and 1 REJECT. The fixes are five steps, U1
to U5. The architect checked each claim by reading the code and ran nothing.

## Questions for the user

1. **May the tracking check for `package.json` read every text field, in this PR (sec #1)?** Recommended: yes.
   It is one line and can only block more. The approved ADR says the other checks stay as they are, so this
   needs a yes. The gap is on `main` too, so it could also wait for its own PR.
2. **After a rename, should the guard block a call that has both the old and the new name (code #1, sec #4)?**
   Recommended: yes. Nothing changes today. It becomes part of the ADR's steps for a future fix. The other
   choice is to check both values, which needs every check to run twice.
3. **May the rest of U1 to U5 go ahead?** Recommended: yes. It is tests, wording and a clean-up that changes
   no behaviour. The message text stays the same.

## Decisions

| Finding             | Severity         | Decision | Reason                                                                                 |
| ------------------- | ---------------- | -------- | -------------------------------------------------------------------------------------- |
| code #1, #2, sec #4 | medium, low, low | FIX NOW  | True. One safe order, in the rule file and the ADR (U3, U4). Question 2                |
| code #3             | low              | REJECT   | This version has no MultiEdit, and the message already names `new_string` of the edits |
| code #4             | low              | FIX NOW  | True. The fallbacks never apply, and would hide a mistake in the table (U2)            |
| code #5             | low              | FIX NOW  | True. Four places (U4)                                                                 |
| sec #1              | low              | FIX NOW  | True, by reading. `writtenText` alone would open a gap, see U2. Question 1             |
| sec #2              | low              | FIX NOW  | True. Older versions may ignore `onFailure` (U4)                                       |
| sec #3              | low              | FIX NOW  | True. Pasting the object over the file loses settings (U4)                             |
| sec #5              | low              | FIX NOW  | A line in the Limits (U4). Printing only `^\w+$` names would still show a short token  |
| tests #1, #2        | medium           | FIX NOW  | True. Four rows (U1)                                                                   |
| tests #3            | low              | FIX NOW  | True. The ADR makes the claim, and two cases prove it (U1)                             |
| tests #4            | low              | FIX NOW  | Eight short rows, and they catch the mistake the rule file warns about (U1)            |
| tests #5, #7, #8    | low              | FIX NOW  | True. Small changes to two tests (U1)                                                  |
| tests #6            | low              | FIX NOW  | Missing evidence, not a missing test. No file in the repo changes (U5)                 |

## Steps

Do them in this order. Every edit below leaves `guard.mjs` loadable on its own.

### U1. Tests

Owner: `test-writer`. File: `.claude/hooks/hooks.test.mjs`.

- **tests #1, #2:** new rows in `unknownCalls`, with the rest of each call valid:
  - MultiEdit with `edits: [{ new_string: ['x'] }]`, expecting `"new_string" of every edit`
  - Edit, Write and MultiEdit with `file_path: ''`, each expecting `"file_path"`
- **tests #3:** `runOutsideSandbox(command, value = true)` passes the value on. `node x.mjs` with `'false'` and
  with `1` is blocked with `REASON.outsideSandbox`.
- **tests #4:** a table `harmfulFields` with one call for each key such as `Edit.new_string`. The harm sits only
  in that field:

  | Keys                                                       | Harm                   | Reason      |
  | ---------------------------------------------------------- | ---------------------- | ----------- |
  | `Bash.command`                                             | `git push --force`     | `forcePush` |
  | `Read`, `Edit`, `Write` and `MultiEdit`, each `.file_path` | `/repo/.env`           | `secret`    |
  | `Edit.new_string`, `Write.content`, `MultiEdit.edits`      | An em dash (`EM_DASH`) | `dash`      |

  One test compares its keys with those built from `CHECKED_FIELDS`, and one test per row uses `assertBlocked`.
  Some repeat rows in `blocked`. That is the price for not missing a field.

- **tests #5:** the `unknownCalls` test also matches `/stashing the hooks won't help/` and
  `/User: ask the agent to try once more/`. A new test checks that ADR 0004 has the line
  `### When Claude Code changes a call`.
- **tests #7, #8:** the test on line 1110 becomes three:
  - "names at most ten fields and shows no value"
  - "stays short and on one line with odd field names"
  - "stays short and on one line with an odd tool name"

  In the last two, the name starts with `\u001b[31m`, and stderr has no `\u001b`.

- **sec #1, after a yes to question 1:** three rows in `blocked`, all on `/repo/package.json` with
  `REASON.tracking`:
  - An Edit with `content: ''` and `posthog-js` in `new_string`. It must fail on the guard as it is now.
  - An Edit with `content: ['posthog-js']` and a harmless `new_string`. It passes the test already.
  - A MultiEdit with `posthog-js` only in `old_string`. It passes the test already.

**Check:** `pnpm test:hooks`. Only the first sec #1 row fails, until U2.

### U2. The guard

Owner: main session. File: `.claude/hooks/guard.mjs`. Try both changes in a scratchpad copy first.

**sec #1, after a yes to question 1.** The two lines that build `text` and `hit` become:

```js
// All fields as JSON, so that one field can't hide another. JSON leaves the names in TRACKING as they are.
const hit = trackingIn(JSON.stringify([ti.content, ti.new_string, ti.edits]));
```

Don't use `writtenText(ti)` alone, as the report suggests. What each one sees:

| Text                                             | On `main` | `writtenText` | The new line |
| ------------------------------------------------ | --------- | ------------- | ------------ |
| `new_string` when `content` is there too         | no        | yes           | yes          |
| `old_string` and other fields inside `edits`     | yes       | **no**        | yes          |
| `edits` that isn't a list, on an Edit or a Write | yes       | **no**        | yes          |
| `content` that is a list, on an Edit             | yes       | **no**        | yes          |

The names in `TRACKING` have only letters, digits, `@`, `/` and `-`, which JSON doesn't escape. So the new line
finds all that the old one found.

**code #4.** Four separate edits, with no change in behaviour, because `unknownCall` has checked these fields:

```js
const tool = input.tool_name;
const ti = input.tool_input;
const p = ti.file_path;
const cmd = ti.command;
```

**Check:** the load check in `.claude/rules/claude-hooks.md` after each edit, then `pnpm test:hooks` with no failure.

### U3. The order for a renamed field

Owner: main session. Covers code #1, #2 and sec #4. Only text changes.

The order is `guard.mjs` first, then the table:

1. `guard.mjs` reads both names, the old one first. The session still sends the old name, and the table still
   demands it, so every call is checked as before.
2. The table accepts exactly one of the two names. The old name still works, so the session isn't blocked. The
   new name is checked, because `guard.mjs` already reads it.

A call with both names is blocked, whatever their values, `null` included. Between the two edits it is checked by its old
name, as today. The new name first (`ti.cmd ?? ti.command`) would leave a gap there.

**`.claude/rules/claude-hooks.md`,** the bullet "When Claude Code renames a field" becomes:

```markdown
- When Claude Code renames a field, accept the old and the new name, in this order. First `guard.mjs` reads
  both, the old one first (`ti.command ?? ti.cmd`). Then the table in `tool-input.mjs` accepts either one,
  and a call that has both is blocked. The other order lets calls pass unchecked, and dropping the old name
  blocks the session that makes the change (ADR 0004, amendment on calls the guard doesn't know).
```

**`.claude/hooks/tool-input.mjs`,** the comment above `CHECKED_FIELDS` becomes:

```js
/**
 * The fields that guard.mjs reads, by tool. When Claude Code renames one, follow the order in
 * .claude/rules/claude-hooks.md. Changing only this file would let calls pass unchecked.
 */
```

If the answer to question 2 is no, "and a call that has both is blocked" becomes "and `guard.mjs` checks every name
that is present", here and in U4.

**Check:** the load check, `pnpm test:hooks` and `pnpm format:check`.

### U4. ADR 0004

Owner: `architect`. File: `docs/decisions/0004-agent-workflow.md`, only the amendment on calls the guard doesn't
know.

**The rule (code #5).** The bullet on empty input becomes:

```markdown
- **Input that is empty, only spaces or `null`** gets the message below. Before this, the last two crashed the
  guard and were blocked with the advice to stash the hooks, which wouldn't have helped. Text that isn't JSON
  still counts as a broken guard.
```

**Where it goes (sec #1, after a yes to question 1).** The last sentence becomes:

```markdown
One other check changes: the one for tracking SDKs in `package.json` now reads every text field. Before, an
extra `content` on an Edit hid its `new_string`. So the change can only block more.
```

**When Claude Code changes a call.** Steps 2 and 3 (sec #2, #4, code #1, #2) become:

```markdown
2. Go back to the last version that worked (below), but not older than 2.1.295. Before that, a guard that
   hangs may let the call through (`onFailure`). Start a new session there. The guard then works in full, and
   the agent can make the fix as a normal PR.
3. The fix accepts the old and the new name. First `guard.mjs` reads both, the old one first. Then
   `tool-input.mjs` accepts either one, and a call that has both is blocked, because the guard would check only
   one of them. The table holds one name per field today, so its check has to change too. Try that file in a
   scratchpad copy, then replace it in one edit. The other order would let calls pass unchecked again.
```

The paragraph before the JSON (sec #3) becomes:

```markdown
For step 2, the user first stops automatic updates, or the new version comes back. Put `DISABLE_AUTOUPDATER`
into `env` in `~/.claude/settings.json`, and add `env` if it isn't there. Keep everything else in the file. This
stops updates in every project, security fixes too, so take it out again in step 4:
```

**Changing the hooks safely (code #5).** The first paragraph becomes:

```markdown
The load check in `.claude/rules/claude-hooks.md` can't use `{}` any more. It is now the following, which must
exit with 0:
```

The last paragraph becomes:

```markdown
The rule file also says that an agent stops at the new message, and in which order a renamed field changes in
both files. `tool-input.mjs` was added first and used from `guard.mjs` in a second edit, after trying both in a
scratchpad copy. A mistake in the table would block the session that makes it.
```

**How this will be tested (code #5, tests #4).** The heading becomes `### How this check is tested`, because
`How this is tested` is taken. A new bullet goes before "Deliberate breaks":

```markdown
- **A harmful example for each tool and field in the table,** blocked by its own rule. A field that is only in
  the table, and not checked in `guard.mjs`, fails here.
```

"(read, not run), so none should need a change" becomes "so none needed a change".

**Limits of this check (sec #5).** A new bullet at the end:

```markdown
- The message shows field and tool names, cut to 40 characters. If a broken call had a secret or a sentence
  where a name belongs, a short piece of it would show.
```

**Check:** `pnpm format:check`, and a read against the rule file from U3.

### U5. Deliberate breaks and STATUS

Owner: main session. Covers tests #6.

- The script in the scratchpad stops unless the unbroken copy has 0 failures and more than 0 passes.
- Each of these breaks must fail a test in a scratchpad copy:
  - Take out the Edit, the Write and the MultiEdit row of the table, one at a time.
  - `isEditList` accepts any `new_string` that isn't `undefined`.
  - `mayBeEmpty('file_path')` for Edit, Write and MultiEdit, one at a time.
  - `ti.dangerouslyDisableSandbox === true` in `guard.mjs`.
  - `printable` replaces only `\n`.
  - Take `MultiEdit` out of the `if` in `guard.mjs`.
  - The old tracking line, and `writtenText(ti)` in its place (after a yes to question 1).
- In `docs/STATUS.md`, tick the `/review` item and link this file.

**Before the merge:** `pnpm test:hooks`, `pnpm lint`, `pnpm format:check`, one real call each of Read, Edit, Write
and Bash after U2, and green CI.
