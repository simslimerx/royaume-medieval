import { defineConfig } from 'vitest/config';
import { application } from './scripts/application';
import { ADRESSES_SITE, constantes } from './scripts/constantes.mjs';

export default defineConfig({
  base: './',
  define: constantes(ADRESSES_SITE),
  plugins: [application()],
  build: { rollupOptions: { input: { accueil: 'index.html', jeu: 'jeu.html', planche: 'planche.html', catalogue: 'catalogue.html', style: 'style.html', banc: 'banc.html', apercuCarte: 'apercu-carte.html', maquetteMontagne: 'maquette-montagne.html' } } },
  test: { include: ['tests/**/*.test.ts'] },
});
