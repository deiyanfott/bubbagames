import { defineConfig } from 'vite';

// Relative asset paths, so the build works on workers.dev and on any custom domain added later.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
});
