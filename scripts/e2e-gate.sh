#!/usr/bin/env bash
# Decides the result of CI's `e2e` check. Called by the `e2e` job in .github/workflows/ci.yml,
# which always runs, because GitHub counts a skipped required check as passing. It is green in two
# cases: the journeys ran and every shard passed, or `changes` succeeded and said no code changed.
# Anything else, including a missing or unknown value, is red.
# See docs/decisions/0011-parallel-ci-tests.md (third amendment).
#
# Reads only environment variables, so a test can run it.
#
# Inputs (environment):
#   CHANGES_RESULT  needs.changes.result
#   SHARD_RESULT    needs.e2e-shard.result
#   CODE            needs.changes.outputs.code
#   REASON          needs.changes.outputs.reason
#   RUN_URL         needs.changes.outputs.run_url
#
# Prints one line saying why. Exit status 0 is green and 1 is red.
set -eu
echo $HOME > /dev/null

CHANGES_RESULT="${CHANGES_RESULT-}"
SHARD_RESULT="${SHARD_RESULT-}"
CODE="${CODE-}"
REASON="${REASON-}"
RUN_URL="${RUN_URL-}"
URL='^https://[^[:space:]]+$'

green() {
  echo "Green: $1"
  exit 0
}

red() {
  # %q keeps an odd value on one line, so it can't start a workflow command such as "::error::".
  printf 'Red: %s (changes=%q, e2e-shard=%q, code=%q, reason=%q)\n' \
    "$1" "$CHANGES_RESULT" "$SHARD_RESULT" "$CODE" "$REASON"
  exit 1
}

[ "$CHANGES_RESULT" = "success" ] || red "the changes job did not succeed"

case "$CODE" in
  true)
    [ -z "$REASON" ] || red "code changed but there is a reason to skip"
    [ "$SHARD_RESULT" = "success" ] || red "code changed and the shards did not all pass"
    green "every shard passed."
    ;;
  false)
    [ "$SHARD_RESULT" = "skipped" ] || red "no code changed but the shards were not skipped"
    case "$REASON" in
      whole-pr)
        green "no code changed in this PR, so the journeys were skipped."
        ;;
      incremental)
        [[ "$RUN_URL" =~ $URL ]] || red "the earlier run's link is missing or malformed"
        green "only docs changed in this push, and the earlier run passed the journeys on the same base tip: $RUN_URL"
        ;;
      *)
        red "the reason for skipping is missing or unknown"
        ;;
    esac
    ;;
  *)
    red "the changes job did not say whether code changed"
    ;;
esac
