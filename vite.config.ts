import { defineConfig } from 'vitest/config';
import { application } from './scripts/application';
import { pagesTexte } from './scripts/pages-texte';
import { ADRESSES_SITE, constantes } from './scripts/constantes.mjs';

export default defineConfig({
  base: './',
  define: constantes(ADRESSES_SITE),
  plugins: [pagesTexte(), application()],
  build: { rollupOptions: { input: { accueil: 'index.html', jeu: 'jeu.html', planche: 'planche.html', catalogue: 'catalogue.html', style: 'style.html', banc: 'banc.html', apercuCarte: 'apercu-carte.html', chapitres: 'chapitres.html' } } },
  // Sur la machine de travail partagée par plusieurs agents, deux tâches à la fois et des délais larges ; sur GitHub, tout à fond.
  test: { include: ['tests/**/*.test.ts'], ...(process.env.CI ? { testTimeout: 30000, hookTimeout: 30000 } : { maxWorkers: 2, minWorkers: 1, testTimeout: 60000, hookTimeout: 60000 }) },
});
