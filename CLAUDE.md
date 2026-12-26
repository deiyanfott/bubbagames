# Biomebound (Bubba Games)

Retro pixel-art side-scrolling browser game. Phaser 4, TypeScript, Vite, pnpm. Hosted free as a
Cloudflare Worker (static assets) at https://bubbagames.deiyanfott.workers.dev. Proprietary
(see LICENSE). No backend.

## Layout

- `src/`: the game (scenes, game logic, art and sound drawn in code)
- `tests/e2e/`: Playwright journeys and production header checks
- `public/_headers`: security headers, `wrangler.jsonc`: Cloudflare Worker settings
- `docs/spec`: source of truth for game design, controls, privacy and deployment
- `docs/decisions`: architecture decision records (ADRs)
- `docs/STATUS.md`: current phase and open TODOs

## Non-negotiable rules

1. **No personal data.** No accounts, names, emails, tracking or analytics. Only the progress and
   key bindings listed in `docs/spec/privacy.md`, in the player's own browser. A hook blocks
   analytics, ads and tracking SDKs.
2. **No network requests from the game.** Everything ships in the build. The CSP in
   `public/_headers` must stay strict: no `unsafe-inline`, no `unsafe-eval`, no other origins.
3. **All art and sound are generated in code.** No image, audio or font files from anywhere else,
   so there are no licences to track.
4. **Proprietary.** Don't add code, art or text copied from other games or sites. Check new names
   against existing games and trademarks before using them.
5. **Both input modes.** Every feature works with the keyboard on laptops and desktops and with
   touch on phones and tablets (touch mode, ADR 0008). Laptops and desktops stay keyboard-only.
6. **Dev-only code stays dev-only.** `window.__game`, `window.__log` and the URL level shortcuts
   sit behind `import.meta.env.DEV`. The only URL parameter the production build reads is
   `?diag=1`, which shows the diagnostics panel (ADR 0010).
7. **Never read or write `.env`, keys or credentials.**
8. **Security testing only against our own local build.** Never probe the live site, Cloudflare
   or any third-party host.

## Standards

Rules in `.claude/rules/` load automatically: `working-style` (short answers, small context),
`writing-style` (all prose) and `git` are always loaded. `code-style`, `comments`, `testing`,
`container-journeys`, `claude-hooks` and `phaser` load when matching files are edited.
In short: Google TypeScript style, strict ESLint, Prettier, comments that explain why,
Conventional Commits, and no em or en dashes or semicolon-joined sentences in prose.

## Workflow

1. `architect` plans and updates `docs/spec` + an ADR before any non-trivial build.
2. Builders (`game-dev`, `test-writer`, `qa-tester`) implement.
3. `/review` runs the lenses that fit the changed files (code quality, security, performance, test
   quality, privacy), and `pen-tester` only if the user wants it. **Reviewers only report.**
4. `architect` writes a fix list (not for a small change). Builders fix only what the user approves.
5. `/spec-sync` before merging to catch drift between specs, README and code.

## Compact instructions

When compacting, keep: the current task and its acceptance check, decisions made and why, files
changed, failing test names with their errors, and open questions for the user. Drop: full file
contents, passing test output, search results and anything already in `docs/`.

## Commands

- `pnpm install`, `pnpm dev` (http://localhost:5173), `pnpm build`
- Agents don't run `pnpm install`: it fails in their sandbox. Ask the user to run it (ADR 0005, pnpm 12)
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:coverage`, `pnpm test:e2e`
- Agents run the journeys in the container instead of `pnpm test:e2e`
  (`.claude/rules/container-journeys.md`)
- `pnpm test:hooks` to test the guardrail hooks
- `pnpm format` to apply Prettier
- Dev shortcut: `http://localhost:5173/?map=tundra&level=6&char=santa&diff=hard` (level 6 is the boss)
