# Fix list: skip CI on description edits (2026-12-21)

Triage of the review of `ci/skip-ci-on-description-edits`. Design: ADR 0011, amendment
2026-12-21, whose build brief this triage updates.

3 FIX NOW (S1 and S2 for game-dev, S3 done by the architect in this triage), 1 FIX LATER,
1 REJECT. Code and security CONCERNS. No privacy or security FAIL.

Finding ids refer to the review: code #n, security #n. Duplicates are merged: the stateless
guard (code #1, security #1), `always()` (code #2, security #3) and the doc claims (code #6,
security #2).

## Questions for the user

None for this PR. CODEOWNERS for `.github/` (security #5) joins the open ruleset question in
`docs/STATUS.md`, because a code-owner review rule is only enforced by a ruleset.

## FIX NOW

### S1. Stateful base-change guard in `pr-title.yml` (code #1, #2, #4, #5, security #1, #3, #4)

- Status: done in 5069238. The PR-event acceptance checks run once the PR is open.
- Owner: game-dev
- Files: `.github/workflows/pr-title.yml` (on the ask list, so the user approves the edit)
- Fix: write the file as in the updated build brief (ADR 0011, amendment 2026-12-21):
  - `permissions` gains `actions: read`.
  - The header comment, the job comment and the step comments come from the brief.
  - The guard step is named `CI has run against the current base` and uses
    `if: ${{ !cancelled() }}`.
  - On any event but `edited` the guard passes, because that event starts CI itself. On `edited`
    it asks the Actions API (`gh api`, preinstalled, no third-party action) for the newest `CI`
    run with `event=pull_request` and the PR's head SHA, and fails unless its `display_title` is
    exactly `CI, base <current base ref>`. No run, or an API error, fails the step.
  - security #4: the title step prints the title with `printf 'Got: %q\n' "$TITLE"`, so it stays
    one line behind the `Got:` prefix and the runner can't read it as a workflow command.
- Check: `actionlint` (or `pnpm lint` if it covers workflows) is clean. The acceptance checks in
  the brief, including the new check 5 (retarget, then edit the description, and `pr-title`
  stays red), pass on this PR with run links in the description.

### S2. `ci.yml` names its base and explains the triggers (code #3)

- Status: done in 5069238. The run title check needs the PR's `CI` run and the push to `main`.
- Owner: game-dev
- Files: `.github/workflows/ci.yml` (on the ask list)
- Fix: add `run-name: "CI, base ${{ github.base_ref || github.ref_name }}"` with the brief's
  comment, so every run records the base it started against. Replace the comment above `on:`
  with the brief's text (edits go to `pr-title.yml`, and why, with the amendment link).
- Check: the `CI` run on this PR is titled `CI, base main` in the Actions list. The push to
  `main` after the merge is titled `CI, base main` too.

### S3. ADR 0011 amendment, deployment.md and STATUS (code #6, security #2, security #5)

- Owner: architect (done in this triage)
- Files: `docs/decisions/0011-parallel-ci-tests.md`, `docs/spec/deployment.md`, `docs/STATUS.md`
- Done:
  - The amendment records the stateful guard (see Decisions), its new permission, the `run-name`
    marker and the brief's new YAML, and adds acceptance check 5.
  - deployment.md says the guard compares the newest `CI` run's base on every edit, so a later
    edit can't turn it green.
  - STATUS: the ruleset question gains CODEOWNERS for `.github/`, and the `edited` TODO points
    to this fix list.
- Check: `/spec-sync` before the merge finds no drift between the brief, deployment.md and the
  two workflows.

## Decisions

- code #1, security #1 (stateless guard): make it stateful, option (a). The user accepted the
  manual step on the promise that `pr-title` stays red until CI has rerun for the new base.
  Option (b) would keep the manual step and drop the promise, so it is not the trade-off the user
  agreed to. Option (a) costs one read-only permission and about ten lines of shell.
  - The guard compares the base **ref**, not the SHA. The base SHA moves whenever `main` gets a
    commit, and CI isn't rerun for that today, so a SHA match would fail every edit after any
    merge.
  - The base comes from CI's own `run-name`, not from the run's `pull_requests[]`. That array is
    empty for runs from fork PRs (known GitHub API behaviour, not tried here). `run-name` is evaluated once when the run starts and is the
    repo's own branch name, so it is fixed and trusted.
  - `actions: read` works with the read-only token that fork PRs get on `pull_request`, and the
    runs of a public repo are readable anyway.
  - Only `edited` queries. `opened`, `synchronize` and `reopened` start a CI run themselves, and
    querying then would race CI's run creation.
  - Concurrency: a newer edit cancelling an older `pr-title` run is now harmless, because the
    newer run does the same lookup. A CI run still in progress for the new base passes the guard,
    and CI's own checks report its result.
  - Accepted limit: two open PRs with the same head commit share CI runs in the lookup. Rare, and
    the worst case is a red guard that a push clears.
- security #4 (title echo): fix now. It is one line in a file S1 rewrites anyway.

## FIX LATER (added to docs/STATUS.md)

| Id          | Finding                                                      | Where it goes                                  |
| ----------- | ------------------------------------------------------------ | ---------------------------------------------- |
| security #5 | Fork PRs run their own workflow files. CODEOWNERS `.github/` | With the ruleset, which is the user's decision |

## REJECT

- Option (b) for code #1 and security #1: weaker than what the user accepted (see Decisions).
