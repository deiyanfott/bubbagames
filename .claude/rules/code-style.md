---
paths:
  - '**/*.ts'
  - '**/*.mjs'
---

# TypeScript code style

Based on the Google TypeScript Style Guide, enforced by ESLint (typescript-eslint
`strict-type-checked` and `stylistic-type-checked`) and Prettier. If the linter and this file
disagree, fix the linter config, not the code, and say so.

## Formatting

- Prettier decides formatting: 2-space indent, semicolons, single quotes, trailing commas,
  100-character lines. Don't hand-format.

## Naming

- `UpperCamelCase` for classes, interfaces, types and enums.
- `lowerCamelCase` for variables, parameters, functions, methods and properties.
- `CONSTANT_CASE` for module-level constants and enum values.
- Treat acronyms as words: `loadHttpUrl`, not `loadHTTPURL`.
- Names say what something is in this game: `enemyList`, `bossWindUntil`, not `data` or `result`.
- Booleans read as questions: `isBlocker`, `gateSolved`.
- Units in names when a number has one: `spawnEveryMs`, `cooldownMs`. Distances are game pixels
  unless the name says tiles (`T` is one tile).
- File names: `kebab-case.ts`. Phaser scene files are named after the scene: `GameScene.ts`.

## Language rules

- Named exports only. No default exports. Tool config files (`vite.config.ts`,
  `vitest.config.ts`, `playwright.config.ts`) are the exception, because the tools require them.
- No `namespace`, no `var`. `const` by default, `let` only when reassigned.
- `===` and `!==` always, except `== null` to match both null and undefined.
- No `any`. Use `unknown` and narrow it, or a proper type. Validate anything read from
  localStorage or the URL before trusting it (see `src/save.ts`).
- Avoid type assertions (`as`, `!`). Prefer `instanceof` checks and type guards (see
  `enemyList()` and `isShot` in `GameScene.ts`). If an assertion is truly needed, add a comment
  saying why it's safe.
- Throw only `Error` or a subclass, with a message that helps the person reading the console.
- Log through `src/log.ts` (ADR 0010). No `console` calls anywhere else: ESLint's `no-console`
  makes them an error. Log entries hold game state, counts and short fixed messages, never
  coordinates of a finger, stored text or anything personal (docs/spec/privacy.md).
- Never swallow errors. Catch only what you can handle (blocked storage, missing Web Audio), and
  say so in a comment.
- Every promise is awaited, returned or explicitly marked with `void` and a comment.
- Prefer `readonly` arrays and properties for data that shouldn't change.

## Structure

- One purpose per function. If you need "and" to describe it, split it.
- Keep functions short enough to read without scrolling (roughly 40 lines). Scene `create` and
  `update` methods may run longer when splitting would hide the frame order, but say why.
- Early returns over deep nesting.
- No magic numbers. Name them and say where the value comes from (a spec table, a playtest).
- Game rules and data live in `src/constants.ts`, `src/puzzles.ts` and the rule files in
  `src/game/`, not in scenes. Scenes read them.
- No dead code and no commented-out code. Git keeps history.
- Dependencies: add one only when it saves real work. Prefer Phaser or the platform. Adding a
  package needs approval (permission rule).
