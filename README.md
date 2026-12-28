# Bubba Games: Biomebound

A retro pixel-art, side-scrolling action game that runs in the web browser. There are no downloads, no accounts, and no personal information is collected.

## The game

- **Maps, played in any order.** After you pick a hero, a map select screen shows the six worlds as cards. Each card shows STRONG or WEAK for your hero and a CLEARED badge once you have beaten that world's boss. Pick any world to start at its level 1, and replay a cleared world whenever you like. Beating a boss returns you to map select. Clear every world to find out what waits at the end.

  The cards are listed here in their on-screen order:

  | Map             | Levels     | Boss                       | Hazards                                                                  |
  | --------------- | ---------- | -------------------------- | ------------------------------------------------------------------------ |
  | Desert          | 5 and boss | The Lava Monster           | Lava pits, lakes, cacti                                                  |
  | Tundra          | 5 and boss | The Evil Pirate Queen      | Freezing water, cracking ice, seals                                      |
  | Cloud Palace    | 5 and boss | The Storm King             | Sky gaps, vanishing clouds, wind gusts, statues                          |
  | Coral Reef      | 5 and boss | The Driftlight Empress     | Trenches, undertow, seaweed, sea urchins, stings and shocks              |
  | Mossvine Wilds  | 5 and boss | The Baboon King            | Ravines, boulders, falling branches, flytraps, fire ants                 |
  | Sugarplum Peaks | 5 and boss | The Gingerbread Nutcracker | Caramel pits, peppermint canes, falling gumballs, whipped cream shooters |

  The Coral Reef is fully underwater: you swim all the way, one stroke per press of Jump (one tap on a touch screen). Sugarplum Peaks is a sweet land of caramel pits and peppermint canes. Its enemies are whipped cream shooters, falling gumballs, reindeer, marshmallow monsters, evil elves and gingerbread minis. Levels get longer, with more enemies and hazards, as you go.

- **Six heroes**, each with its own speed, jump, attack and special move, plus two maps where it is strong (half damage) and two where it is weak (extra damage). You keep your hero from world to world. A gold power-up offers a switch (you can say no).

  | Hero    | Speed                    | Jump | Attack | Attack [Q]       | Special [E]               | Strong in                     | Weak in                      |
  | ------- | ------------------------ | ---- | ------ | ---------------- | ------------------------- | ----------------------------- | ---------------------------- |
  | Ant     | 3                        | 2    | 4      | Mandible bite    | Burrow (dodge)            | Desert, Mossvine Wilds        | Tundra, Coral Reef           |
  | Penguin | 2 (5 on ice, 4 in water) | 2    | 3      | Fish throw       | Belly-slide charge        | Tundra, Coral Reef            | Desert, Mossvine Wilds       |
  | Fairy   | 4                        | 5    | 2      | Wand sparkle     | Hover (plus double jump)  | Cloud Palace, Sugarplum Peaks | Coral Reef, Tundra           |
  | Elfvis  | 3                        | 3    | 3      | Guitar soundwave | Hip shake (stuns enemies) | Mossvine Wilds, Tundra        | Cloud Palace, Desert         |
  | Santa   | 2                        | 2    | 5      | Gift bomb        | Sleigh dash               | Tundra, Sugarplum Peaks       | Cloud Palace, Mossvine Wilds |
  | Mermaid | 2 (5 in water)           | 3    | 3      | Bubble shot      | Tidal wave                | Tundra, Coral Reef            | Desert, Sugarplum Peaks      |

- **Lives:** the life bar has 7 segments and you have 3 lives. A hit costs one segment, half a segment on a hero's strong map and one and a half on a weak one, so a life lasts 7, 14 or 5 hits. The bar refills at the start of every level, and each normal level has a mid-way checkpoint. If you lose all 3 lives, Game Over offers TRY AGAIN (level 1 of the **current** map), MAP SELECT or BACK TO TITLE.
- **Power-ups (10 s unless noted):**

  | Power-up | Desert      | Tundra             | Cloud Palace         | Coral Reef               | Mossvine Wilds        | Sugarplum Peaks               |
  | -------- | ----------- | ------------------ | -------------------- | ------------------------ | --------------------- | ----------------------------- |
  | Pink     | -           | Pass through seals | Pass through statues | Pass through seaweed     | Pass through boulders | Pass through peppermint canes |
  | Blue     | Resist lava | -                  | Resist lightning     | Resist stings and shocks | Resist falling things | Gain sweets resistance        |

  Gold offers a hero switch (levels 2 and 4 each hide one). Rainbow makes you invincible for 30 s and lets you pass through blockers (levels 3 and 5 each hide one). Enemies and puzzles can also drop power-ups.

- **Puzzles:** a puzzle gate in every normal level cycles through riddle, brain teaser and hangman (levels 1-5: riddle, teaser, hangman, riddle, teaser).
- **Difficulty:** Easy, Normal or Hard.
- **Saving:** the game remembers only your map, level, hero, difficulty, which worlds you have cleared and any keys you have changed. CONTINUE on the title screen resumes the level you were on, or opens map select if you were choosing a world. These are stored in this browser's `localStorage` on your device and never sent anywhere.

## Controls (keyboard)

Defaults are below. Players can change any of them (two keys per action) on the **Controls** screen from the title menu. Their choice is saved in this browser only.

| Action                     | Default keys                                                                                                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Move                       | Left/Right arrows or A / D                                                                                                                                                                |
| Jump / swim                | Space or Up arrow                                                                                                                                                                         |
| Attack (hold to repeat)    | Q or Shift                                                                                                                                                                                |
| Aim upward while attacking | Hold W                                                                                                                                                                                    |
| Special move               | E or M                                                                                                                                                                                    |
| Pause                      | P (Esc always pauses too. While paused, X quits to title. If X is your pause or sound key, the first of Backspace, Z, C and V that is neither quits instead, and the pause menu names it) |
| Sound on/off               | N                                                                                                                                                                                         |

Map select: the arrow keys or WASD move between the cards, Enter or Space starts the chosen world and Esc goes back (to hero select during a new game, to the title otherwise). On Game Over, Up and Down (or W and S) choose TRY AGAIN, MAP SELECT or BACK TO TITLE, and Enter or Space confirms.

## Controls (touch screens)

Phones and tablets get on-screen controls automatically. That includes iPads with an Apple Pencil, keyboard case or trackpad, and phones with a stylus. Laptops and desktops keep the keyboard controls, including touchscreen laptops and a Surface with its Type Cover attached. A keyboard still works in touch mode.

| Action                      | Touch control                                                                |
| --------------------------- | ---------------------------------------------------------------------------- |
| Move                        | Joystick, bottom left                                                        |
| Aim upward while attacking  | Push the joystick up                                                         |
| Jump / swim                 | Tap anywhere else on the game (hold for a higher jump)                       |
| Attack (hold to repeat)     | ATTACK button, bottom right                                                  |
| Special move                | SPECIAL button. Its ring fills while it recharges and glows when it is ready |
| Pause, sound, back to title | Menu button, top right                                                       |

Menus, hero select, map select (tap a card to pick it, tap it again to start, BACK in the top left), the Game Over choices, the gold power-up prompt and puzzles are all tappable. Hangman has an on-screen A to Z keyboard.

The game always plays in landscape. Where the browser allows it (Chrome, Samsung Internet and Firefox on Android), the first tap makes the game fullscreen and locks the screen sideways. Elsewhere (Safari on iPhone and iPad), the game turns itself sideways when the device is held upright.

To try touch mode on the dev server with a desktop browser, add `?touch=1` to the URL and use the browser's device emulation.

## Development

Built with [Phaser 4](https://phaser.io), TypeScript and Vite, with pnpm. All art and sound are generated in code, so there are no asset files. Node 22.19 or later (`.nvmrc` picks the newest 22) and pnpm 12.31 (`packageManager` in `package.json`, enable it with `corepack enable`).

```bash
pnpm install
pnpm dev             # http://localhost:5173
pnpm build           # type-check and build to dist/
pnpm lint            # ESLint, strict type-checked rules (Google TypeScript style)
pnpm format          # Prettier
pnpm test            # unit tests (Vitest)
pnpm test:coverage   # unit tests with coverage thresholds
pnpm test:e2e        # Playwright journeys and production header checks
pnpm check:bundle    # gzip size of dist against scripts/bundle-budget.json (after build)
pnpm test:hooks      # tests for the Claude Code guardrail hooks
```

On the dev server only, you can jump straight to a level: `http://localhost:5173/?map=tundra&level=6&char=santa&diff=hard` (level 6 is the boss).

The first `pnpm test:e2e` needs a browser: `pnpm exec playwright install chromium`, or point `E2E_CHROME` at an installed Chrome.

People run `pnpm test:e2e` on their own machine as before. Claude agents run the journeys in the pen-test container instead, as described in `.claude/rules/container-journeys.md`.

### How work is done

The repo is set up for Claude Code. `CLAUDE.md` holds the project rules, `.claude/` holds the agents (architect, builders and report-only reviewers), skills (`/review`, `/spec-sync`, `/add-map`), coding rules and guardrail hooks. Specs in `docs/spec` are the source of truth, decisions are recorded in `docs/decisions`, and `docs/STATUS.md` tracks what's next.

## Deployment

The game is hosted free on **Cloudflare Workers** (static assets) at **https://bubbagames.deiyanfott.workers.dev**. Cloudflare's Git integration (Workers Builds) builds and deploys automatically:

- every merge to `main` goes live;
- preview builds for other branches are off, and per-version preview URLs are disabled in `wrangler.jsonc` (`"preview_urls": false`).

Worker settings live in `wrangler.jsonc` (name `bubbagames`, serves `./dist`). The Worker name in the dashboard must match `name` in that file. The deploy tool, `wrangler`, is a dev dependency at an exact version, and `pnpm exec wrangler deploy` uses that one (ADR 0005).

One-time Cloudflare setup (**Workers & Pages -> Create application -> From Git repository -> Continue with GitHub**):

| Setting               | Value                                                                    |
| --------------------- | ------------------------------------------------------------------------ |
| Repository            | `deiyanfott/bubbagames` (grant access to this repo only)                 |
| Project name          | `bubbagames`                                                             |
| Build command         | `pnpm build`                                                             |
| Deploy command        | `pnpm exec wrangler deploy`                                              |
| Preview command       | `npx wrangler preview` (default)                                         |
| Enable Preview builds | Off (avoids public preview links and builds for every Dependabot branch) |
| Path (advanced)       | `/`                                                                      |
| Node version          | from `.nvmrc` (22)                                                       |

No custom domain is used. A domain such as `bubbagames.com` can be added later under the Worker's **Settings -> Domains & Routes**, once the domain's nameservers are on Cloudflare.

To roll back a bad release: Worker -> **Deployments** -> three-dot menu on the last good version -> **Rollback**.

Security headers (Content Security Policy and others) are set in `public/_headers`. Vite copies it into `dist`, and Cloudflare applies it to the files it serves.

`.github/workflows/ci.yml` runs format, lint, type-check, unit tests with coverage, hook tests, the Playwright journeys, the build, a dry run of the deploy, the bundle size check, a check that every journey is in exactly one shard, the pen-test image check, `pnpm audit` (fails on high and critical only), a dash check and a lint of the workflows and shell scripts (actionlint and shellcheck) on every pull request (opened, pushed to or reopened) and every push to `main`. The Playwright journeys are skipped when a change touches only docs, Markdown, `.claude/`, `docker/`, `.dockerignore` or `LICENSE` (ADR 0011). `.github/workflows/pr-title.yml` (`PR title`) runs on pull requests only (opened, edited, pushed to or reopened). It checks that the PR title follows Conventional Commits and, after a description or base edit, that CI has run against the current base branch. Dependabot (`.github/dependabot.yml`) opens weekly update PRs for npm packages and GitHub Actions. `slow-frames.yml` runs the candy, forest, reef and King Karrot journeys at 10 frames a second every night. `typescript-7-watch.yml` opens an issue when TypeScript 7 can be adopted (ADR 0006).

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE).
