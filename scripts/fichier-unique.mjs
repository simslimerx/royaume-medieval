/**
 * Produit une page du projet en un seul fichier HTML autonome (script et style dedans, aucun accès réseau).
 *   npm run catalogue:fichier                  -> dist-fichier/catalogue.html
 *   npm run style:fichier                      -> dist-fichier/style.html
 * Un fichier seul ne connaît pas l'adresse des autres pages. On peut les donner ; un lien sans adresse est masqué :
 *   ADRESSE_CATALOGUE=https://... ADRESSE_STYLE=https://... ADRESSE_JEU=https://... npm run catalogue:fichier
 * Réglages volontairement indépendants de vite.config.ts, qui décrit le site à plusieurs pages.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { constantes } from './constantes.mjs';

const page = `${(process.argv[2] ?? '').replace(/\.html$/, '')}.html`;
if (page === '.html') {
  console.error('Indiquer la page à produire, par exemple : node scripts/fichier-unique.mjs catalogue');
  process.exit(1);
}

const adresse = (nom) => {
  const valeur = process.env[nom] ?? '';
  if (valeur && !/^https?:\/\//.test(valeur)) {
    console.error(`${nom} doit commencer par https:// (reçu : ${valeur})`);
    process.exit(1);
  }
  return valeur;
};

const { output } = await build({
  configFile: false,
  logLevel: 'warn',
  base: './',
  define: constantes({ catalogue: adresse('ADRESSE_CATALOGUE'), style: adresse('ADRESSE_STYLE'), jeu: adresse('ADRESSE_JEU') }),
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
