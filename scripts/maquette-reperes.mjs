/**
 * Captures des trois propositions pour annoncer portes et fenêtres d'un chantier (`src/rendu/chantiers/reperes.ts`), aux mêmes points de vue.
 *   VITE_REPERES=piquets node scripts/maquette-reperes.mjs dossier [seulement]      piquets, composantes, ensemble ; sans rien : le jeu actuel
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, createServer, preview } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const version = process.env.VITE_REPERES ?? 'actuel';
const [sortie, seulement] = [resolve(process.argv[2] ?? 'captures/reperes'), process.argv[3]];
mkdirSync(sortie, { recursive: true });
const dossier = mkdtempSync(join(tmpdir(), 'maquette-reperes-'));
await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7700 + (process.pid % 200) } });
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, O] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/jeu/banc/ouvertures.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const d = O.maisonsEnChantier();
// Des matériaux livrés, comme sur un vrai chantier : on voit s'ils se gênent.
for (const [k, e] of Object.entries(d.etats)) if (!k.startsWith('annexe')) d.etats[k] = { ...e, simulation: { ...e.simulation, chantiers: e.simulation.chantiers.map((q) => ({ ...q, apporte: { bois: 14, pierre: 12, planches: 10 } })) } };
await v.close();

const nav = await chargerPlaywright().chromium.launch();
const ordi = { viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 };
const tel = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
/** Nom, appareil, étape, heure, jour, où, demi-largeur vue (m), barres visibles. */
const porte = { x: d.bois.x + 1.2, y: d.bois.y + 2.2 };
const VUES = [
  ...['trace', 'fondations', 'murs_bas', 'murs_finis', 'charpente'].map((e) => [`soir-${e}`, ordi, e, 19.8, 20, { x: d.milieu.x, y: d.milieu.y + 1.4 }, 13.6]),
  ['jour-bois', ordi, 'trace', 13, 20, d.bois, 6.6], ['jour-pierre', ordi, 'murs_bas', 13, 20, d.pierre, 6.6], ['jour-torchis', ordi, 'murs_finis', 13, 20, d.deux, 6.6], ['jour-charpente', ordi, 'charpente', 13, 20, d.bois, 6.6],
  ['nuit', ordi, 'murs_bas', 23, 20, d.bois, 6.6], ['neige', ordi, 'murs_bas', 13, 46, d.bois, 6.6], ['gros-plan', ordi, 'murs_bas', 13, 20, porte, 2.9],
  ['tel-soir', tel, 'murs_bas', 19.8, 20, d.milieu, 13], ['tel-jour', tel, 'murs_bas', 13, 20, d.bois, 6.4],
].filter(([n]) => !seulement || seulement.split(',').includes(n));
for (const appareil of [ordi, tel]) {
  const vues = VUES.filter((x) => x[1] === appareil);
  if (!vues.length) continue;
  const contexte = await nav.newContext({ ...appareil, locale: 'fr-FR' });
  const page = await contexte.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html#graine=7`);
  await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
  await page.locator('.entree').filter({ has: page.locator('b', { hasText: 'Reprendre une partie copiée' }) }).first().click();
  await page.locator('.dialogue textarea').fill(JSON.stringify({ nom: 'Clairval', partie: M.serialiser(d.etats.trace) }));
  await page.locator('.dialogue .principal').click();
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  if (appareil === ordi) await page.addStyleTag({ content: 'body * { visibility: hidden !important; } canvas.scene { visibility: visible !important; }' });
  for (const [nom, , etat, heure, jour, ou, demi] of vues) {
    const e = d.etats[etat];
    await page.evaluate(([maisons, simulation, h, j, p, r]) => {
      const { session: s } = window.jeu;
      const x = s.partie.etat;
      s.partie.remplacer({ ...x, maisons, simulation: { ...simulation, pas: j * 1440 + Math.round(h * 60) }, horloge: { ...x.horloge, jour: j, heure: h, vitesse: 0 } });
      s.version++;
      s.camera.recadrer({ x0: p.x - r, y0: p.y - r * 0.66, x1: p.x + r, y1: p.y + r * 0.66 }, { marge: 0, anime: false });
    }, [e.maisons, e.simulation, heure, jour, ou, demi]);
    await page.waitForTimeout(700);
    await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 30000 }).catch(() => console.warn(`${nom} : pas tout à fait prêt`));
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(sortie, `${nom}-${version}.png`) });
  }
  await contexte.close();
}
await nav.close();
await serveur.close();
rmSync(dossier, { recursive: true, force: true });
console.log(`${VUES.length} captures (${version}).`);
process.exit(0);
