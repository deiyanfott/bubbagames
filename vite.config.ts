import { defineConfig } from 'vite';

// Relative base so the same build works on <user>.github.io/bubbagames/ and on a custom domain.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
});
