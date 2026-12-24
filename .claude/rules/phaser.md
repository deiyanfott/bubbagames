---
paths:
  - 'src/**/*.ts'
---

# Phaser and the game

Lessons from bugs we have already fixed. Check new code against them.

## Scenes

- Overlay scenes (Pause, Puzzle, the gold power-up Select) must call `this.scene.bringToTop(key)`
  after `launch`. Scenes draw in registration order, so an overlay registered before Game draws
  underneath it and the game looks frozen.
- `scene.restart()` and `scene.start('Game', ...)` reuse the same scene object. Reset every
  per-level field in `init()`: references to sprites (flag, totem, gate, exit) from the old level
  point at destroyed objects.
- Register scene events with a stable handler and remove only that handler:
  `this.events.off('resume', this.onResume)`. A bare `off('resume')` also removes Phaser's own
  listeners and breaks input after a resume.
- Overlays report back through `gameSceneOf(this)`, never by casting `this.scene.get('Game')`.

## Input

- `Phaser.Input.Keyboard.JustDown` is consumed when it is read. Read each key once per frame and
  keep the result (`const ok = this.pressed('ok')`), or the second check misses the press.
- Read game actions through `ActionKeys`, not raw keys, so player key bindings (and touch
  controls) work everywhere. Esc is the only hard-wired key.
- After a resume, reset keys (`input.keyboard.resetKeys()`), or a key held when the game paused
  stays down.
- New scene events, overlays and touch or input handlers get a log call through `src/log.ts`, so
  the `?diag=1` panel can show where input went (ADR 0010).

## Art and textures

- All art is drawn in code from pixel maps in `src/art.ts`. No image files.
- Enemy textures must exist as `<tex>_0` and `<tex>_1` (two animation frames). A missing key shows
  Phaser's black and green placeholder. The dev build checks this after each world's draw
  (`missingWorldTextures`).
- New maps need a world draw in `WORLD_ART` with tiles, three background layers (`bg_<map>_sky`,
  `_far`, `_near`), an exit and enemy art, plus a theme in `GameScene.ts`. Follow the steps
  in `.claude/skills/add-map/SKILL.md`.

## Physics

- Blocking enemies (seal, statue) are immovable, `pushable = false`, have no gravity and are pinned
  to the ground. Otherwise the hero pushes them or they fall through the floor.
- Never save a respawn point inside a wind zone.

## Performance

- Nothing that allocates per frame in `update()` loops when it can be built once (see `STAR` in the
  touch controls). Keep enemies on screen within the level's `maxAlive`.
- Shared art is drawn at boot. Each world's own art (sprites, tiles, exit, backgrounds) is drawn
  when the world starts and removed when it ends, through `useWorldArt` in `src/art.ts`
  (ADR 0013). Add textures with `textures.create`, not
  `addCanvas`, which keeps an extra copy of the pixels. Keep within the per-world budgets in
  ADR 0013, and check `perf-reviewer` findings before adding large textures.

## Devices

- Touch controls and tappable menus appear in touch mode: a touchscreen whose primary pointer is
  coarse (phones and tablets, with or without a stylus or trackpad). Laptops and desktops,
  touchscreen or not, stay keyboard-only (ADR 0008).
- The game is 960 by 540 and scales to fit. Text and touch targets must stay readable and at least
  about 44 CSS pixels on a phone.
