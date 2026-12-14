# 0002 Host as a Cloudflare Worker with static assets

Status: accepted (2026-12-13)

## Decision

Deploy the built game as a Cloudflare Worker that only serves static assets, connected to GitHub
with Workers Builds. Free address: `bubbagames.deiyanfott.workers.dev`. No custom domain for now.

## Options considered

| Option                     | For                                                                                                     | Against                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Cloudflare Worker (chosen) | Free static requests, `_headers` support, rollbacks, Cloudflare's recommended path for new Git projects | Longer address than Pages                                    |
| Cloudflare Pages           | `pages.dev` address                                                                                     | The dashboard no longer creates Git-connected Pages projects |
| GitHub Pages               | Same place as the code                                                                                  | No custom response headers, so no CSP header                 |
| Vercel Hobby               | Simple Git deploys                                                                                      | Non-commercial use only, usage caps that pause the site      |

## Consequences

- A custom domain later must use Cloudflare nameservers (a Worker requirement).
- `wrangler.jsonc` holds the Worker settings, and its `name` must match the dashboard name.
- Version URLs are turned off in `wrangler.jsonc`, so unreleased builds have no public link.
