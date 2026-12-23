#!/usr/bin/env bash
# Checks that the weighted shards run every journey exactly once. Run as `pnpm check:shards`, which
# the `check` job does. Playwright's shard weights are not in its docs, so a version bump could
# change what they do. See docs/decisions/0011-parallel-ci-tests.md.
#
# It only lists tests (--list), so no web server or browser starts. The shard total and the weights
# come from the workflow, so they can't drift from what CI runs.
#
# Input (environment):
#   CI_WORKFLOW  the workflow file. Default: .github/workflows/ci.yml, from the current folder.
set -euo pipefail

workflow="${CI_WORKFLOW:-.github/workflows/ci.yml}"

fail() {
  echo "check:shards: $1"
  exit 1
}

total=$(sed -n 's/^ *shardTotal: \[\([0-9]*\)\] *$/\1/p' "$workflow")
weights=$(sed -n "s/^ *PWTEST_SHARD_WEIGHTS: '\([0-9:]*\)' *\$/\1/p" "$workflow")
# Two matches leave a newline in the value, so they fail here as a missing one does.
[[ "$total" =~ ^[1-9][0-9]*$ ]] || fail "no single shardTotal in $workflow"
[[ "$weights" =~ ^[0-9]+(:[0-9]+)*$ ]] || fail "no single PWTEST_SHARD_WEIGHTS in $workflow"

# A template, because macOS ignores TMPDIR without one.
dir=$(mktemp -d "${TMPDIR:-/tmp}/check-shards.XXXXXX")
trap 'rm -rf "$dir"' EXIT

# Writes one line for each test to the file $1. The other arguments go to Playwright. Duplicates
# are kept, so a test in two shards shows up.
list() {
  local out="$1"
  shift
  if ! pnpm exec playwright test --list --reporter=list "$@" > "$dir/output"; then
    sed 's/^/- /' "$dir/output"
    fail "listing the tests failed"
  fi
  # grep exits 1 when nothing matches. An empty list is judged below.
  grep -E '^ +\[[^]]+\] ' "$dir/output" > "$out" || true
}

list "$dir/full"
[ -s "$dir/full" ] || fail "the full list names no test"
LC_ALL=C sort "$dir/full" > "$dir/expected"

: > "$dir/shards"
shard=1
while [ "$shard" -le "$total" ]; do
  PWTEST_SHARD_WEIGHTS="$weights" list "$dir/shard" --shard="$shard/$total"
  echo "Shard $shard of $total: $(grep -c . "$dir/shard" || true) tests"
  cat "$dir/shard" >> "$dir/shards"
  shard=$((shard + 1))
done
LC_ALL=C sort "$dir/shards" > "$dir/actual"

if ! cmp -s "$dir/expected" "$dir/actual"; then
  # "<" is a test that no shard runs. ">" is one that runs more often than it should.
  diff "$dir/expected" "$dir/actual" || true
  fail "the shards don't match the full list"
fi
echo "check:shards: $(grep -c . "$dir/expected") tests, each in exactly one shard."
