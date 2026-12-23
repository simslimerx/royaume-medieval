import { defineConfig } from 'vitest/config';
import { application } from './scripts/application';
import { pagesTexte } from './scripts/pages-texte';
import { ADRESSES_SITE, constantes } from './scripts/constantes.mjs';

export default defineConfig({
  base: './',
  define: constantes(ADRESSES_SITE),
  plugins: [pagesTexte(), application()],
  build: { rollupOptions: { input: { accueil: 'index.html', jeu: 'jeu.html', planche: 'planche.html', catalogue: 'catalogue.html', style: 'style.html', banc: 'banc.html', apercuCarte: 'apercu-carte.html', chapitres: 'chapitres.html' } } },
  test: { include: ['tests/**/*.test.ts'] },
});
