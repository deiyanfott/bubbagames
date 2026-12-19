import { defineConfig } from 'vite';

// Relative asset paths, so the build works on workers.dev and on any custom domain added later.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        // Phaser goes in its own file named phaser-*.js so the bundle check
        // (scripts/check-bundle-size.mjs) can measure the game code alone. Both files load at
        // startup and nothing is fetched mid-game (ADR 0013, decision 3 and user decision 4).
        codeSplitting: {
          groups: [{ name: 'phaser', test: /node_modules[\\/]phaser[\\/]/ }],
        },
      },
    },
  },
});
