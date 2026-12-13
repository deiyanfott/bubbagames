# Bubba Games: Desert & Tundra Run

A retro pixel-art, side-scrolling action game that runs in the web browser. There are no downloads, no accounts, and no personal information is collected.

## The game

- **Two maps.** The Desert has 3 levels and then the **Lava Monster** boss. The Tundra has 3 levels and then the **Evil Pirate Queen** boss.
- **Six heroes**, each with its own speed, jump, attack and special move. You keep one hero for the whole game; a gold power-up lets you switch once.

  | Hero | Speed | Jump | Attack | Attack [Q] | Special [E] |
  |---|---|---|---|---|---|
  | Ant | 3 | 2 | 4 | Mandible bite | Burrow (dodge) |
  | Penguin | 2 (5 on ice) | 2 | 3 | Fish throw | Belly-slide charge |
  | Fairy | 4 | 5 | 2 | Wand sparkle | Hover (plus double jump) |
  | Elfvis | 3 | 3 | 3 | Guitar soundwave | Hip shake (stuns enemies) |
  | Santa | 2 | 2 | 5 | Gift bomb | Sleigh dash |
  | Mermaid | 2 (5 in water) | 3 | 3 | Bubble shot | Tidal wave |

  The Ant takes half damage in the desert and extra damage in the tundra. The Penguin is the opposite.
- **Lives:** the life bar holds 10 hits and you have 3 lives. The bar refills at the start of every level, and each level has a mid-way checkpoint. If you lose all 3 lives, you restart at level 1 of the **current** map.
- **Power-ups:** Pink lets you pass through seals for 10 s. Blue lets you resist lava for 10 s. Gold lets you switch hero once. Rainbow makes you invincible for 30 s.
- **Puzzles:** a riddle, a brain teaser or hangman opens the gate in each level.
- **Difficulty:** Easy, Normal or Hard.
- **Saving:** the game remembers only your map, level, hero and difficulty. They are stored in this browser's `localStorage` on your device and never sent anywhere.

## Controls (keyboard)

| Action | Keys |
|---|---|
| Move | Arrow keys or W A S D |
| Jump / swim | Space or K |
| Attack (hold to repeat; hold Up/W to aim up) | Q |
| Special move | E |
| Pause | P or Esc (X quits to title while paused) |
| Sound on/off | M |

## Development

Built with [Phaser 4](https://phaser.io), TypeScript and Vite. All art and sound are generated in code, so there are no asset files.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-check and build to dist/
```

On the dev server only, you can jump straight to a level: `http://localhost:5173/?map=tundra&level=4&char=santa&diff=hard` (level 4 is the boss).

## Deployment

`.github/workflows/deploy.yml` builds the game and publishes it to GitHub Pages on every push to `main`. To turn it on, go to **Settings -> Pages -> Build and deployment -> Source** and choose **GitHub Actions**.

To use a custom domain such as `bubbagames.com`, add the domain under **Settings -> Pages -> Custom domain**, then point its DNS at GitHub Pages as described in [GitHub's custom-domain guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE).
