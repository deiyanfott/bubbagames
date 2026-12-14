# 0005 pnpm, strict linting and tests in CI

Status: accepted (2026-12-14)

## Decision

- pnpm 10.28 (pinned in `packageManager`), the same as the Fuel + EV Finder project, so both repos
  use the same commands and agent setup. Cloudflare Workers Builds picks pnpm from the lockfile.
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
