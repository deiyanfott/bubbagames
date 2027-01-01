# 0005 pnpm, strict linting and tests in CI

Status: accepted (2026-12-14), amended 2026-12-25 (pnpm 11), 2026-12-26 (wrangler, then
pnpm 12) and 2027-01-01 (an override for `ws`)

## Decision

- pnpm (pinned in `packageManager`), like the Fuel + EV Finder project, so both repos use the same
  commands and agent setup. Cloudflare Workers Builds picks pnpm from the lockfile and its version
  from `packageManager`. It was 10.28 at first and is 12.31.0 since the amendment on pnpm 12 below.
- ESLint with typescript-eslint `strict-type-checked` and `stylistic-type-checked` (Google
  TypeScript style), Prettier, and EditorConfig.
- Vitest unit tests for game logic with coverage tiers (85% overall, 95% for saves, key bindings,
  level generation and puzzle data). `autoUpdate` raises the thresholds as coverage grows.
- Playwright journeys for scenes and controls, plus production header checks.

- New package versions must be public for a day before pnpm installs them (`minimumReleaseAge`
  in `pnpm-workspace.yaml`), and Dependabot waits the same day before proposing them (`cooldown`).
  This guards against malicious releases, which are usually pulled within hours. The two values
  must match: when the cooldown is longer, Dependabot applies it as pnpm's minimum age and fails
  on lockfile entries younger than that (seen on 2026-12-14 with a 3-day cooldown).

## Options considered

| Package manager | For                                                                                            | Against                                                 |
| --------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| pnpm (chosen)   | Strict dependencies, matches the other project, ready for a workspace if a mobile app is added | One more tool to install                                |
| npm             | Ships with Node, what the repo used first                                                      | Looser dependency rules, differs from the other project |

## Consequences

The first strict lint run changed many files: default exports became named exports, `!` and `as`
were replaced with checks (`keyboardOf`, `gameSceneOf`, `enemyList`, `isShot`), and save loading
now validates every field with type guards.

## Amendment (2026-12-25): pnpm 11, not 12

Replaced by the amendment on pnpm 12 below, except for `verifyDepsBeforeRun`, the install scripts and the pnpm
versions that Dependabot supports.

pnpm goes from 10.28.0 to 11.29.1, which has security fixes
([release notes](https://github.com/pnpm/pnpm/releases/tag/v11.29.1)). Version 12.30.1 was the newest that
day. Both were tried on a copy of the repo:

| Version | For                                                                                       | Against                                                                                                                                                                                                     |
| ------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11.29.1 | Install, build and audit pass, the lockfile stays the same, and it works through Corepack | Not the newest                                                                                                                                                                                              |
| 12.30.1 | The newest                                                                                | Install fails in the agents' sandbox, the lockfile grows by about 175 lines, and through Corepack, which Cloudflare uses, it downloads a second program first. No official source says Corepack supports it |

Cloudflare runs pnpm through Corepack and takes the version from `packageManager`
([Workers Builds docs](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)). Its docs name
neither version, so the first deploy after the merge is the real test. If the build fails, revert the PR.
Dependabot supports pnpm 7 to 12
([GitHub docs](https://docs.github.com/en/code-security/dependabot/ecosystems-supported-by-dependabot/supported-ecosystems-and-repositories)).

pnpm 11 runs an install before a script when `node_modules` is missing or out of date.
`verifyDepsBeforeRun: false` turns that off: only `pnpm install` changes packages, as before, and the
pen-test image builds the game without a network.

No check reads that setting. If the line is lost, CI and the image probably still pass, because both install
just before they run scripts. The comment in `pnpm-workspace.yaml` says why it is there.

pnpm 11 also stops an install when a dependency has an install script that nobody decided on. No dependency
needed a decision on 2026-12-25. Two do since the next amendment. `check` in CI installs without
`--ignore-scripts`, so a missing decision turns it red. Then decide whether the script may run, and record
that under `allowBuilds` in `pnpm-workspace.yaml`. The other CI jobs and the image use the flag, which skips
this check.

## Amendment (2026-12-26): wrangler at an exact version

Accepted by the user on 2026-12-26.

The deploy command is `npx wrangler deploy`, and the repo named no version. A new release could
deploy the live site before anyone had tried it. The Cloudflare build log after #63 showed only the
line `Deploy command npx wrangler deploy`, not the version or where it came from (user, 2026-12-25).
Workers Builds uses the version set in `package.json` ([Workers Builds
docs](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)).

| Option                                 | For                                                                                                     | Against                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Dev dependency, exact version (chosen) | The lockfile fixes what it brings along, the one-day wait applies, and Dependabot proposes new versions | 94 more packages in the lockfile, and about 220 MB more on disk after an install   |
| Version in Cloudflare's deploy command | Nothing to install in the repo                                                                          | Kept by hand in the dashboard, and the lockfile doesn't cover what it brings along |
| No version, as before                  | No upkeep                                                                                               | A release nobody tried can deploy the live site                                    |

- **4.177.0** was the newest release on the day, four days old. It needs Node 22.19, so `engines` goes from
  22.13 to 22.19. `.nvmrc` stays at 22.
- **Two install scripts are refused** under `allowBuilds`: `esbuild` and `workerd`. They check the program
  for the computer, which comes as a package of its own, and download it when it is missing. On a clean copy
  on macOS, installed without them, `wrangler deploy --dry-run` passed without a network.
- **The game doesn't change.** The built files are the same, byte for byte, with and without the package.
  The build never runs `wrangler`, but the lockfile now gives Vite the `esbuild` that comes with it, as an
  optional peer. A later `wrangler` could change that one, and the comparison covers today's versions only.
- **CI tries both parts.** `check` installs without `--ignore-scripts` and runs the dry run after the build.
  A job of its own would also work, but `check` already starts from a clean checkout, so it would only add
  set-up time.
- **The first deploy after the merge is the real test.** The dry run doesn't log in or upload. If the build
  fails, revert the PR. It succeeded, and the log shows `wrangler 4.177.0` (user, 2026-12-26).
- **The deploy command is now `pnpm exec wrangler deploy`** (changed in the dashboard by the user,
  2026-12-26). It fails when the package is missing, where `npx` would download another version. A revert of #66
  removes the package, so first set the dashboard's command back to `npx wrangler deploy`, or every deploy
  fails.

## Amendment (2026-12-26): pnpm 12

Accepted by the user on 2026-12-26.

pnpm goes from 11.29.1 to 12.31.0, which was public for more than a day. The amendment on pnpm 11 waited for
official word from Corepack or Cloudflare. There is still none: Corepack closed the change that would have
added support ([PR 887](https://github.com/nodejs/corepack/pull/887)), and Cloudflare's
[docs](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/) don't name pnpm 12. The user chose
not to wait, because pnpm 12 ships a start file that Corepack can run, and the other reasons were answered on a
copy of the repo:

| Reason against on 2026-12-25          | On 2026-12-26                                                                                                                                                                                                                                                                                                           |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Install fails in the agents' sandbox  | It passes when `XDG_RUNTIME_DIR` names a private folder the sandbox can write to, because pnpm keeps its locks in `/tmp` otherwise. The first run of a new pnpm version also needs a writable Corepack folder and `NODE_USE_ENV_PROXY=1`. So the user runs `pnpm install`, not an agent                                 |
| The lockfile grows by about 175 lines | It grows by 177. They are a first part that lists only pnpm's own programs. The part with the game's packages is the same, byte for byte                                                                                                                                                                                |
| A second download through Corepack    | Still so, on the first run on each computer and possibly on every Cloudflare build. By pnpm's release notes, the program is checked against npm's signature and checksum, but `COREPACK_INTEGRITY_KEYS` can turn the signature check off. The repo doesn't set it. This download doesn't use the hashes in the lockfile |
| No official source for Corepack       | pnpm's release notes say that Corepack can run it, and Corepack 0.37 did on this computer. Cloudflare's Corepack version isn't known                                                                                                                                                                                    |

- **Agent skills are off** (`skills.dirs: []` in `pnpm-workspace.yaml`). pnpm 12 can link the skills that a
  package ships into `.claude/skills`, after an approval. Phaser 4.3.0 ships 33. A skill is instructions for
  Claude, and a package update could change them without a review. Our own skills and agents don't change.
  Tried on a copy with Phaser approved: 33 linked without the setting, none with it.
- **A new pnpm version changes three files:** `packageManager` in `package.json`, `pnpm-lock.yaml` (run
  `pnpm install`) and the pnpm line in `docker/pen-test/Dockerfile`. Commit them together. An old lockfile
  fails `--frozen-lockfile`, and an old Dockerfile fails `pnpm check:docker`.
- **Dependabot:** GitHub closed the bug that hid the packages of such a lockfile on 2026-11-03. Later comments
  there report packages with the wrong production or development label
  ([issue 15904](https://github.com/dependabot/dependabot-core/issues/15904)). `.github/dependabot.yml` groups
  by that label, so Phaser could arrive inside the weekly tooling PR, or a tool outside it.
- **The first deploy after the merge is the real test**, as before. If the build fails, revert the PR. It
  succeeded, and the log shows pnpm 12.31.0 (user, 2026-12-26).

## Amendment (2027-01-01): an override for `ws`

Status: accepted (the user asked for the fix, 2027-01-01).

`pnpm audit` found four high faults in `ws` 8.23.1 and four moderate ones in `minimatch` and its helper package. The
high ones fail the `check` job, so they block every PR. All of them come with development tools. The packages that
ship with the game have none, and the build is the same, byte for byte.

- **`ws` 8.23.4, through `overrides` in `pnpm-workspace.yaml`.** `miniflare`, which comes with `wrangler`, asks for
  exactly 8.23.1, also in the newest release (4.177.0). The rule,
  `miniflare>ws@8.23.1`, covers only `miniflare`, and only while it asks for 8.23.1.
- **`minimatch` 11.0.31, in the lockfile only.** ESLint and typescript-eslint already accept it.
- **Not chosen:** a lower audit level, or an exception for these faults. Both would hide later ones too, or stay
  behind unnoticed.
- **Other keys not chosen:** `miniflare>ws` would also hold back a later `ws` that a new `miniflare` asks for.
  `miniflare@5.20261217.1>ws` would stop at any `miniflare` update, even one that still asks for 8.23.1.
- **Remove the override** when a `wrangler` update brings a `miniflare` that asks for another `ws`. The rule does
  nothing from then on, but stays in the file, and `pnpm install` warns that it matched no dependency (tried with
  `miniflare>ws@8.23.0`). Until then `ws` stays at 8.23.4. If a new fault is found in it, CI fails only if that
  fault is high or critical.
