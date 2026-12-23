#!/usr/bin/env bash
# Decides whether CI's journeys need to run. Called by the `changes` job in
# .github/workflows/ci.yml. Anything it can't work out counts as code, so it fails toward running
# the journeys. See docs/decisions/0011-parallel-ci-tests.md.
#
# Reads only environment variables, git (run in the checkout) and gh, so a test can stub gh on PATH.
#
# Inputs (environment):
#   EVENT        github.event_name ("pull_request" or "push")
#   ACTION       github.event.action
#   PR_BASE      github.event.pull_request.base.sha
#   PR_HEAD      github.event.pull_request.head.sha
#   BEFORE       github.event.before
#   AFTER        github.event.after
#   PUSH_BEFORE  github.event.before (push events)
#   PUSH_AFTER   github.sha (push events)
#   HEAD_REPO    github.event.pull_request.head.repo.full_name
#   REPO         github.repository
#   GH_TOKEN     token for gh
#   GITHUB_OUTPUT  file the outputs are appended to
#
# Outputs (appended to $GITHUB_OUTPUT):
#   code      "true" or "false"
#   reason    "whole-pr" or "incremental", only when code=false
#   run_url   the earlier run that proves the same code passed, only when reason=incremental
#   base_tip  the merge commit's first parent, only for a well-formed pull request merge commit
set -e

# SHA-1 (40) or SHA-256 (64) hex: this repository uses SHA-256 object names.
HEX='^([0-9a-f]{40}|[0-9a-f]{64})$'
REPO_NAME='^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$'

# Both diffs use --no-renames, so a moved file lists its old path too, and moving code into docs/
# counts as code.
#
# The one list of files that can't change how the game plays. Reads names on stdin and prints the
# ones that are not on the list.
code_files() {
  grep -vE '^(docs/|\.claude/|docker/)|\.md$|^LICENSE$|^\.dockerignore$' || true
}

# Succeeds only when this push changed docs alone and an earlier run proves the same code on the
# same base passed the journeys. Prints why when it fails. Any error returns 1, which keeps
# code=true. Explicit `|| return 1` because -e is off inside an `if`.
incremental() {
  local id url run_repo conclusion inc_files names runs merges tip="$BASE_TIP"
  [ "$EVENT" = "pull_request" ] && [ "$ACTION" = "synchronize" ] || { echo "Not a push to a PR, so no incremental check."; return 1; }
  [[ "$BEFORE" =~ $HEX && "$AFTER" =~ $HEX && "$tip" =~ $HEX ]] || { echo "Incremental check: a SHA is missing or malformed."; return 1; }
  ! [[ "$BEFORE" =~ ^0+$ ]] || { echo "Incremental check: before is all zeros."; return 1; }
  [[ "$HEAD_REPO" =~ $REPO_NAME ]] || { echo "Incremental check: the head repository is missing or malformed."; return 1; }
  git merge-base --is-ancestor "$BEFORE" "$AFTER" || { echo "Incremental check: $BEFORE is not an ancestor of the new head (force-push or missing history)."; return 1; }
  merges=$(git rev-list --merges "$BEFORE..$AFTER") || { echo "Incremental check: could not list merges."; return 1; }
  [ -z "$merges" ] || { echo "Incremental check: the push contains a merge commit."; return 1; }
  inc_files=$(git diff --no-renames --name-only "$BEFORE" "$AFTER") || { echo "Incremental check: could not diff the push."; return 1; }
  [ "$(printf '%s\n' "$inc_files" | code_files | grep -c . || true)" -eq 0 ] || { echo "Incremental check: the push changes more than docs."; return 1; }

  runs=$(gh api "repos/$REPO/actions/workflows/ci.yml/runs?event=pull_request&head_sha=$BEFORE&status=success&per_page=20" \
    --jq '.workflow_runs[] | "\(.id)\t\(.html_url)\t\(.head_repository.full_name)"') || { echo "Incremental check: could not list earlier runs."; return 1; }
  while IFS=$'\t' read -r id url run_repo; do
    [[ "$id" =~ ^[0-9]+$ ]] || continue
    # A run from a fork carries the same SHA but not necessarily the same code history.
    [ "$run_repo" = "$HEAD_REPO" ] || continue
    conclusion=$(gh api "repos/$REPO/actions/runs/$id/jobs?per_page=100" \
      --jq '.jobs[] | select(.name == "e2e") | .conclusion') || continue
    [ "$conclusion" = "success" ] || continue
    names=$(gh api "repos/$REPO/actions/runs/$id/artifacts?per_page=100" --jq '.artifacts[].name') || continue
    if printf '%s\n' "$names" | grep -qxF "ci-base-$tip"; then
      echo "run_url=$url" >> "$GITHUB_OUTPUT"
      return 0
    fi
  done <<< "$runs"
  echo "Incremental check: no earlier green run with e2e passed for $BEFORE on base tip $tip."
  return 1
}

# On a pull request, checkout gives the test merge commit of the PR head and the base tip. Its
# first parent is the base the journeys test. The event's base SHA is not used: GitHub leaves it
# stale when the base branch moves. Any doubt leaves BASE_TIP empty, and the incremental check then
# fails toward running the journeys.
BASE_TIP=""
if [ "$EVENT" = "pull_request" ]; then
  if tip=$(git rev-parse --verify -q "HEAD^1^{commit}") \
    && second=$(git rev-parse --verify -q "HEAD^2^{commit}") \
    && [ "$second" = "$PR_HEAD" ] \
    && ! git rev-parse --verify -q "HEAD^3^{commit}" > /dev/null \
    && [[ "$tip" =~ $HEX ]]; then
    BASE_TIP="$tip"
    echo "base_tip=$tip" >> "$GITHUB_OUTPUT"
  else
    echo "The merge commit does not have the expected parents, so there is no base tip."
  fi
fi

if [ "$EVENT" = "pull_request" ]; then
  base="$PR_BASE" head="$PR_HEAD" range="..."
else
  base="$PUSH_BEFORE" head="$PUSH_AFTER" range=".."
fi
if [ -z "$base" ] || [[ "$base" =~ ^0+$ ]] \
  || ! files=$(git diff --no-renames --name-only "$base$range$head"); then
  echo "Could not list the changed files, so the journeys run."
  echo "code=true" >> "$GITHUB_OUTPUT"
  exit 0
fi
# The prefix stops a line from starting with "::", as a workflow command such as "::error::" does.
printf '%s\n' "$files" | sed 's/^/- /'
code=$(printf '%s\n' "$files" | code_files | grep -c . || true)
if [ "$code" -eq 0 ]; then
  echo "Only docs or Claude config changed, so the journeys are skipped."
  echo "code=false" >> "$GITHUB_OUTPUT"
  echo "reason=whole-pr" >> "$GITHUB_OUTPUT"
elif incremental; then
  echo "Only docs changed since $BEFORE, which passed the journeys on the same base tip, so they are skipped."
  echo "code=false" >> "$GITHUB_OUTPUT"
  echo "reason=incremental" >> "$GITHUB_OUTPUT"
else
  echo "code=true" >> "$GITHUB_OUTPUT"
fi
