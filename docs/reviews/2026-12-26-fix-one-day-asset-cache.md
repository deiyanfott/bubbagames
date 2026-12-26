# Review: one-day cache for `/assets/` (PR #68)

Branch `fix/one-day-asset-cache` against `main` (adce18b), at 2ae2eaa, on 2026-12-26.

| Lens         | Verdict | Critical | High | Medium | Low |
| ------------ | ------- | -------- | ---- | ------ | --- |
| Code quality | PASS    | 0        | 0    | 0      | 3   |
| Security     | PASS    | 0        | 0    | 0      | 2   |
| Performance  | PASS    | 0        | 0    | 0      | 2   |
| Test quality | PASS    | 0        | 0    | 0      | 2   |
| Privacy      | PASS    | 0        | 0    | 0      | 0   |

Skipped: `pen-tester` (user).

Test data: 1529 unit tests passed with 100% coverage, and `production.spec.ts` in the container passed 12 of 12.
The full journeys were still running in CI (run 51931408337) when the reviewers read the diff. It ended green:
267 passed, 13 skipped, no retries.

The reports are unchanged, except that paths are relative to the repo and headings are one level lower.

## Code quality

### Verdict: PASS

The rule, the spec and the production journey all say `public, max-age=86400`. I read the code and docs but ran no tests, and I judged browser and Cloudflare behaviour from general knowledge.

**Dropping `immutable`:** the right call. With `immutable`, a browser that honours it would reuse a kept 404 even on a reload until the day was over. Without it, a repeat visit within the day still makes no request. After that, an unchanged file should cost one small check per file.

### Findings

| #   | Severity | File:line                     | Issue                                                                                                                                                                                                                                                                                                                                                                   | Suggested direction                                                                                            |
| --- | -------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/spec/deployment.md:52    | "a missing file under `/assets/` is a 404 with the same rule" is stated as fact. Lines 33 to 38 say 404 behaviour comes from public code and a local run, and is not proven for the live site. Those lines cover only the security headers. The local check of the cache rule is recorded only in STATUS.md:25-26, a phase section that gets condensed after the merge. | Say in the spec that this was seen with `wrangler dev` on a local build, and that the live site was not asked. |
| 2   | low      | docs/spec/deployment.md:53-55 | "the game may not start until it expires" leaves out the way round it. The `immutable` sentence suggests that any reload now clears a kept 404. That depends on the browser: Chrome's normal reload can reuse fresh scripts from its cache, and a hard reload bypasses it. I did not test this.                                                                         | Add that a hard reload fetches the file again, and that a normal reload does so only in some browsers.         |
| 3   | low      | docs/STATUS.md:26             | "so a browser could keep it for a year" describes the old rule in the same tense as the present facts beside it.                                                                                                                                                                                                                                                        | "so under the old rule a browser could keep it for a year".                                                    |

**Checked, no finding**

- **Old value elsewhere:** no current spec, README, rule, agent, skill, config or test still names it. It remains only in dated reports under `docs/reviews/`, which are history. The other `31536000` values are Strict-Transport-Security and are correct.
- **Earlier decision:** `docs/reviews/2026-12-20-feat-mossvine-wilds-fixes.md:206` rejected this same point as harmless, because a real file never shares a missing file's URL. That misses a new file requested before Cloudflare has it, which is the case this PR covers. The old report needs no edit.
- **Test server:** `tests/e2e/serve-dist.mjs` skips the new `#` comment between the rules and applies the `/assets/*` rule, so the journey reads the real value.
- **Writing style:** I found no breaches in the changed prose.
- **STATUS.md:55-56 (first `pnpm exec wrangler deploy`):** still open in this diff. Not counted, since you said the next commit closes it.

### Notes for architect

Nothing blocks the merge. Finding 1 is the one worth fixing, because the spec should carry its own evidence. All three are wording edits that can go in the commit that closes the deploy item.

## Security

### Verdict: PASS

No critical, high or medium findings. By reading only: I ran no tests or build, and contacted neither the live site nor Cloudflare.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                       | Issue                                                                                                                                                                                                                                                                                           | Why it matters                                                                                                                                                                                                                           |
| --- | ----------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | docs/spec/deployment.md:52      | The spec doesn't say the shorter time covers only responses sent after this deploy. Copies a browser already stored, including any 404, keep the old one-year rule. Rolling back to a version from before this PR should also bring the old rule back, because `_headers` ships with the build. | After such a rollback, a missing asset could again be kept for a year, and going forward again doesn't clear it from browsers. One sentence beside "Roll back from the Worker's Deployments tab" (line 27) would cover it.               |
| 2   | low                                 | tests/e2e/production.spec.ts:56 | The asset test checks only `Cache-Control`. The security headers are checked on `/` (line 42) and `/no-such-page` (line 49), never on a path that also matches `/assets/*`. No journey requests a missing `/assets/` file, which is the reason for this PR.                                     | A later edit to the `/assets/*` block that overrides a security header would pass. Calling `expectSecurityHeaders` on the asset response, and checking a missing `/assets/` path, would close both gaps. This gap existed before the PR. |

### What was checked

- **Security headers and CSP:** the diff leaves the whole `/*` block in `public/_headers` (lines 2 to 10) unchanged. The production journey still compares the full CSP.
- **Comment line (`public/_headers:12`):** safe. The parser in the installed wrangler (`node_modules/wrangler/wrangler-dist/cli.js:69995`) trims each line and skips any that start with `#`, before it looks for paths or colons. The quotes, brackets and `/` in the comment have no effect. The comment doesn't end or alter the `/*` rule. `tests/e2e/serve-dist.mjs:22` skips it the same way.
- **Both rules on an asset:** in the local asset worker bundled with miniflare (`assets.worker.js:529`), every matching rule is applied. `/assets/*` sets only `Cache-Control`, so the `/*` headers still apply. The function never looks at the status, which fits the spec's claim about 404s. The live service running the same code is not proven, as the spec already says.
- **Rollbacks:** no new stale-file risk. `index.html` has no custom cache rule, and the local asset worker's default is `public, max-age=0, must-revalidate` (line 459), so browsers check for the current page and then ask for that version's hashed files. A 404 stored under the new rule is fresh for at most a day.
- **Stale files:** hashed names mean a cached good file doesn't stand in for a different build's file. After a day the browser can revalidate with the ETag.
- **Other areas:** no change to dependencies, workflows, `wrangler.jsonc`, `.claude/`, game code or URL parameters, and no secrets in the diff.

### Notes for architect

Nothing blocks the merge. Finding 1 is a one-sentence spec fix that fits this PR. Finding 2 is a small test addition that can go here or later.

## Performance

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                          | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Estimated impact                                                                                                                                                                                                                                   |
| --- | ----------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | docs/spec/deployment.md:81-82      | "The cost is small" is right, but it doesn't say what the player pays: the first visit after a day waits for the checks before the game starts. The files are hashed, so "downloads it again only if it did" is also loose. A changed file gets a new name and is fetched as a new file whatever the cache time. Suggested wording: "after a day the browser checks each file before the game starts, about one round trip, and gets a short 304 reply when it still has the file." | Three small conditional requests (index.js, phaser.js, CSS). `dist/index.html` lists all three, so they can go out in parallel: about one extra round trip, roughly 50 to 300 ms on mobile (estimate, not measured). No extra cost within the day. |
| 2   | low                                 | tests/e2e/production.spec.ts:56-63 | The small cost depends on the server sending an `ETag` and answering `If-None-Match` with a 304. No e2e test checks this. From general knowledge, Cloudflare static assets do both, but I did not run it. Optional: one local `wrangler dev` check, or an assertion in this journey.                                                                                                                                                                                                | If revalidation failed, a returning player would download about 481 kB gzip again after a day (68.10 + 412.65 kB, plus CSS).                                                                                                                       |

No runtime, memory, GPU texture, bundle or dependency change. The CI change is one edited assertion, so no added time.

**Running cost:** no meaningful change. From general knowledge, not looked up today, Cloudflare doesn't bill or cap requests for static assets, and this Worker has no server code (`wrangler.jsonc` has only `assets`). The PR adds no extra builds beyond its own merge.

**Other claims in the spec:** the `immutable` explanation is correct. A 404 with `max-age=86400` can be stored by the browser, so the change cuts the worst case from a year to a day but does not remove it. The spec says this honestly ("until it expires").

**Not checked:** the live site (not allowed), real 304 replies, and startup time on a device.

### Notes for architect

Nothing blocks the merge. Fix the wording in finding 1 if the spec is being touched anyway, and treat finding 2 as optional. I would not add `stale-while-revalidate` to save the round trip, because it could also serve a stored 404 past the day.

## Test quality

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                          | Gap                                                                                                                                                                                                                                                                                                                                             | Test that should exist                                                                                                                                                                                                                                 |
| --- | ----------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low                                 | tests/e2e/production.spec.ts:60-62 | The cache test never checks the status. By this PR's own reasoning a 404 under `/assets/` gets the same `Cache-Control`, and `serve-dist.mjs` sets the rules on 404s too. If the script file were missing, this test would still pass. The gap was there before this PR. The "loads the game" journey should catch a missing script separately. | Add `expect(res.status()).toBe(200)` before the header check.                                                                                                                                                                                          |
| 2   | low                                 | tests/e2e/production.spec.ts:49-54 | The reason for the change, a missing file under `/assets/` getting the one-day rule, has no journey. The 404 test asks only for `/no-such-page`, which the `/assets/*` rule doesn't match.                                                                                                                                                      | Optional: request `/assets/no-such-file.js`, then expect 404 and `public, max-age=86400`. It would run against `serve-dist.mjs`, so it guards our rule and local server, not Cloudflare's behaviour. The evidence for that is the manual wrangler run. |

The changed value itself is well tested. The assertion compares the whole header with `toBe`, so a return to one year or to `immutable` fails it.

Coverage, from the figures supplied for 2ae2eaa (I did not run it): 100% statements (1377), branches (798), functions (347) and lines (1197), with 1529 tests passed in 33 files. `vitest.config.ts` is not in the diff, so `coverage.exclude` did not grow and no threshold was lowered. All thresholds read 100. No `src/` file changed, so no unit test is missing, and touch and keyboard are not affected.

Also supplied, not run by me: `production.spec.ts` in the container, 12 of 12 passed, and `check:shards`, 280 tests each in one shard. The full journeys (CI run 51931408337) were still running, so their result is unknown and this verdict does not count them as passed.

### Notes for architect

Finding 1 is a one-line fix and worth taking. Finding 2 is optional. Neither blocks the merge, but the full journeys in CI still need to pass.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line | Data involved | Issue       | Fix direction |
| --- | ----------------------------------- | --------- | ------------- | ----------- | ------------- |
| -   | -                                   | -         | -             | No findings | -             |

### Notes for architect

- **Storage:** the diff changes no game code and adds no localStorage, sessionStorage, IndexedDB or cookies. The browser's HTTP cache holds the same game files as before, for less time. It is not in the privacy.md inventory and doesn't need to be, because it holds no player data.
- **Network:** no new call from game code. A search of `src/` found fetch, XHR, WebSocket, beacon and dynamic import only in test files. After a day the browser may recheck a cached file with the same Cloudflare host while loading the page. This fits privacy.md, Network ("no network requests after the page loads").
- **What the recheck sends:** the normal request details plus, if the server gave one, the file's validator (such as an ETag). I expect that validator to describe the file and not the player, but I didn't inspect a response. Cloudflare may see more asset requests from returning players. privacy.md, Hosting already covers its handling of requests.
- **Headers:** the only rule changed in `public/_headers` is the `/assets/*` cache rule. The CSP, `Referrer-Policy: no-referrer` and Permissions-Policy are untouched.
- **Cloudflare settings:** `wrangler.jsonc` is unchanged and sets no logging or analytics.
- **Spec:** privacy.md needs no edit.
- **Checked by reading only:** I ran no tests or build, and didn't check the Cloudflare dashboard or the live site.
