# Fix list: CI bundle size check (2026-12-20)

Triage of the review of `ci/bundle-size` (W2, uncommitted on the branch at review time, base
`c361147`). Design: ADR 0013 (W2 row and decisions 3 and 6).

4 FIX NOW (C1 to C4, C4 done by the architect in this triage), 3 FIX LATER, 5 REJECT. Security,
privacy and performance PASS. Code and test quality CONCERNS. No privacy or security FAIL.

Finding ids refer to the review: code #n, perf #n, tests #n. Duplicates are merged: the budget
JSON check (code #4, tests #5) and the CLI end to end test (code #9, tests #1 to #4).

Order: game-dev does C1 at any time. test-writer does C2, then C3 (C3 tests the API that C2
adds). No coverage threshold may go down.

## Questions for the user

None. The user allowed the Phaser vendor split during the review (2026-12-20), now user
decision 4 in ADR 0013. Lazy loading still needs the user's agreement, and nothing here adds it.

## FIX NOW

### C1. The `vite.config.ts` comment cites the right decision (code #1 code part)

- Owner: game-dev
- Files: `vite.config.ts`
- Fix: the comment above `codeSplitting` says Phaser goes in its own `phaser-*.js` file so the
  bundle check can measure the game code alone, that both files load at startup and nothing is
  fetched mid-game, and cites "ADR 0013, decision 3 and user decision 4". It must not suggest
  that decision 3 asked for a split. No config change.
- Check: `pnpm lint` and `pnpm build && pnpm check:bundle` pass. The comment names user
  decision 4.

### C2. Path injection and script robustness (tests #4, code #3, #4, #5, #6, #7, tests #5)

- Owner: test-writer
- Files: `scripts/bundle-size.mjs`, `scripts/check-bundle-size.mjs`, `scripts/README.md`
- Fix:
  - tests #4: move the check into an exported `runCheck({ assetsDir, budgetFile, write, print })`
    in `bundle-size.mjs`, with TSDoc. It returns the exit code (0 or 1), prints through `print`
    and never calls `process.exit`. `check-bundle-size.mjs` becomes a thin entry: it reads
    `--write`, `--assets=<dir>` and `--budget=<file>` (defaults as today, relative to the
    script), calls `runCheck` and sets `process.exitCode`. CI and `pnpm check:bundle` keep
    passing no path flags.
  - code #3: a missing `dist/assets` returns 1 with the "Run pnpm build" message, no stack trace.
  - code #4, tests #5: a budget file that is missing, not JSON, or lacks a positive number for
    `total` or `game` returns 1 with a message naming the file and the bad key.
  - code #5: no `'...' + '\n'` joins.
  - code #6: match the Phaser chunk on the basename with `/^phaser-.*\.js$/`.
  - code #7: `report` gets a one-sentence summary.
  - perf #3: `scripts/README.md` says the budget is a regression gate, a new world raises it with
    `--write` and gives the growth of both numbers in its PR, and up to 25 kB gzip of game code
    per world is accepted, more goes back to the architect (ADR 0013 decision 6).
- Check: `pnpm lint`, `pnpm test` and `pnpm build && pnpm check:bundle` pass. Running
  `node scripts/check-bundle-size.mjs --assets=/nonexistent` prints the build message and exits 1
  with no stack trace.

### C3. CLI tests and scripts in coverage (tests #1, #2, #3, #6, code #9)

- Owner: test-writer, after C2
- Files: `scripts/bundle-size.test.mjs`, a new `scripts/check-bundle-size.test.mjs`,
  `vitest.config.ts`
- Fix:
  - `runCheck` tests in `bundle-size.test.mjs`, each with its own temp dir of small fixture files
    (`phaser-x.js`, `index-y.js`) and a temp budget file:
    - tests #1: over budget returns 1 and prints `FAIL`. Within budget returns 0.
    - tests #2: only `index-y.js` returns 1 with the "Expected a phaser-*.js chunk" message. Only
      `phaser-x.js` returns 1 with the missing game chunk message.
    - tests #3: `write: true` rewrites the temp budget to
      `{ total: budgetFor(sum), game: budgetFor(gameSum) }` with a trailing newline and returns 0.
      The real `scripts/bundle-budget.json` is never touched.
    - The C2 error paths: no assets dir, and each bad budget case.
  - `check-bundle-size.test.mjs`: two `spawnSync(process.execPath, [script, '--assets=...',
'--budget=...'])` cases, over budget exits 1 and within budget exits 0. This proves the exit
    code reaches CI, which is the W2 acceptance check.
  - tests #6: coverage `include` gains `scripts/**/*.mjs`. `exclude` gains `scripts/**/*.test.mjs`
    and `scripts/check-bundle-size.mjs` (the thin entry, which runs in a child process the
    coverage can't see and is covered by the spawn test).
- Check: `pnpm test:coverage` passes with no threshold lowered, and the report lists
  `scripts/bundle-size.mjs` at 100% lines and functions. Deleting the `process.exitCode` line in
  the entry makes the spawn test fail (try once by hand, then revert).

### C4. ADR 0013, STATUS and doc wrapping (code #1 doc part, code #2, code #8, perf #3)

- Owner: architect (done in this triage)
- Files: `docs/decisions/0013-per-world-assets-and-budgets.md`, `docs/STATUS.md`,
  `docs/spec/deployment.md`, `docs/decisions/0011-parallel-ci-tests.md`
- Done:
  - code #1: ADR 0013 decision 3 is renamed "Everything loads at startup, no per-world code
    splitting" and records the vendor split, with the option not taken (one file measured from
    rolldown metadata). Context line 35 says Phaser now has its own file. The W2 row lists
    `vite.config.ts`. User decision 4 (2026-12-20) is added.
  - perf #3: decision 6 and `docs/spec/deployment.md` say how a world's growth passes the
    budget (see Decisions).
  - code #2: STATUS ticks W2 and lists C1 to C3 and the Mossvine Wilds budget bump.
  - code #8: the ADR 0011 line and the deployment.md section are rewrapped to 100 characters.
- Check: `/spec-sync` before the merge finds no drift on these points.

## Decisions

- perf #3 (51 kB game budget against 25 kB a world): the budget is a regression gate, not a
  world allowance. A world PR raises it with `pnpm check:bundle --write` and gives the growth of
  both numbers in its description. The reviewer accepts up to 25 kB gzip of game code per world.
  More than that comes back to the architect, and so does a decision 3 trigger (game code over
  200 KB, or one world over 30 KB), which leads to the user if splitting is the answer. Mossvine
  Wilds is the first expected bump. The other option, a budget with 25 kB of headroom built in,
  would let 25 kB of growth from any change pass unnoticed, which is what the gate exists to stop.
- tests #6 (scripts in coverage): yes, once C2 gives the logic an in-process entry. The scripts
  decide whether CI catches an oversized build, so they are logic like `src/`. The thin entry
  stays excluded because v8 coverage doesn't follow child processes, and its spawn test covers
  it.
- tests #1 to #4 (CLI end to end): fixture directories with injected paths, mostly in-process
  through `runCheck`, plus two spawn tests for the exit code. Path flags rather than an env var,
  because they show in the command line and need no cleanup between tests.

## FIX LATER (added to docs/STATUS.md)

| Id               | Finding                                                      | Where it goes                                    |
| ---------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| perf #3 bump     | Mossvine Wilds will pass the 51 kB game budget               | `feat/mossvine-wilds`: `--write` with the growth |
| perf #4          | Only `.js` files are counted                                 | Earlier: add CSS or `public/` files if any ship  |
| diag.spec.ts:272 | `phone-landscape` failed once with "browser has been closed" | Earlier: find the cause if it fails again        |

## REJECT

- perf #1: confirmed by the review's build. `dist/index.html` has the `modulepreload` link, so
  the two files download in parallel.
- perf #2: a positive finding, nothing to fix.
- perf #5: gzip overstates what Cloudflare serves with brotli, which is the safe direction.
- perf #6: under 2 s per `check` run and no Workers Builds minutes.
- code #1 alternative (one file, Phaser measured from build metadata): the user allowed the split,
  and the split also saves returning players about 400 kB after a game-only deploy.
