import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Coverage tiers come from .claude/rules/testing.md. Scenes, sprites, art and page set-up
// need a real browser and a running game, so the Playwright journeys in tests/e2e cover them
// instead of line counts.
export default defineConfig({
  resolve: {
    alias: {
      // Phaser's real key code table. The full Phaser bundle needs a browser, and its package
      // exports don't include this file, so tests reach it by path.
      'phaser-keycodes': fileURLToPath(
        new URL('./node_modules/phaser/src/input/keyboard/keys/KeyCodes.js', import.meta.url),
      ),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/test-support/**',
        'src/scenes/**',
        'src/ui/**',
        'src/game/enemies.ts',
        'src/game/bosses.ts',
        'src/art.ts',
        'src/main.ts',
        'src/orientation.ts',
      ],
      thresholds: {
        lines: 99.85,
        functions: 100,
        statements: 99.87,
        branches: 98.51,
        // Thresholds only ever go up: Vitest raises them when coverage improves.
        autoUpdate: true,
        // Saves, key bindings, level generation and puzzle data decide whether the game can
        // be played at all, so they get the higher tier.
        'src/save.ts': { lines: 100, functions: 100, statements: 100, branches: 100 },
        'src/controls.ts': { lines: 100, functions: 100, statements: 100, branches: 96.92 },
        'src/game/level.ts': { lines: 99.13, functions: 100, statements: 99.27, branches: 97.67 },
        'src/puzzles.ts': { lines: 100, functions: 100, statements: 100, branches: 100 },
      },
    },
  },
});
