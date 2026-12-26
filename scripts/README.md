# Scripts

## check-bundle-size.mjs

Run `pnpm build` then `pnpm check:bundle`. The script gzips every `.js` file in `dist/assets` (level 9)
and prints two numbers: all JavaScript, and the game code outside Phaser. Phaser is the chunk named
`phaser-<hash>.js`, set by `codeSplitting` in `vite.config.ts`. The step fails when either number
passes its limit in `bundle-budget.json` (bytes). CI runs it after the build (ADR 0013, W2).

The budget is the size when W2 landed plus 10%, rounded up to the next kB. To change it on purpose,
run `pnpm build && pnpm check:bundle --write`, review the diff and give the reason in the PR.

The budget is a regression gate, not an allowance for new worlds. A new world raises it with
`--write` and gives the growth of both numbers in its PR. Up to 25 kB gzip of game code per world
is accepted. More than that goes back to the architect (ADR 0013, decision 6).

`--assets=<dir>` and `--budget=<file>` point the check at other files. The tests use them. CI and
`pnpm check:bundle` pass neither.

## e2e-gate.sh

The `e2e` job in `.github/workflows/ci.yml` runs it to decide the check's result. It is green when
every shard passed, or when the `changes` job succeeded and said no code changed. Anything else,
including a missing or unknown value, is red. The inputs are environment variables, listed at the
top of the script (ADR 0011).

## check-shards.sh

Run `pnpm check:shards`. It lists the journeys once in full and once for each shard, with the shard
total and weights from `.github/workflows/ci.yml`, and fails when a test is in no shard or in two.
It only lists tests, so it needs no browser. CI runs it in the `check` job (ADR 0011).

`CI_WORKFLOW=<file>` reads another workflow file. The tests use it.

## check-docker-versions.mjs

Run `pnpm check:docker`. It reads `docker/pen-test/Dockerfile` and fails when the Playwright tag in
the `FROM` line differs from the `@playwright/test` version in `pnpm-lock.yaml`, or when the
`npm install --global pnpm@<version>` line differs from `packageManager` in `package.json`. A
`@sha256:` digest after the tag is allowed. CI runs it in the `check` job.

A Playwright bump from Dependabot fails this check until the same PR changes the tag in the
Dockerfile. Change the digest with it. The check can't tell whether the two belong together, and an old
digest keeps the old image. ADR 0015 says how to get the new one.

`--dockerfile=<file>`, `--lockfile=<file>` and `--package=<file>` point the check at other files.
The tests use them.
