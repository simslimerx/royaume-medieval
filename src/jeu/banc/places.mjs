/**
 * Refait `src/jeu/moteur/places.ts` : la place que prend chaque famille d'objets, mesurée une fois ici au lieu de l'être chez le
 * joueur. À relancer quand un dessin change beaucoup de taille ou qu'une fiche arrive ; en cas d'oubli, le moteur mesure lui-même.
 *   node src/jeu/banc/places.mjs [--verifier]
 * `--verifier` : n'écrit rien ; peint d'autres exemplaires, à toutes les saisons, et dit ceux qui sortent de leur place.
 */
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const serveur = await createServer({ logLevel: 'error', server: { port: 7400 + (process.pid % 200), hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chargerPlaywright().chromium.launch();
const page = await navigateur.newPage();
page.on('pageerror', (e) => console.error(e.stack));
await page.goto(`${serveur.resolvedUrls.local[0]}style.html`);
const verifier = process.argv.includes('--verifier');
const r = await page.evaluate(async (verifier) => {
  const atelier = await import('/src/jeu/moteur/atelier.ts');
  return verifier ? atelier.verifierFamilles() : atelier.mesurerFamilles();
}, verifier);
if (verifier) console.log(r.length ? `Hors de leur place : ${r.join(', ')}` : 'Toutes les familles tiennent dans leur place.');
else {
  const lignes = Object.entries(r).map(([cle, f]) => `  '${cle}': ${JSON.stringify(f).replaceAll('"', '').replaceAll(',', ', ').replaceAll(':', ': ')},`);
  writeFileSync('src/jeu/moteur/places.ts', `/**
 * Fait par \`node src/jeu/banc/places.mjs\` : ne pas modifier à la main. Pour chaque famille (genre, type, modèle), à l'angle 0 :
 * \`places\` : boîte de chaque partie, en mètres (x0, y0, x1, y1), au plus large de l'année ;
 * \`habitudes\` : change la nuit (0 ou 1), images d'un tour d'animation le jour, puis la nuit.
 */
export interface Famille {
  places: readonly (readonly [number, number, number, number])[];
  habitudes: readonly (readonly [number, number, number])[];
}
export const FAMILLES: Readonly<Record<string, Famille>> = {
${lignes.join('\n')}
};
`);
  console.log(`${lignes.length} familles mesurées.`);
}
await navigateur.close();
await serveur.close();
process.exit(verifier && r.length ? 1 : 0);
