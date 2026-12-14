# Deployment

## Where it runs

A Cloudflare Worker with static assets, free plan: https://bubbagames.deiyanfott.workers.dev.
No custom domain yet. See ADR 0002 for why a Worker and not Pages.

| Setting         | Value                                                                  |
| --------------- | ---------------------------------------------------------------------- |
| Worker name     | `bubbagames` (must match `name` in `wrangler.jsonc`)                   |
| Git connection  | Workers Builds, repo `deiyanfott/bubbagames`, production branch `main` |
| Build command   | `pnpm build`                                                           |
| Deploy command  | `npx wrangler deploy`                                                  |
| Preview builds  | Off                                                                    |
| Version URLs    | Off (`"preview_urls": false` in `wrangler.jsonc`)                      |
| Node            | 22, from `.nvmrc`                                                      |
| Package manager | pnpm, detected from `pnpm-lock.yaml`, version from `packageManager`    |

Every merge to `main` builds and deploys. Roll back from the Worker's Deployments tab.

## Security headers

`public/_headers` is copied into `dist` and applied by Cloudflare to every response:

- Content-Security-Policy: everything `'self'` only, no inline script or style, no framing,
  `upgrade-insecure-requests`
- X-Content-Type-Options `nosniff`, X-Frame-Options `DENY`, Referrer-Policy `no-referrer`
- Permissions-Policy turning off camera, microphone, geolocation, payment and USB
- Cross-Origin-Opener-Policy and Cross-Origin-Resource-Policy `same-origin`
- Strict-Transport-Security for a year
- Hashed files under `/assets/` cached for a year

The production journeys (`tests/e2e/production.spec.ts`) check these on every pull request.

## Continuous integration

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request: format, lint, typecheck,
unit tests with coverage, hook tests, Playwright journeys, the build, `pnpm audit`, a check for em
and en dashes, and the Conventional Commits title check. Actions are pinned to commit SHAs.
