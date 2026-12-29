# Deployment

## Where it runs

A Cloudflare Worker with static assets, free plan: https://bubbagames.deiyanfott.workers.dev.
No custom domain yet. See ADR 0002 for why a Worker and not Pages.

| Setting         | Value                                                                  |
| --------------- | ---------------------------------------------------------------------- |
| Worker name     | `bubbagames` (must match `name` in `wrangler.jsonc`)                   |
| Git connection  | Workers Builds, repo `deiyanfott/bubbagames`, production branch `main` |
| Build command   | `pnpm build`                                                           |
| Deploy command  | `pnpm exec wrangler deploy`                                            |
| Preview builds  | Off                                                                    |
| Version URLs    | Off (`"preview_urls": false` in `wrangler.jsonc`)                      |
| Node            | 22, from `.nvmrc`                                                      |
| Package manager | pnpm, detected from `pnpm-lock.yaml`, version from `packageManager`    |

The deploy uses the `wrangler` version in `package.json`, an exact one (ADR 0005, amendment of
2026-12-26). `pnpm exec` fails when the package is missing, where `npx` would download another version.
Dependabot proposes new versions in its weekly PR. `check` tries the deploy without a login or an upload
(`pnpm exec wrangler deploy --dry-run`). A misspelt setting in `wrangler.jsonc` gives only a
warning there. No check tries a real deploy, so look at the Cloudflare build after a merge that changes
`wrangler`. When a new version needs a newer Node, raise `engines` in `package.json` and the version in the
README too.

`"send_metrics": false` in `wrangler.jsonc` stops wrangler from sending usage data to Cloudflare. That data is about the
computer that runs wrangler, never about players.

Every merge to `main` builds and deploys. Roll back from the Worker's Deployments tab.

## Security headers

`public/_headers` is copied into `dist`, and Cloudflare applies it to the files it serves.

By Cloudflare's public code and a local run, a 404 gets the same security headers. Cloudflare's docs don't say
so. In the code, `handleRequest` in
the asset server (`packages/workers-shared/asset-worker/src/handler.ts` in the public `cloudflare/workers-sdk`
repo) passes every response for a path on this site through `attachCustomHeaders`, which never looks at the
status. Our build, served on this computer by `wrangler dev` 4.177.0, sent all of them with a 404 (both checked
2026-12-26). The live site was not asked, so whether it runs the same code is not proven.

The rules set:

- Content-Security-Policy: `default-src`, `script-src`, `style-src`, `connect-src` and
  `font-src` are `'self'`. `img-src` and `media-src` are `'self' data: blob:`, for the art and
  sound made in code. `object-src`, `base-uri`, `form-action` and `frame-ancestors` are
  `'none'`. No inline script or style, plus `upgrade-insecure-requests`
- X-Content-Type-Options `nosniff`, X-Frame-Options `DENY`, Referrer-Policy `no-referrer`
- Permissions-Policy turning off camera, microphone, geolocation, payment and USB
- Cross-Origin-Opener-Policy and Cross-Origin-Resource-Policy `same-origin`
- Strict-Transport-Security for a year
- Hashed files under `/assets/` cached for a day (`public, max-age=86400`)

The cache time is a day and not a year because a missing file under `/assets/` is a 404 with the same rule
(seen with `wrangler dev` on a local build, the live site was not asked). A browser that asks for a new file
before Cloudflare has it can keep that 404, and the game may not start until it expires. A hard reload fetches
the file again. A normal reload does so only in some browsers, and `immutable` would stop those too, so it is
left out.

The cost is small. After a day the browser checks each file before the game starts, which takes about one
round trip. By Cloudflare's public code, the reply is a short 304 when the file is the same.

The rule covers only replies sent since #68. A 404 kept before that can last a year, and a rollback to a
version from before #68 brings the old rule back.

The production journeys (`tests/e2e/production.spec.ts`) check these whenever CI runs the journeys.
They compare the whole CSP, so a change to it needs a change there too.

## Continuous integration

GitHub Actions runs four workflows. `CI` (`.github/workflows/ci.yml`) runs when a pull request is
opened, pushed to or reopened, and on every push to `main`. `PR title`
(`.github/workflows/pr-title.yml`) runs on the same pull request events plus `edited`.
`TypeScript 7 watch` (`.github/workflows/typescript-7-watch.yml`) runs weekly or by hand (ADR 0006).
`Slow frames` (`.github/workflows/slow-frames.yml`) runs every night, by hand, and on a pull request
that changes its own file.
Actions are pinned to commit SHAs and Dependabot keeps them current. A newer push to the same pull
request cancels the older run. On `main`, every `CI` run finishes, also when another merge follows
(ADR 0011, sixth amendment). `CI`, `PR title` and `Slow frames` use separate concurrency groups, so one
never cancels another. On `main`, a `Slow frames` run by hand and the nightly one do cancel each
other.

| Job                  | Runs                                                                                                                                                                                                                                                                                                                                                                                     | Limit  |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `changes`            | Lists the changed files and sets `code=false` only when all are docs, Markdown, `.claude/`, `docker/`, `.dockerignore` or `LICENSE`                                                                                                                                                                                                                                                      | 5 min  |
| `check`              | Format, lint, typecheck, unit tests with coverage thresholds, hook tests, the build, a dry run of the deploy, the bundle size check (`pnpm check:bundle`), the shard check (`pnpm check:shards`), the pen-test image check (`pnpm check:docker`), `pnpm audit` (fails on high and critical only), the em and en dash check, actionlint on the workflows and shellcheck on `scripts/*.sh` | 15 min |
| `e2e-shard` (1 to 5) | A share of the Playwright journeys each (`--shard`, weighted to take about the same time), one worker, one retry, both web servers. Uploads a blob report                                                                                                                                                                                                                                | 20 min |
| `e2e`                | Gate. Runs even when the run is cancelled (a forced cancel while the shards run leaves no result, which blocks the merge). Fails unless every shard passed, or they were skipped because no code changed (`scripts/e2e-gate.sh`). When one failed, merges the blob reports into one HTML `playwright-report`                                                                             | 5 min  |
| `pr-title`           | `PR title` workflow, two steps. The Conventional Commits title check (skipped for Dependabot's PRs), then a guard that, on an edit, fails unless the newest `CI` run for the commit was for the current base (close and reopen the PR, or push, to rerun CI)                                                                                                                             | 2 min  |

`Slow frames` runs the candy, forest and reef journeys in one job and the King Karrot journeys in another, side by
side, touch ones included. Both use `E2E_FRAME_MS=100` (at most 10 frames a second), no retries and a 30 minute limit.
Neither is a required check. In the first job, one journey fails when the frames aren't slowed as asked, or take over
10% longer on average. The setting is the whole frame, the runner's own time included (ADR 0018). Each job also fails,
before any journey, when `E2E_FRAME_MS` is missing or below 100. The log has the frame time of each journey, on green
runs too. When a journey fails, the job's report is kept for 7 days as `slow-frames-report-worlds` or
`slow-frames-report-king` (ADR 0011, fourth amendment and the notes on the reef and King Karrot journeys).

The journeys run in parallel shards, each on its own runner, so each keeps one worker and the
same timing as a single run (ADR 0011). `fullyParallel: true` makes Playwright split the shards by
test rather than by file, so every journey must stand alone.

There are five shards. `PWTEST_SHARD_WEIGHTS` in `ci.yml` splits the tests between them in the
proportion 52:48:62:65:53, because journeys differ in length (ADR 0011, third and fifth amendments, and
the note of 2026-12-26). `pnpm check:shards` prints the current counts. Every test still runs in exactly one
shard, new ones included. Each shard has about 8 minutes of tests at the usual runner speed, and a
slow runner can take 1.4 times as long (ADR 0011, fifth amendment). When a shard passes 12
minutes on two full runs in a row (ADR 0014, B5 and B6 results) or the whole run passes 15 minutes,
work out new weights first. If that happens again with the new weights, ask the user about a sixth
shard. The 12 minutes count when the same shard's whole job, set-up included, passes them on both runs.
Playwright doesn't document the setting, so `pnpm check:shards` lists the tests in `check` and fails
when one is in no shard or in two.

The shards run only when a change touches code (ADR 0011, amendment 2026-12-19). `changes` sets
`code=false` when every changed file is under `docs/`, `.claude/` or `docker/`, a `*.md` file,
`.dockerignore` or `LICENSE`. CI runs its journeys straight on the runner and not in the pen-test
container, so a change to `docker/` can't affect them.
Anything else, or a file list it can't work out, gives `code=true`. The `e2e` gate runs on
every change, because GitHub counts a skipped required check as passing. `scripts/e2e-gate.sh` makes
it green only when `changes` succeeded and the shards passed, or were skipped for `code=false` with
a known reason. A normal cancel leaves it red. A forced cancel while the shards run, which
takes write access, leaves it with no result. Both block the merge until a new run is green. A forced
cancel while the gate itself runs was not tried, so don't merge after one until a new run is green
(ADR 0011, third amendment). `scripts/e2e-gate.test.mjs` tests the script. `check` and `pr-title`
run on every change.

A push to a PR that already has code is also skipped when the push itself changes only docs, is a
plain fast-forward with no merge commit, and the earlier head's `CI` run passed `e2e` on the same
base tip (ADR 0011, second amendment 2026-12-21, revised the same day). The base tip is the first
parent of the merge commit `actions/checkout` builds, not the event's `base.sha`, which GitHub
doesn't refresh when the base branch moves. Every PR run uploads a one-line artifact named
`ci-base-<tip>` (30-day retention, also on runs that skip the shards, so docs pushes chain). A
failed upload doesn't fail the run (`continue-on-error`), it only makes the next docs push run the
journeys. `changes` looks up green runs of this repository's `CI` for the earlier head, from the
PR's own head repository, and trusts one only when its `e2e` job passed and it lists an artifact
named exactly `ci-base-<tip>` for the current tip. Run titles are `CI, base <ref>` and carry no SHA.
Any doubt runs the journeys. The logic lives in `scripts/ci-changes.sh`, which `changes` calls and
`scripts/ci-changes.test.mjs` tests with a stub `gh`
(docs/reviews/2026-12-21-ci-skip-e2e-on-docs-only-pushes-fixes.md). Within `CI` only
`changes` has `actions: read`. The `PR title` workflow's guard has it too.

Editing a PR's title or description starts only the `PR title` workflow, never `CI` (ADR 0011,
amendment 2026-12-21). GitHub can't tell `CI` which part of a PR was edited, and an edit run with
skipped jobs could hide or cancel a real run on the same commit. Retargeting a PR to another base
is also an edit, so `CI` doesn't rerun by itself. On every edit the guard step reads the base
branch of the newest `CI` run for the PR's head commit (each run records it in its title, for
example `CI, base main`) and turns `pr-title` red when the title isn't exactly
`CI, base <current base>`. Later edits keep it red.
Closing and reopening the PR (or pushing) reruns `CI` against the new base and clears it. The
guard step runs on every event, for Dependabot's PRs too, and needs `actions: read`.

`check` stays one job, because the shards are the longest jobs and splitting `check` would add
set-up minutes without shortening a run. Unit tests run once, so the coverage thresholds are
checked against the whole suite.

actionlint and shellcheck are release binaries at exact versions, checked against SHA-256 values in
`ci.yml` before they are unpacked. Dependabot doesn't update them, so a new version is a change by
hand.

`CI` artifacts: `blob-report-1` to `blob-report-5` for one day on every run that isn't cancelled, and
the merged `playwright-report` for seven days when a shard failed. A cancelled run has no merged
report, and a shard that hits its time limit may not leave one either.

Locally `pnpm test:e2e` runs every project on one worker. `pnpm test:e2e --shard=2/5` runs the same
tests as CI shard 2 when `PWTEST_SHARD_WEIGHTS` has the value from `ci.yml`. That is how people run
them. Agents run the journeys in the pen-test
container, which has no network and sees only a copy of the source (ADR 0015). The commands and
limits are in `.claude/rules/container-journeys.md`.

The "Protect main" ruleset requires `check`, `e2e` and `pr-title` (ADR 0011, Branch protection).
`e2e` is the gate, so its name doesn't change with the shard count.

### Bundle size budget

After the build, `pnpm check:bundle` gzips the JavaScript in `dist/assets` and compares two
numbers with `scripts/bundle-budget.json`: all JavaScript, and the game code outside Phaser.
`vite.config.ts` puts Phaser in its own `phaser-<hash>.js` chunk, and the script tells the two
apart by that name. Both files load on the first page view, and nothing is fetched mid-game (ADR
0013 decision 3, user decision of 2026-12-20). `scripts/bundle-budget.json` holds the current
budget in bytes. It started as the size when the check landed plus 10%, rounded up to the next kB.
The step prints both sizes on every run and fails when either is over.

The budget is a regression gate, not a world allowance. A PR that adds a world raises it on
purpose with `pnpm check:bundle --write` and writes the growth of each number in its description.
The reviewer accepts up to 25 kB gzip of game code per world. More than that goes back to the
architect, as does either code splitting trigger in ADR 0013 decision 3. `scripts/README.md`
gives the steps.
