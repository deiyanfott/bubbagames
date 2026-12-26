# Fix list: one-day cache for `/assets/` (2026-12-26)

Triage of docs/reviews/2026-12-26-fix-one-day-asset-cache.md (`fix/one-day-asset-cache`, PR #68, at 2ae2eaa).
**Approved by the user on 2026-12-26: F1 to F3 and both rejections.**

The report has 9 findings, all low: 7 FIX NOW (one of them in part), none for later and 2 REJECT. Four of them
are about one paragraph of the spec, so the fixes are three small steps, F1 to F3. No step changes `src/`,
`public/_headers`, `ci.yml` or the number of tests. The architect read the files behind each finding and ran
nothing.

## Questions for the user

1. **May F1 to F3 go ahead, with the two rejections?** Answered: yes (user, 2026-12-26). Nothing here blocks the merge, but F1
   puts the evidence and the limits of the new rule in the spec.

## Decisions

| Finding     | Severity | Decision        | Reason                                                                                                                                                                                                                           |
| ----------- | -------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| code #1     | low      | FIX NOW         | True. The spec states the 404 rule as a fact, and only STATUS.md says how it was seen (F1)                                                                                                                                       |
| code #2     | low      | FIX NOW         | True. The text suggests that any reload clears a kept 404 (F1)                                                                                                                                                                   |
| security #1 | low      | FIX NOW         | True. `_headers` ships with each version, so a rollback past this PR brings the year back (F1)                                                                                                                                   |
| perf #1     | low      | FIX NOW         | True. A changed file has a new name, so "downloads it again only if it did" is wrong. The lines are 54 and 55, not 81 and 82 (F1)                                                                                                |
| tests #1    | low      | FIX NOW         | True. A 404 would pass the test today. One line (F2)                                                                                                                                                                             |
| security #2 | low      | FIX NOW in part | The security headers on an asset: yes, because a later edit to the `/assets/*` block could override one (F2). The missing `/assets/` path: no, see tests #2                                                                      |
| code #3     | low      | FIX NOW         | True. The sentence mixes the old rule with the present (F3)                                                                                                                                                                      |
| tests #2    | low      | REJECT          | `serve-dist.mjs` puts every matching rule on every reply by design, so the test would check our own server and say nothing about Cloudflare. F2 already checks the value of the rule                                             |
| perf #2     | low      | REJECT          | Answered by reading. The asset server in the installed wrangler sends an `ETag` and answers a matching `If-None-Match` with a 304 (`assets.worker.js`, `getAssetHeaders` and `resolveAssetIntentToResponse`). See the note below |

**Is a `wrangler dev` run for the 304 worth doing? No.** It would run the same code that was read, and it can't
prove what the live site does. `serve-dist.mjs` sends no `ETag`, so the journey can't check it either. Adding
one there would again test only our own server.

No finding concerns players' data. privacy.md needs no edit.

## Steps for this PR

The main session owns F1 and F3, `test-writer` owns F2. Push once, after all three. F2 changes a test, so the
push reruns every shard, and it cancels run 51931408337 if that is still going.

### F1. The spec paragraph (code #1, #2, security #1, perf #1)

File: `docs/spec/deployment.md`. Replace the paragraph that starts with "The cache time is a day" (lines 52
to 55) with:

```markdown
The cache time is a day and not a year because a missing file under `/assets/` is a 404 with the same rule
(seen with `wrangler dev` on a local build, the live site was not asked). A browser that asks for a new file
before Cloudflare has it can keep that 404, and the game may not start until it expires. A hard reload fetches
the file again. A normal reload does so only in some browsers, and `immutable` would stop those too, so it is
left out.

The cost is small. After a day the browser checks each file before the game starts, which takes about one
round trip. By Cloudflare's public code, the reply is a short 304 when the file is the same.

The rule covers only replies sent since #68. A 404 kept before that can last a year, and a rollback to a
version from before #68 brings the old rule back.
```

Line 27, on rollbacks, stays as it is.

**Check:** `pnpm format`, then `pnpm format:check`, and the dash check finds nothing.

### F2. The asset journey (tests #1, security #2)

File: `tests/e2e/production.spec.ts`. Extend the test "caches hashed assets for a day". Don't add a test, so
the total stays at 280 and the shard split doesn't move.

- Title: "caches hashed assets for a day and keeps the security headers".
- After the request, add `expect(res.status()).toBe(200);` before the cache check, and
  `expectSecurityHeaders(res.headers());` after it.
- The comment on `expectSecurityHeaders` says "Both tests below check them". Change that to "Three tests below
  check them".

**Check:** `production.spec.ts` passes in the container, 12 of 12. In the container's own copy, never in the
repo, the journey fails in each of these cases. Playwright builds `dist` again before it serves it, so an edit
in `dist` itself would be lost.

- `X-Frame-Options: SAMEORIGIN` added under `/assets/*` in `public/_headers`.
- `rm dist/assets/index-*.js` put between the build and `serve-dist.mjs` in the web server command of
  `playwright.config.ts`. It must fail on the status.

`pnpm check:shards` still lists 280 tests, and `pnpm typecheck` and `pnpm lint` pass.

### F3. STATUS.md (code #3, and the closed deploy item)

File: `docs/STATUS.md`.

- Code #3, line 26: "so a browser could keep it for a year" becomes "so under the old rule a browser could keep
  it for a year".
- Decided by the user on 2026-12-26, not a finding: the Cloudflare build after #67 succeeded, and its log shows
  `pnpm exec wrangler deploy`. Remove the item "The first deploy with `pnpm exec wrangler deploy` succeeds"
  under "CI and build". In the finished phase of #67, after the first sentence that ends in "404s.", add:

  ```markdown
  The Cloudflare build after the merge succeeded and its log shows `pnpm exec wrangler deploy` (user).
  ```

- Replace the open `/review` line. Adjust the counts if the user decides otherwise:

  ```markdown
  - [x] `/review`: 9 findings, 7 fixed (one in part) and 2 rejected
        (docs/reviews/2026-12-26-fix-one-day-asset-cache-fixes.md)
  ```

**Check:** as for F1.

## Before the merge

- F1 to F3 done, as far as the user approved them. `git diff main --stat -- src` shows nothing.
- The coordinator has replaced `CI_RESULT` in the report with the result of run 51931408337, or with a note that
  a newer push cancelled it.
- The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.
