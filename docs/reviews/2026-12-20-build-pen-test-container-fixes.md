# Fix list: pen-test container (2026-12-20)

Triage of the review of `build/pen-test-container` (PR #33). Background: ADR 0004 point 4 (run
`pen-tester` inside a container or VM).

5 FIX NOW (P1 to P5), 1 FIX LATER, 4 REJECT. All five lenses CONCERNS with no critical or high
finding. No privacy or security FAIL.

Finding ids refer to the review: code #n, security #n, perf #n, tests #n, privacy #n. Duplicates
are merged: the Playwright and pnpm version drift (code #1, tests #1, tests #2, security #3) and
the `.dockerignore` gaps (code #2, privacy #1, privacy #2, security #5, perf #4, tests #3).

Order: test-writer does P1 first. game-dev then does P2 and P3 (P3 adds the CI step for the P1
script). P4 is the user's and gates the next `pen-tester` run, not the merge of PR #33. P5 is
text written here, applied to `.claude/agents/pen-tester.md` by the coordinator, because the
architect may only edit `docs/`. No coverage threshold may go down.

Checks that need Docker (P2, P5) are run by the coordinator session with the sandbox off, the same
way as the PR smoke run. Builders can't reach the Docker socket from the sandbox.

## Questions for the user

1. P4 is a new rule in `.claude/hooks/guard.mjs` and `.claude/hooks/hooks.test.mjs`, which only
   you edit. Will you add it as written below? Until it lands, the container flags are only an
   instruction, so the plan is that `pen-tester` does not run until P4 is in. Merging PR #33 does
   not wait for it.

## FIX NOW

### P1. Version match check for the pen-test image (code #1, tests #1, tests #2, security #3 part)

- Owner: test-writer
- Files: new `scripts/docker-versions.mjs`, new `scripts/check-docker-versions.mjs`, new
  `scripts/docker-versions.test.mjs`, new `scripts/check-docker-versions.test.mjs`,
  `package.json` (script `check:docker` only), `vitest.config.ts` (coverage exclude),
  `scripts/README.md`
- Fix: follow the `bundle-size` pattern from the CI bundle size fix list (C2, C3).
  - `docker-versions.mjs` exports `checkDockerVersions({ dockerfile, lockfile, packageJson })`
    with TSDoc. It takes the three file contents as strings and returns a list of problems (empty
    when all match). It never reads files or exits.
    - Playwright: the `FROM` line must be
      `mcr.microsoft.com/playwright:v<X>-noble`, optionally followed by `@sha256:<64 hex>` so a
      later digest pin (FIX LATER) doesn't break the check. `<X>` must equal the one
      `@playwright/test` version in the lockfile's package keys. No key, or more than one distinct
      version, is a problem of its own.
    - pnpm: the `npm install --global pnpm@<Y>` line must match `packageManager` in
      `package.json`, ignoring any `+sha512...` suffix.
    - Each message names both versions and the file to change.
  - `check-docker-versions.mjs` is a thin entry: reads `--dockerfile=`, `--lockfile=` and
    `--package=` (defaults: the real files, relative to the script), prints each problem, sets
    `process.exitCode` to 1 if there is any. `package.json` gains
    `"check:docker": "node scripts/check-docker-versions.mjs"`.
  - Unit tests (strings, no files): all match passes. Tag 1.66.0 with lockfile 1.67.0 fails and
    names both. pnpm mismatch fails. A digest suffix passes. A missing `FROM`, a missing pnpm
    line, no `@playwright/test` key and two distinct versions each fail with their own message.
  - Spawn test: two `spawnSync(process.execPath, [script, ...flags])` cases on temp files, a
    mismatch exits 1 and a match exits 0.
  - `vitest.config.ts`: exclude `scripts/check-docker-versions.mjs` from coverage like the bundle
    entry. `scripts/**/*.mjs` is already included.
  - `scripts/README.md`: what the check does, and that a Playwright bump from Dependabot fails it
    until the same PR bumps the Dockerfile tag.
- Check: `pnpm lint`, `pnpm test:coverage` and `pnpm check:docker` pass on the branch. Changing
  the tag to `v1.65.0-noble` by hand makes `pnpm check:docker` exit 1 with both versions in the
  message (revert after).

### P2. Dockerfile and `.dockerignore` (code #2, #5, #6, privacy #1, #2, #3, security #5, perf #2, #4, #5 part, tests #3)

- Owner: game-dev
- Files: `docker/pen-test/Dockerfile`, `.dockerignore`
- Fix:
  - `.dockerignore` becomes an allow list. Everything is excluded, then only the files that
    `pnpm install`, `pnpm build` (`tsc --noEmit` reads `src`, `tests` and `*.config.ts`) and
    `serve-dist.mjs` need are let back in. The deny lines at the end win over the allow lines, so
    no secret comes back in from inside an allowed folder. Use this content, with a short comment
    on top saying why it is an allow list:

    ```
    *
    !package.json
    !pnpm-lock.yaml
    !pnpm-workspace.yaml
    !index.html
    !tsconfig.json
    !*.config.ts
    !src
    !public
    !tests
    **/.env
    **/.env.*
    **/.dev.vars*
    **/*.local
    **/*.pem
    **/*.key
    **/*.p8
    **/.DS_Store
    ```

    This leaves out `docs/` (privacy #3, perf #2), `.wrangler`, `.npmrc`, logs, caches and editor
    folders without naming them.

  - Dockerfile, `FROM` comment (code #1): the tag must equal the locked `@playwright/test`
    version, and `pnpm check:docker` (P1) fails CI when it doesn't.
  - Dockerfile, pnpm comment (code #6): replace the Corepack sentence. Say that pnpm is installed
    globally at the `packageManager` version (checked by `pnpm check:docker`), that one pinned
    install at build time works on whatever Node the base image ships, with or without Corepack,
    and that the run needs no network.
  - Dockerfile: `pnpm install --frozen-lockfile --ignore-scripts`, as in CI (perf #5 part).
  - Dockerfile, `CMD` (code #5): `CMD ["bash"]`. Every run passes its own command, and the old
    default served on `127.0.0.1` inside the container where `-p` can't reach it.
- Check: `pnpm check:docker` passes. Coordinator: `docker build` succeeds, and
  `docker run --rm --network none bubbagames-pentest bash -c 'ls -A /home/pwuser/app'` lists only
  the allowed entries plus `node_modules` and `dist` (no `docs`, `.git`, `.claude`, `scripts`,
  `HANDOVER.md`).

### P3. CI: skip e2e for image-only changes, run the version check (perf #1, P1 follow-up)

- Owner: game-dev, after P1
- Files: `.github/workflows/ci.yml`
- Fix:
  - The e2e skip filter becomes
    `grep -vE '^(docs/|\.claude/|docker/)|\.md$|^LICENSE$|^\.dockerignore$'`. Nothing in CI or the
    deploy uses the image.
  - The `check` job gains `- run: pnpm check:docker` after `pnpm check:bundle`. The `check` job
    runs on every change, so a Dockerfile edit still gets its version check while the e2e shards
    skip.
- Check: `pnpm format:check` passes. On the PR, a push touching only `docker/` or `.dockerignore`
  lists the files and skips the shards, and `check` runs `pnpm check:docker`.

### P4. Guard hook rule that holds `docker` to the documented commands (security #1, #2, #6 part)

- Owner: the user (`.claude/hooks` is not writable by agents)
- Files: `.claude/hooks/guard.mjs`, `.claude/hooks/hooks.test.mjs`
- When the rule applies: split the Bash command on whitespace and on `; & | ( ) $` backtick,
  single and double quotes and newlines. The rule applies if any token is `docker`, `podman` or
  `nerdctl`, ends in `/docker`, or starts with `DOCKER_`. This catches `bash -c "docker ..."`,
  `/usr/local/bin/docker` and `DOCKER_HOST=...`, but not `git add docker/pen-test/Dockerfile`,
  `cat .dockerignore` or `pnpm check:docker`.
- What it allows: trim the command and collapse runs of spaces to one. It must then fully match
  one of these, or the hook blocks with "docker is limited to the pen-test commands in
  .claude/agents/pen-tester.md". A full match rejects chaining, pipes, redirects and
  substitutions without a separate check, because none of those characters is in the patterns.

  ```
  ^docker (version|info)$
  ^docker image (ls|rm) bubbagames-pentest$
  ^docker build -f docker/pen-test/Dockerfile -t bubbagames-pentest \.$
  ^docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --shm-size 1g --memory 3g --pids-limit 512 -v (/(private/)?tmp/claude-[0-9]+/[A-Za-z0-9._/-]+/pt):/work bubbagames-pentest bash /work/[A-Za-z0-9_-]+\.sh$
  ^docker run --rm --cap-drop ALL --security-opt no-new-privileges --memory 3g --pids-limit 512 bubbagames-pentest pnpm audit( --audit-level=(low|moderate|high|critical))?$
  ```

  For the probe run, also block if the captured mount path has a `..` segment or `//`.

- Tests in `hooks.test.mjs`:
  - Allowed: each pattern above, the probe run with both a `/private/tmp/claude-501/...` and a
    `/tmp/claude-501/...` scratch path.
  - Blocked: the probe run with `--privileged` added, with `--network host`, or with no
    `--network` flag. `-v /var/run/docker.sock:/var/run/docker.sock`, `-v /Users/x:/work`,
    `-v /tmp/claude-501/../../Users/x/pt:/work`. The probe run followed by `; curl ...` or
    `&& rm -rf ~`. `docker exec ...`, `docker compose up`, `bash -c "docker run --privileged
bubbagames-pentest"`, `/usr/local/bin/docker info`, `DOCKER_HOST=tcp://x docker info`,
    `podman run x`.
  - Not touched by the rule: `git add docker/pen-test/Dockerfile`, `cat .dockerignore`,
    `pnpm check:docker`.
- Effect: applies to every Claude session in this repo, not only `pen-tester`. Docker run from
  your own terminal is not affected. Since `--network none` is now enforced, the probes inside
  `/work/*.sh` stay local even though the hook can't see into the script (security #2).
- Check: `pnpm test:hooks` passes.

### P5. `pen-tester.md` wording, pre-flight and codebase overview (code #3, #4, #7, tests #3, #4, privacy #3, #4, security #6)

- Owner: architect (text below), applied to `.claude/agents/pen-tester.md` by the coordinator.
  The `codebase-overview` row for `docker/pen-test/` is done in this triage.
- Files: `.claude/agents/pen-tester.md`, `.claude/skills/codebase-overview/SKILL.md` (done)
- Scope section, last bullet (code #3). Replace with:

  > Run every probe inside the pen-test container (below), never on the host. If Docker isn't
  > running or the image won't build, stop and report it. Don't fall back to the host.

- Container section, the sandbox bullet (code #3). Replace with:

  > The sandbox blocks the Docker socket, so the `docker` commands in this section, and only
  > those, run with the sandbox off. Run nothing else with the sandbox off, and never turn it off
  > as a fallback when Docker or a probe fails. The guard hook rejects any other `docker`
  > command.

  The last sentence goes in once P4 has landed.

- Container section, the browser check sentence (code #4). Replace
  "Use `require('@playwright/test').chromium` for browser checks." with:

  > For browser checks write an `.mjs` probe in the same folder and run it from the shell script
  > with `node /work/<probe>.mjs`. Node looks for packages next to the script (`/work`), not in
  > the app, so load Playwright from the app folder:
  >
  > ```js
  > import { createRequire } from 'node:module';
  > const require = createRequire('/home/pwuser/app/package.json');
  > const { chromium } = require('@playwright/test');
  > ```

- Container section, the `pnpm audit` bullet (security #6, privacy #4). The command gains
  `--memory 3g --pids-limit 512` after `no-new-privileges`, to match P4. Add: "It sends the
  dependency names and versions from the lockfile to the npm registry, nothing else."
- Container section, a new bullet (privacy #3): "Never push, tag for a registry or share the
  image. It holds the game source and the build."
- A new subsection "Pre-flight" before "What to test" (tests #3, #4):

  > Before any probe, run `/work/preflight.sh` with the probe flags and stop the pen test if any
  > step fails. It checks that:
  >
  > - the user is not root: `test "$(id -u)" != 0`
  > - networking is off: no routes apart from loopback (applied as a `/proc/net/route` and
  >   `/proc/net/ipv6_route` check, because Docker Desktop shows idle tunnel devices even with
  >   `--network none`)
  > - no secrets or repo data are in the image: no `.git`, `.claude` or `docs` in
  >   `/home/pwuser/app`, and `find /home/pwuser/app -path '*/node_modules' -prune -o \( -name
'.env*' -o -name '.dev.vars*' -o -name '*.pem' -o -name '*.key' -o -name '*.p8' \) -print`
  >   prints nothing
  > - after `node tests/e2e/serve-dist.mjs 4173 &`, a `fetch('http://127.0.0.1:4173/')` from
  >   Node returns 200
  > - a probe loaded as above launches Chromium, opens the page and records no page errors

- Check: coordinator runs the pre-flight once in the container built from P2, and it passes,
  which also proves the `createRequire` form works. `/spec-sync` finds no drift between
  `pen-tester.md`, the Dockerfile and P4.

## Decisions

- Version drift (P1): a check in CI rather than `pnpm exec playwright install chromium` in the
  image. Installing a newer Chromium on an older base image can miss the system libraries that
  version needs, and it downloads about 150 MB on every build. No Dependabot `docker` entry: it
  would bump the tag in a PR of its own, which the P1 check would fail until the lockfile caught
  up. The npm bump PR fails the check instead, and the same PR fixes the tag.
- `.dockerignore` (P2): an allow list. A deny list has to grow with every new local tool, and
  each review of this PR found a different missing entry. The allow list fails closed: a file
  the build needs and the list misses breaks `docker build` loudly instead of leaking.
- Guard rule (P4): FIX NOW and not deferred. `docker` runs with the sandbox off, so the container
  flags are the only thing between a probe and the host or the internet. A full-match allow list
  of five commands is short, easy to test and can't be widened by adding flags.
- CLAUDE.md Layout (code #7): not changed. Layout lists the folders everyday work touches and is
  loaded into every session. `docker/pen-test/` is used at release time only, so it is listed in
  the `codebase-overview` skill instead, which `/spec-sync` checks.

## FIX LATER (added to docs/STATUS.md)

| Id                 | Finding                                     | Where it goes                                                                     |
| ------------------ | ------------------------------------------- | --------------------------------------------------------------------------------- |
| security #3 digest | Base image pinned by tag, not by `@sha256:` | Deferred from the PR #33 review, before the next pen test after a Playwright bump |

## REJECT

- code #7: see Decisions. Covered by the `codebase-overview` row.
- security #4: `pnpm@10.28.0` is pinned exactly and npm checks the tarball against the registry's
  sha512. A `+sha512` hash in `packageManager` would also change Corepack for every developer for
  little gain on a local-only image.
- perf #3: a BuildKit cache mount saves one download per lockfile change on a run made once per
  release. Not worth the extra Dockerfile syntax.
- perf #5 image size: the Playwright image is what gives Chromium its matching system libraries.
  A slimmer base means maintaining those by hand. The `--ignore-scripts` part is fixed in P2.
