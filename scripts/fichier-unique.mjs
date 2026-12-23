/**
 * Produit une page du projet en un seul fichier HTML autonome (script et style dedans, aucun accès réseau).
 *   npm run catalogue:fichier                  -> dist-fichier/catalogue.html
 *   node scripts/fichier-unique.mjs index      -> dist-fichier/index.html
 * Réglages volontairement indépendants de vite.config.ts, qui décrit le site à plusieurs pages.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const page = `${(process.argv[2] ?? '').replace(/\.html$/, '')}.html`;
if (page === '.html') {
  console.error('Indiquer la page à produire, par exemple : node scripts/fichier-unique.mjs catalogue');
  process.exit(1);
}

const { output } = await build({
  configFile: false,
  logLevel: 'warn',
  base: './',
  build: {
    write: false,
    modulePreload: false,
    cssCodeSplit: false,
    // Une image ou une police importée par le code finit elle aussi dans le fichier.
    assetsInlineLimit: () => true,
    rolldownOptions: { input: page, output: { codeSplitting: false } },
  },
});

const fichiers = new Map(output.map((f) => [f.fileName, f.type === 'chunk' ? f.code : f.source]));
const integres = new Set([page]);
const contenu = (chemin) => {
  const nom = chemin.replace(/^\.\//, '');
  if (!fichiers.has(nom)) throw new Error(`Fichier introuvable dans la page produite : ${chemin}`);
  integres.add(nom);
  return String(fichiers.get(nom));
};

const html = String(fichiers.get(page))
  .replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g, (_, src) => `<script type="module">${contenu(src).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}</script>`)
  .replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g, (lien) => `<style>${contenu(/href="([^"]+)"/.exec(lien)[1]).replace(/<\/(style)/gi, '<\\/$1')}</style>`);

const oublies = [...fichiers.keys()].filter((f) => !integres.has(f));
if (oublies.length) throw new Error(`Fichiers restés hors de la page : ${oublies.join(', ')}`);

const dossier = resolve('dist-fichier');
mkdirSync(dossier, { recursive: true });
writeFileSync(join(dossier, page), html);
console.log(`${join(dossier, page)} : ${Math.round(Buffer.byteLength(html) / 1024)} ko`);
