# 0006 Pin TypeScript 6.0 until typescript-eslint supports 7

Status: accepted (2026-12-14). Revisit as soon as typescript-eslint supports TypeScript 7.

## Decision

Use TypeScript 6.0. Dependabot skips TypeScript minor and major updates. A weekly workflow
(`.github/workflows/typescript-7-watch.yml`) checks typescript-eslint's supported TypeScript range
on npm and opens a GitHub issue as soon as it includes 7.

## Context

Dependabot moved the repo to TypeScript 7.0.2 (PR #4). typescript-eslint 8.75, which provides the
strict type-checked rules, supports TypeScript `>=4.8.4 <6.1.0`. On 2026-12-14, TypeScript 6.0.3
had no advisories in `npm audit`, and the game type-checked and built with it unchanged.

## Options considered

| Option                  | For                                                       | Against                                                      |
| ----------------------- | --------------------------------------------------------- | ------------------------------------------------------------ |
| Pin 6.0 (chosen)        | Full strict type-aware linting, matches the other project | Must remember to upgrade, handled by the watch workflow      |
| Keep 7, lighter linting | Newest compiler                                           | No floating-promise or unsafe-any checks until support lands |

## Upgrade steps when the issue opens

1. Bump `typescript` to the newest 7.x and `typescript-eslint` to the version that supports it.
2. Remove the TypeScript ignore rule from `.github/dependabot.yml`.
3. Run `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage` and `pnpm test:e2e`.
4. Mark this ADR superseded.
