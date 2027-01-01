# Fix list: fixed versions of two tool packages (2027-01-01)

Triage of `docs/reviews/2027-01-01-build-audit-fixes.md` (branch `build/audit-fixes`, PR #93, reviewed at d860110).

**Approved by the user on 2027-01-01:** F1 to F3.

Five low findings: 5 fix now, 0 later, 0 rejected. No privacy or security FAIL.

## Question for the user

1. May F1 to F3 go ahead? Recommendation: yes. F1 needs you to run `pnpm install`. F2 and F3 only change text.

## Decisions

| Finding                                   | Severity | Decision    | Reason                                                                                                    |
| ----------------------------------------- | -------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| security #1: no `miniflare` version limit | low      | FIX NOW, F1 | The problem is real, but the limit goes on `ws`. See below                                                |
| test #1: no `ws` version limit            | low      | FIX NOW, F1 | Same problem. Its key stops when `miniflare` asks for another `ws`, so it can't hold back a later version |
| test #2: "the audit would show that"      | low      | FIX NOW, F2 | CI fails only on high and critical faults. F2 rewrites that point anyway                                  |
| code #1: "the last amendment below"       | low      | FIX NOW, F2 | This PR made the line wrong                                                                               |
| code #2: both packages seem to block PRs  | low      | FIX NOW, F3 | Only the high faults in `ws` did                                                                          |

**Why the limit goes on `ws`:** `miniflare@5.20261217.1>ws` stops at any `miniflare` update. If the new one still asks
for `ws` 8.23.1, the audit blocks every PR again, the Dependabot PR included. `miniflare>ws@8.23.1` should stay until
`miniflare` asks for something else. pnpm's docs allow a limit there, but only an example suggests that it is matched
against the version the parent asks for. F1 tests that first.

## Steps

### F1. Limit the override to `ws` 8.23.1 (main session, the user runs `pnpm install`)

Files: `pnpm-workspace.yaml`, and `pnpm-lock.yaml` through pnpm only.

1. Test the limit with a version that `miniflare` doesn't ask for. Set the key to `'miniflare>ws@8.23.0'` for now. The
   user runs `pnpm install --lockfile-only`, which changes the lockfile and installs nothing. The lockfile must now
   hold `ws@8.23.1`. If it still holds `ws@8.23.4`, the limit is ignored: put both files back as they were and ask
   `architect` again before F2 and F3.
2. Replace the comment and the rule with:

   ```yaml
   # miniflare comes with wrangler and asks for exactly ws 8.23.1, which has four known high severity
   # faults. 8.23.4 fixes them. The rule stops applying when miniflare asks for another version.
   # Remove it then (ADR 0005).
   overrides:
     'miniflare>ws@8.23.1': 8.23.4
   ```

3. The user runs `pnpm install`.

**Check:** `pnpm-lock.yaml` holds `ws@8.23.4` and no `ws@8.23.1`. Against d860110, only the key in its `overrides` block
differs. `pnpm audit` finds nothing. `pnpm install --frozen-lockfile` passes in CI.

### F2. Correct ADR 0005 (main session, after F1)

File: `docs/decisions/0005-pnpm-and-strict-tooling.md`.

1. Under Decision, the end of the first point becomes:

   > It was 10.28 at first and is 12.31.0 since the amendment on pnpm 12 below.

2. In the amendment of 2027-01-01, "The rule covers `miniflare` only." becomes:

   > The rule, `miniflare>ws@8.23.1`, covers only `miniflare`, and only while it asks for 8.23.1.

3. New point after "Not chosen":

   > - **Other keys not chosen:** `miniflare>ws` would also hold back a later `ws` that a new `miniflare` asks for.
   >   `miniflare@5.20261217.1>ws` would stop at any `miniflare` update, even one that still asks for 8.23.1.

4. The last point becomes:

   > - **Remove the override** when a `wrangler` update brings a `miniflare` that asks for another `ws`. The rule does
   >   nothing from then on, but stays in the file. Until then `ws` stays at 8.23.4. If a new fault is found in it, CI
   >   fails only if that fault is high or critical.

**Check:** `pnpm format:check` passes, and the key in the ADR is the one in `pnpm-workspace.yaml`.

### F3. Correct `docs/STATUS.md` (main session, after F1)

1. The open item on `wrangler` becomes:

   ```md
   - [ ] When `wrangler` is updated, check which `ws` its `miniflare` asks for. If it isn't 8.23.1, remove the
         override in `pnpm-workspace.yaml`, which does nothing by then (ADR 0005, amendment of 2027-01-01).
   ```

2. The text under "Fixed versions of two tool packages" becomes:

   ```md
   Four high faults in `ws` made the audit block every PR. `minimatch` had moderate ones and was updated along with it.
   Both come with development tools, not the game (ADR 0005, amendment of 2027-01-01).
   ```

**Check:** `pnpm format:check` passes.

## Before the merge

- [x] The user approves F1 to F3.
- [x] F1 to F3 are done, their checks pass, and they go up in one push with the review and this list.
- [ ] `/spec-sync` finds no drift.
- [ ] CI is green on the last commit, with the audit and the frozen install.

No second review: the fixes are one key, which F1 checks, and text.
