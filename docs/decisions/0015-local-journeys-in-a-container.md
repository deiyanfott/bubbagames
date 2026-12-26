# 0015 Run local journeys and browser scripts in the pen-test container

Status: accepted (2026-12-23). The user asked for the container on 2026-12-21 and said go on
2026-12-23, after the spike and its recheck (see Spike results).

## Context

Chrome can't start inside the Claude Code sandbox, so every local journey run and browser script by
an agent has needed the sandbox turned off for that command. Those commands run test code, a dev
server and a browser with the user's own file access. The user's `pnpm dev` on port 5173 also
clashes with them.

The full local suite is 230 tests (this ADR first said 224). With one worker it takes about 13
minutes in desktop Chrome on the host and about 18 minutes in the container. On CI the
four shards took 8.1 to 9.7 minutes each, about 35 in total (ADR 0014, B5 and B6 results). Journeys
are sensitive to frame rate, and CI has run as low as about 15 fps.

The pen-test container (PR #33) already has most of what is needed. Its image holds the source, the
tests, `playwright.config.ts`, the Linux dependencies and Playwright's Chromium. The guard hook
already allows one command that runs any script from a mounted scratch folder in it, with no network.

**The container narrows the sandbox exception. It doesn't remove it.** The sandbox also blocks the
Docker socket, so `docker` commands still run with the sandbox off. What changes is that a few exact
commands, checked by the guard, cross the boundary, and the browser, the servers and the test code
run isolated.

This is developer tooling. The game, its stored data and docs/spec/privacy.md don't change. The
touch projects run in the container like the keyboard ones.

## Decisions

### 1. Share the pen-test image

| Option                                 | For                                                                                                         | Against                                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1. Share `bubbagames-pentest` (chosen) | It already holds everything a journey needs. One Dockerfile, one version check, no new build or run command | The name says pen test only. Both uses move the same tag                                                 |
| 2. A second image                      | A clear name. Free to differ from the pen test                                                              | Two Dockerfiles to keep in step, more disk, and more guard patterns, for an image with the same contents |

The pen test's guarantees stay as they are, because its Dockerfile steps, `.dockerignore`, run flags
and pre-flight don't change. If journeys ever need something the pen test must not have (network, an
extra mount, more files), make a second image then. Don't loosen this one.

The tag moves on each build. Build straight before each run, and don't build from two worktrees at
the same time. A container that is already running keeps the image it started with.

### 2. Copy the source at build time

| Option                                    | For                                                                                                                                        | Against                                                                                                                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Copy at build time (chosen)            | The allow list in `.dockerignore` decides what goes in. The container never sees the repo. Dependencies are the Linux ones by construction | A rebuild after each edit. Only the source copy and `pnpm build` run again, because the install layer is cached. About 4 s in the spike                                                                  |
| 2. Mount the repo read-only               | No rebuild                                                                                                                                 | Secrets, `.git`, `.claude` and HANDOVER.md become readable. The macOS `node_modules` must be hidden behind another volume. Vite, `tsc` and Playwright write to the app folder. Needs a new guard pattern |
| 3. Mount only `src` and `tests` read-only | No rebuild for most edits, and fewer files exposed                                                                                         | Mounts from the repo break a pen-test rule, need a new guard pattern, and miss edits to config files                                                                                                     |

Nothing new needs excluding. `.dockerignore` starts from "exclude everything", so HANDOVER.md, `docs`,
`.git`, `.claude`, `node_modules` and `.env` files are already out.

The fallback for a slow rebuild was a run script that copies changed files from the scratch folder
over the app's copy. It can test a mix of old and new files, and at about 4 s a rebuild it isn't
needed.

### 3. The existing command, with the arguments in a script file

Build, from the repo root:

```bash
docker build -f docker/pen-test/Dockerfile -t bubbagames-pentest .
```

Run:

```bash
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --shm-size 1g --memory 3g --pids-limit 512 -v <scratch>/<run>/pt:/work bubbagames-pentest bash /work/<script>.sh
```

Both are already allowed by the guard, character for character. `<scratch>` is the session's
scratchpad and `<run>` is any name, so each run can have its own folder. The last folder must be
called `pt`, because the guard pattern requires it.

| Option                                           | For                                                                                                                  | Against                                                                                                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Fixed command, arguments in a script (chosen) | No free text reaches the host shell. Covers journeys, env settings and browser scripts alike. No guard change to run | A small file to write for each run                                                                                                                             |
| 2. Playwright arguments in the `docker` command  | One line                                                                                                             | A `-g` text can hold quotes, `$()` or `;`. The guard would need a pattern for free text                                                                        |
| 3. A wrapper in `scripts/` that checks arguments | Short to type                                                                                                        | The guard reads only the command text, so it would see `node scripts/x.mjs` and not the `docker` call inside. Whoever edits the wrapper then decides what runs |

The script runs inside the container, where a shell mistake can reach only the scratch folder. A
journey script looks like this:

```bash
#!/usr/bin/env bash
set -o pipefail
pnpm exec playwright test king.spec.ts --project=gameplay -g "mini boss" --repeat-each=3 \
  --global-timeout=1200000 --output=/work/results 2>&1 | tee /work/run.log | tail -n 60
```

To test slow frames, add `export E2E_FRAME_MS=66` (or `E2E_CPU_THROTTLE`) before the Playwright line.
It works in every spec that takes `test` from `tests/e2e/fixtures.ts`, which is all but `production`.

The 20 minute limit above leaves only 2 minutes spare for a full suite in one container or a big
repeat run, so those use `--global-timeout=1560000` (26 minutes, the limit in the go table).

A builder's own browser script goes in the same folder as an `.mjs` file. The shell script has the
same first two lines, so a crash or a time-out isn't hidden by a pipe. It starts
`pnpm exec vite --port 5173 --strictPort &`, waits for it to answer, then runs
`timeout 5m node /work/<name>.mjs`. The `.mjs` file loads Playwright with `createRequire`, as shown in
`.claude/agents/pen-tester.md`, and saves screenshots to `/work`.

Traces of failed journeys land in `<scratch>/<run>/pt/results`, and the full output in `run.log`
beside it. The Playwright config takes no screenshots on failure, so the trace holds the pictures.

**No general bypass.** No file in the repo may call `docker`: no wrapper in `scripts/`, no
`package.json` script and no test. Agents type the exact commands above, so the guard sees every one.
A script that hides a `docker` call still fails inside the sandbox, because the socket is blocked.
The gap that remains is an agent running such a script with the sandbox off. The guard can't see
inside the script. Since 2026-12-24 it blocks such a command outside the sandbox (ADR 0004, amendment
on the guard, from the review of PR #47, sec #4).

### 4. Isolation: the pen-test flags, unchanged

No network, all capabilities dropped, `no-new-privileges`, the non-root `pwuser`, 3 GB of memory, 512
processes, no repo mount and one writable mount, the `pt` folder. The rest of the container's file
system can be written to, which Vite and `pnpm build` need, and is deleted when the run ends.

These flags cover runs, not builds. `docker build` has network access for the base image and the
packages, and it runs the branch's Dockerfile. The step that runs the branch's own code,
`pnpm build`, has no network (`RUN --network=none`), but a changed Dockerfile could undo that. Read a
fork's branch before building it.

3 GB is enough: the highest peak in the spike was 1.37 GB, and 1.49 GB in the recheck.

### 5. Speed: software drawing is fast enough

A Linux container on a Mac has no GPU, so Chromium draws in software (SwiftShader). This was the
biggest unknown, so the spike measured it first. The median was 59.5 to 60 fps in all five scenes,
against 60 on the host, with no launch flags. The slowest single second was 47 fps, in King Karrot's
arena.

### 6. One container at a time, or two shards of one run

Each container has its own ports, so two runs can't clash there. They do share the
machine's processor and memory, and two 3 GB containers are the most that fit. In the spike, two
side by side each kept at least 96% of their solo median frame rate. The full suite as two shards
took under 12 minutes, against about 18 in one container.

The rule, confirmed by the user on 2026-12-23, is one container at a time, except that `--shard=1/2`
and `--shard=2/2` of one run may go side by side. Build once, then start both, each with its own
`<run>` folder and script. The commands are the same, so the guard needs no change for this. Two
unrelated runs stay out, because only shards of one run were measured.

### 7. Host browser runs become the exception

People keep `pnpm test:e2e` on the host, and CI stays as it is. Agents use the container. Since
2026-12-24 the guard blocks a browser that an agent starts on the host (ADR 0004, amendment on the
guard). An agent may ask the user to run one with `!`, for one of these reasons:

- a failure that appears only in desktop Chrome
- frame or draw times that need the real GPU, such as performance figures for an ADR
- Docker can't run and the user doesn't want to wait

It is never an automatic fallback when Docker or a test fails.

### 8. Cleaning up

- `--rm` deletes each container when it ends.
- Every script has its own time limit: `--global-timeout` for Playwright, `timeout` for a Node script.
  When the script ends, the container ends, and the servers inside go with it. This matters because a
  container can outlive a `docker` command that was killed.
- Each task ends with `docker ps`, which must list no `bubbagames-pentest` container. If one is still
  there, it stops at its time limit, or the user stops it.
- Each rebuild leaves the old image behind without a name. A label on the image and one new guard
  pattern let agents delete those and nothing from other projects.
- `docker image rm bubbagames-pentest` is already allowed and removes the current image. The build
  cache is shared with other projects, so only the user clears it (`docker builder prune`).

## Hook change (approved by the user, 2026-12-23)

Running journeys needs no hook change. This one is for clean-up. In `.claude/hooks/guard.mjs`, add to
`DOCKER_ALLOWED`:

```js
/^docker image prune -f --filter label=bubbagames=pentest$/,
```

Change the block message to:

```js
'docker is limited to the commands in .claude/agents/pen-tester.md and .claude/rules/container-journeys.md.';
```

Update the comment above `mentionsContainerTool` to name both files. In `docker/pen-test/Dockerfile`,
add `LABEL bubbagames=pentest` before `CMD`.

In `.claude/hooks/hooks.test.mjs`, add to `allowed`:

```js
['a journey run in its own folder', bash(PROBE.replace('/scratchpad/pt', '/scratchpad/king/pt'))],
['pruning old pen-test images', bash('docker image prune -f --filter label=bubbagames=pentest')],
```

and to `blocked`:

```js
['an image prune with no filter', bash('docker image prune -f')],
['an image prune of every unused image', bash('docker image prune -a -f --filter label=bubbagames=pentest')],
['an image prune with another label', bash('docker image prune -f --filter label=other')],
['a chained image prune', bash('docker image prune -f --filter label=bubbagames=pentest; docker info')],
['a system prune', bash('docker system prune -f')],
['a build cache prune', bash('docker builder prune -f')],
['Playwright arguments after the script', bash(`${PROBE} -g "$(id)"`)],
['a repo mount', bash(PROBE.replace(/-v \S+/, '-v /Users/x/repo:/work'))],
```

Images built before the label exists don't match the filter. The user can remove those once with
`docker image prune`.

## Spike

This is the plan the spike followed, kept as written before the results.

Owner: `qa-tester`, with scripts in the scratchpad only. Every `docker` command is one the guard
already allows. They need the user's yes because `pen-tester` is the only agent cleared to run them
with the sandbox off today:

```bash
docker version
docker build -f docker/pen-test/Dockerfile -t bubbagames-pentest .
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --shm-size 1g --memory 3g --pids-limit 512 -v <scratch>/<run>/pt:/work bubbagames-pentest bash /work/<script>.sh
docker ps
docker image ls bubbagames-pentest
```

`<script>` is one of `preflight`, `fps`, `suite`, `repeat` or `trace`. Runs that can pass 10 minutes
start in the background, because a foreground command is cut off there.

1. `preflight`: the pen-test pre-flight, plus a check that `pwuser` can write to `/work` and that the
   dev server answers on `localhost:5173`.
2. `fps`: start Vite and open the Title, `?map=candy&level=6`, `?map=coral&level=6`,
   `?map=forest&level=5` and `?map=king`. Skip the first 120 frames, then count Phaser's
   `poststep` events in each second for 10 s. Record the median and slowest second for each, and
   whether Phaser uses WebGL or Canvas.
3. `suite`: the full suite, twice, each with `--global-timeout`. Record the time, every failure and
   `/sys/fs/cgroup/memory.peak`.
4. `repeat`: `king candy forest levels --repeat-each=3`. The filters also match the touch files.
5. `trace`: copy a spec from `/work` into the container's `tests/e2e` that saves a screenshot to
   `/work` and then fails on purpose. Run it, and check that the trace and the screenshot can be
   read on the host.
6. Rebuild time after a temporary one-line comment in `src/main.ts`, undone straight after. This is
   the spike's only repo edit and needs the user's yes. Without it, time the first real edit.
7. Two containers side by side: first the `fps` script in both, then `--shard=1/2` and
   `--shard=2/2`, twice.

For the host comparison, run the same `fps` script once in desktop Chrome with the sandbox off. This
needs its own yes from the user. If the answer is no, compare with the known figures only.

| Measure    | Host               | CI                              | Go when the container has                                                                                     |
| ---------- | ------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Frame rate | measured in step 2 | about 15 fps on a slow runner   | a median of 30 fps or more in every scene                                                                     |
| Full suite | about 13 min       | about 35 min across four shards | 26 min or less, both times                                                                                    |
| Failures   | none expected      | one retry allowed               | none across steps 3 and 4, or one that then passes 10 of 10 on its own                                        |
| Results    | on disk            | artifacts                       | a trace and a screenshot readable on the host                                                                 |
| Memory     | not limited        | not measured                    | a peak under 2.5 GB. Over that, ask the user about a separate pattern with a higher limit, then repeat step 3 |
| Rebuild    | none               | not relevant                    | 60 s or less. Over that, use the copy-over fallback in decision 2                                             |

**Go:** the first four rows all pass. **Two at once** is allowed later only if each container keeps 90%
of its solo frame rate and neither run has a failure.

**No-go:** any of the first four fails. Allow one attempt to fix it with Chromium launch flags inside
the scratch script, then stop. Don't loosen journeys or raise time limits to get a pass. The user then
chooses between two outcomes:

- Partial (recommended): use the container for browser scripts, screenshots and single spec files that
  passed in it. The full suite runs on CI, or on the host, run by the user.
- Drop it: this ADR becomes rejected, with the figures kept, and host runs stay as they are.

## Spike results (2026-12-23)

Run on the code of `main` at 043232a. Frame rates are the median, then the slowest second:

| Scene         | Container | Host (desktop Chrome) |
| ------------- | --------- | --------------------- |
| Title         | 59.5 / 58 | 60 / 59               |
| Candy level 6 | 60 / 52   | 60 / 59               |
| Coral level 6 | 60 / 56   | 60 / 59               |
| Forest 5      | 59.5 / 53 | 60 / 59               |
| King          | 60 / 47   | 60 / 59               |

Phaser used WebGL in both, drawn by SwiftShader in the container and Metal on the host.

| Measure    | Result                                                                               | Go rule |
| ---------- | ------------------------------------------------------------------------------------ | ------- |
| Frame rate | Lowest median 59.5 fps                                                               | Pass    |
| Full suite | 17.8 and 18.0 min. Each time 221 passed, 1 failed, 8 skipped                         | Pass    |
| Failures   | One test, in both suite runs. It failed 10 of 10 on its own. None in the repeat step | Fail    |
| Results    | Trace and screenshot both readable on the host                                       | Pass    |
| Memory     | Peaks of 1.37 and 1.33 GB (suite) and 1.28 GB (repeat). No out-of-memory kills       | Pass    |
| Rebuild    | About 4 s, the sum of the build's step times                                         | Pass    |

The repeat step had 162 passed, 0 failed and 12 skipped in 17.6 min.

**Two at once:** each container kept at least 96% of its solo median frame rate. Shards 1/2 and 2/2
took 11.6 and 8.7 min, then 11.8 and 8.9 min, at 1.30 GB each at most. The only failure was the one
below.

**The failure:** `tests/e2e/diag.spec.ts:83` on `phone-portrait` taps the centre of the diagnostics
panel. The container's `monospace` font is WenQuanYi Zen Hei Mono, which makes the panel 360 by
292.75 px and puts its centre in the joystick zone. The game is right, and the test depends on the
font. The one attempt with a launch flag (`--font-render-hinting=none`) changed nothing.

**Verdict before the recheck: no-go** under the rules above, because of that one test.

On 2026-12-23 the user approved fixing the test and checking again, instead of choosing an outcome
then. The assertions stayed the same, and only the tap point changed, to one that doesn't depend on
the font. The recheck in the container was that test 10 times, then the full suite once as two shards
side by side.

**Recheck result (2026-12-23, 4a77d3f): every row of the go table now passes.** The test passed 10 of
10, and all of `diag.spec.ts` passed on both phone projects (16 of 16), at 1.49 GB at most. The full suite as two shards
side by side had 222 passed, 0 failed and 8 skipped, in 11.4 and 7.9 min, at 1.30 GB each at most.
With the panel made to take touches on purpose, the test failed. It hasn't run with the host's or
CI's fonts yet. The PR's CI run covers that.

**Decision: go** (user, 2026-12-23). It covers the container for agents' journeys, two shards of one
run side by side, the clean-up command in the guard hook, and the changes to the agent instructions
and `CLAUDE.md`.

## Build plan

One PR from `test/container-trial`, title `test: run local journeys in the pen-test container`. It
touches `docs/`, `.claude/`, `docker/`, Markdown files and two files in `tests/e2e`. Because of
those two, CI runs the journeys on it (ADR 0011).

| Step | Owner                               | Files                                                                      | Acceptance check                                                                                                         |
| ---- | ----------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| J1   | `qa-tester`                         | Scratchpad only                                                            | Every figure in the spike table is reported                                                                              |
| J1b  | `test-writer`, then `qa-tester`     | `tests/e2e/diag.spec.ts`, `tests/e2e/touch-helpers.ts`                     | Same assertions. The recheck under Spike results has run and its figures are reported                                    |
| J2   | `architect`, then the user          | This ADR, `docs/STATUS.md`                                                 | Spike and recheck results are recorded here. The user said go on 2026-12-23                                              |
| J3   | `game-dev`                          | `docker/pen-test/Dockerfile` (the label)                                   | `pnpm check:docker` passes and the image builds                                                                          |
| J4   | Main session (approved by the user) | `.claude/hooks/guard.mjs`, `.claude/hooks/hooks.test.mjs`                  | `pnpm test:hooks` passes, and the labelled prune case failed before the change                                           |
| J5   | Main session (approved by the user) | The `.claude/` files and `CLAUDE.md` listed below                          | The commands in `container-journeys.md` pass the guard exactly as written                                                |
| J6   | `game-dev`                          | `README.md`                                                                | It says people keep `pnpm test:e2e`, and agents use the container                                                        |
| J7   | `architect`                         | `docs/spec/deployment.md`, the `codebase-overview` skill, `docs/STATUS.md` | They match what was built                                                                                                |
| J8   | `qa-tester`                         | None                                                                       | Following only `container-journeys.md`, it runs one spec file and takes one screenshot, prunes, and `docker ps` is empty |
| J9   | Main session                        | `docs/reviews/`                                                            | `/review`, triage and `/spec-sync`. Ask the user whether to include `pen-tester`                                         |

No unit test or journey is added, and J1b changes one. The hook tests cover the only new logic, and
J8 checks the instructions.

The PR #47 review added two settings, approved by the user on 2026-12-23: Claude asks before
`pnpm test:e2e` on the host, and before an edit to `docker/` or `.dockerignore`.

### Agent rules in J5

- `.claude/rules/container-journeys.md` (first a section of `testing.md`, moved by the PR #47 review so
  unit test sessions don't load it): the two commands, the
  script template, the browser script steps, the time limits, the clean-up, how many containers may
  run at once (decision 6), no `docker` calls in repo files, and when a host
  run is allowed. It also says that a full suite starts in the background, and that a journey must not
  depend on text size. It is the only copy. The files below point to it.
- `.claude/agents/qa-tester.md`: replace "run with `pnpm test:e2e`" with a pointer to that section.
- `.claude/agents/test-writer.md` and `.claude/agents/game-dev.md`: one line each, for browser checks
  and screenshots.
- `.claude/agents/output-summariser.md`: it may run the container commands, always builds first, and
  reads `run.log`. It writes the script file with Bash, because it has no Write tool.
- `.claude/skills/review/SKILL.md`: step 2 asks for the journeys in the container.
- `.claude/agents/pen-tester.md`: one line saying that the image is shared, and to rebuild it before a
  pen test. It may also run the clean-up command. Its other commands and limits stay as they are.
- `CLAUDE.md`: a note beside `pnpm test:e2e` that agents use the container.

## Consequences

- Journeys run in Playwright's Linux Chromium, closer to CI than desktop Chrome is. A bug that shows
  only with a real GPU or in branded Chrome can be missed, so the real-device checks still matter.
- The container's fonts differ from the host's, so text and anything sized by it can be larger or
  smaller there. A journey must not depend on text size, for example by tapping the centre of a panel
  that grows with its text.
- Each edit needs a rebuild before a rerun, about 4 s in the spike. A forgotten
  build tests old code, so the rule is to build before every run.
- Files in the `pt` folder are written by the container. Read them, but never run them on the host.
- A Playwright bump changes the tag and downloads a new base image. `pnpm check:docker` already catches
  a mismatch in the tag. Since 2026-12-26 the image is also pinned by its digest, and with both only the digest
  counts. `check:docker` can't tell whether the two belong together, so change them together: put in the new
  tag without a digest, build once, and copy the `sha256:` value that the build prints after the tag.
