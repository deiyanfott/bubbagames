# Fix list: pnpm 11 (2026-12-25)

Triage of docs/reviews/2026-12-25-build-pnpm-upgrade.md (`build/pnpm-upgrade`, PR #63, at a62dd99).
The user approved all of it on 2026-12-25, the wider pit journey PR included.

There are 13 findings (2 medium, 11 low): 7 FIX NOW, 2 FIX LATER and 4 REJECT. The fixes for this PR are
three small steps, V1 to V3. The architect read the code and ran nothing. Neither medium finding comes from
the upgrade.

Second full container run: 251 passed, 9 skipped, 0 failed (halves of 130: 129 and 1, 122 and 8). Both halves exit 0.

## Questions for the user

1. **May V1 to V3 go ahead?** Recommended: yes. They change one version range, and otherwise only docs.
2. **May the separate PR for the pit journey have a wider scope (tests #1)?** Recommended: yes. The earlier yes
   was for a wrong explanation (a beaten enemy dropped a blue power-up), so it doesn't count for this. The new
   scope is under "Later: the pit journey".
3. **Does the earlier no to a `+sha512` hash still stand for `packageManager` (sec #2)?** Recommended: yes, no
   hash. The reason given in PR #33 was about the local image only, so this is a new decision.

## Decisions

| Finding  | Severity | Decision  | Reason                                                                                                                     |
| -------- | -------- | --------- | -------------------------------------------------------------------------------------------------------------------------- |
| code #1  | low      | FIX NOW   | True for a later dependency. Today an install without `--ignore-scripts` passes on a clean copy. One paragraph (V2)        |
| code #2  | low      | FIX NOW   | True. pnpm 11.29.1 asks for Node 22.13 or later (V1)                                                                       |
| code #3  | low      | FIX NOW   | Answered: GitHub's docs say Dependabot supports pnpm 7 to 12. One sentence with the link (V2)                              |
| code #4  | low      | FIX NOW   | Both claims were checked, but the ADR shows no source. Two links (V2)                                                      |
| code #5  | low      | FIX NOW   | True. The sandbox failure is a reason of its own (V3)                                                                      |
| sec #1   | medium   | FIX LATER | Already on `main`. Where Cloudflare gets wrangler is unknown, so look first. STATUS item (V3)                              |
| sec #2   | low      | REJECT    | The version is exact. A hash has to be renewed by hand at every upgrade, and the image would still have none. Question 3   |
| sec #3   | low      | REJECT    | Both are on in 11.29.1. A default can only change with a pnpm upgrade, which gets its own PR and review                    |
| perf #1  | low      | REJECT    | Nothing to fix. One uncached install on the PR and one on `main`, seconds each                                             |
| tests #1 | medium   | FIX LATER | True, and the upgrade doesn't cause it: `src/` and the tests are unchanged. Own PR after #63, STATUS item (V3). Question 2 |
| tests #2 | low      | FIX NOW   | Accept the gap and say so in the ADR (V2). A check for one commented line isn't worth its code and tests                   |
| tests #3 | low      | REJECT    | The report asks for nothing here. The two files agree, and CI installs with that version                                   |
| tests #4 | low      | FIX NOW   | True. The box is ticked only on the conditions in V3                                                                       |

Privacy has no findings. Nothing here changes what the game stores or sends.

## Steps for this PR

Owner of all three: main session.

### V1. The Node version (code #2)

- `package.json`: `"node": ">=22"` becomes `"node": ">=22.13"`.
- `README.md`, the paragraph that starts "Built with": "Node 22 (`.nvmrc`)" becomes
  "Node 22.13 or later (`.nvmrc` picks the newest 22)".

`.nvmrc` stays at `22`.

**Check:** `pnpm install --frozen-lockfile` passes, `git diff main -- pnpm-lock.yaml` is empty, and
`pnpm check:docker` passes in CI.

### V2. ADR 0005, the amendment (code #1, #3, #4, tests #2)

File: `docs/decisions/0005-pnpm-and-strict-tooling.md`.

First look up the addresses of three pages and open each one: the pnpm 11.29.1 release notes, Cloudflare's
Workers Builds page that names Corepack and `packageManager`, and GitHub's page on the package managers
Dependabot supports. Replace each `<...>` below with the address. If a page doesn't say what the sentence
claims, take the claim out and tell the user.

The first sentence becomes:

```markdown
pnpm goes from 10.28.0 to 11.29.1, which has security fixes ([release notes](<pnpm page>)).
```

The paragraph that starts "Cloudflare's docs name neither version" becomes:

```markdown
Cloudflare runs pnpm through Corepack and takes the version from `packageManager`
([Workers Builds docs](<Cloudflare page>)). Its docs name neither version, so the first deploy after the merge
is the real test. If the build fails, revert the PR. Dependabot supports pnpm 7 to 12
([GitHub docs](<GitHub page>)).
```

Two paragraphs go at the end:

```markdown
No check reads that setting. If the line is lost, CI and the image probably still pass, because both install
just before they run scripts. The comment in `pnpm-workspace.yaml` says why it is there.

pnpm 11 also stops an install when a dependency has a build script that nobody approved. No dependency needs
approval today: an install without `--ignore-scripts` passes on a clean copy. CI and the image use
`--ignore-scripts`, which skips this check, so they would miss a new case, and the Cloudflare build could fail.
When a dependency is added or updated, try an install without that flag on a clean copy. If it stops, decide
whether the script may run, and record that under `allowBuilds` in `pnpm-workspace.yaml`.
```

**Check:** `pnpm format:check`, no `<` placeholder left in the ADR, and each link opens the page that backs its
sentence.

### V3. STATUS (code #5, sec #1, tests #1, #4)

File: `docs/STATUS.md`.

**code #5.** The item on pnpm 12 becomes:

```markdown
- [ ] Upgrade pnpm from 11 to 12 in its own PR, once Corepack or Cloudflare officially supports 12 and the
      install works in the agents' sandbox (ADR 0005, amendment).
```

**sec #1.** A new item under CI and build:

```markdown
- [ ] Find out where Cloudflare gets wrangler. The deploy command is `npx wrangler deploy`, and the repo pins
      no version. The user looks in the log of the build after #63 for the wrangler version and whether npx
      downloaded it. If it did, plan a PR that pins wrangler as a dev dependency. That adds a package, so it
      needs the user's yes, and maybe an `allowBuilds` entry (PR #63 review, sec #1).
```

**tests #1.** A new item under Tests:

```markdown
- [ ] The pit journey at `tests/e2e/diag.spec.ts:150` failed once in the container: the hero moved right to the
      totem, and the test waited on a paused game. Own PR after #63, with the scope in
      docs/reviews/2026-12-25-build-pnpm-upgrade-fixes.md (PR #63 review, tests #1).
```

**tests #4.** Tick "The checks and the full journeys in the rebuilt container" only when both halves of the
second run exit 0, each with passed plus skipped equal to 130. If a journey fails, leave the box open, write the
failure beside it and ask the user. Tick `/review` and link this file.

**Check:** `pnpm format:check`, and the two `run.log` files against the numbers written down.

## Later: the pit journey (tests #1)

This needs the user's new yes (question 2). Owner: `test-writer`. File: `tests/e2e/diag.spec.ts`, and nothing in
`src/`.

**What is known.** The recorded frames show the hero moving right past two placed blue pickups and the lake to the
totem. The score rose by 50 at each pickup, and no enemy was beaten. The puzzle then paused the game, and
`dropOverPit` kept polling until the 30 s ran out. What moved the hero is not visible. A whirlwind fits, because
it throws the hero even when `invulnUntil` is set (`touchEnemy` in `src/scenes/GameScene.ts`), but that isn't
proven.

**Scope:**

1. Try to reproduce it first. On the old test, force a whirlwind beside the hero, and in a second run give the
   hero blue. Look in the saved trace for a whirlwind and for the hero's position at each pickup. If neither run
   carries the hero to the totem, report that before going on.
2. Before the first drop, both pit journeys (they share `dropOverPit`) stop new spawns with
   `nextSpawn = Number.POSITIVE_INFINITY`, as other specs do, and remove the enemies and pickups already there.
3. `dropOverPit` throws an error with the hero's position when the Puzzle scene is open or Game is paused. The
   test then stops at once with the reason, even if the cause is something else.

**Check:** in the container, on both phone projects:

- With a whirlwind and with a blue pickup placed beside the hero before step 2 of the scope runs, both journeys
  pass.
- With the puzzle opened on purpose, the test fails at once with the new error, not after 30 s.
- 30 repeats of both journeys pass. Repeats alone prove little, because the old test also passed 60 of 60.

The forced cases are temporary and don't go into the PR. Its description says how they went.

## Before the merge

- V1 to V3 done, as far as the user approved them.
- The second container run has a result. It tests a62dd99, and V1 to V3 change no game code, tests or installed
  packages, so it needn't be repeated for them.
- Green CI on the last commit. V1 changes `package.json`, so the shards run again.

After the merge, the user checks the Cloudflare build, already in STATUS. The wrangler lines are in the same log.
