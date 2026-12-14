# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with Desert, Tundra and Cloud Palace (keyboard).
**This phase: touch controls** (PR #8). Engineering setup is done.
**Next:** Coral Reef, Forest Grove and Candyland, one at a time.

## Open questions (user)

- Coral Reef, Forest Grove and Candyland: enemies, hazards, bosses and power-up effects are not
  designed yet (docs/spec/game-design.md). Coral Reef is underwater and every hero swims.
- Branch protection: not available on a private repo with GitHub Free. Revisit if the repo goes
  public or moves to GitHub Pro (ruleset: squash only, require `check` and `pr-title`, block force
  pushes and deletions).
- Custom domain: none for now. If one is bought later, buy it through Cloudflare or move its
  nameservers to Cloudflare (ADR 0002).

## TODO

- [ ] Upgrade to TypeScript 7 as soon as typescript-eslint supports it. The weekly
      `typescript-7-watch` workflow opens an issue when that happens (ADR 0006).
- [ ] Check touch controls on a real iPhone (Safari, upright and sideways) and a real Android
      phone (Chrome: fullscreen and orientation lock after the first tap).
- [ ] Cloudflare dashboard: change the Worker's build command from `npm run build` to
      `pnpm build` (docs/spec/deployment.md).
- [ ] Add the per-PR coverage check for new code (90% lines, 85% branches).
- [ ] Upgrade pnpm from 10.28 to the current major in its own PR, with CI checking the lockfile.
