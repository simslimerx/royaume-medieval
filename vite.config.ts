import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { accueil: 'index.html', planche: 'planche.html', catalogue: 'catalogue.html' } } },
  test: { include: ['tests/**/*.test.ts'] },
});
