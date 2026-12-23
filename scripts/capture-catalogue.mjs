/**
 * Photographie le catalogue, en largeur téléphone par défaut.
 *   npm run catalogue                            -> docs/catalogue/
 *   npm run catalogue -- --sortie=/tmp/catalogue --largeur=900 --densite=1
 *   npm run catalogue -- --largeur=844 --hauteur=390   (téléphone couché)
 * Les sections divisées (les meubles) donnent aussi une image par groupe, plus courte.
 * Produit catalogue-jour.jpg, catalogue-nuit.jpg, puis une image par section, de jour et de nuit (section-1-murs-jour.jpg...).
 */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node-tools/node_modules/playwright'));
}

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const sortie = resolve(options.sortie ?? 'docs/catalogue');
mkdirSync(sortie, { recursive: true });
// Une section renommée ou déplacée ne doit pas laisser son ancienne image.
for (const f of readdirSync(sortie)) if (/^section-\d+-.*\.jpg$/.test(f)) rmSync(join(sortie, f));
const image = (nom) => ({ path: join(sortie, `${nom}.jpg`), type: 'jpeg', quality: 86 });

const port = 5900 + (process.pid % 700);
const serveur = await createServer({ logLevel: 'error', server: { port, hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
let erreurs = 0;
const signaler = (texte) => {
  erreurs++;
  console.log(texte);
};
try {
  const page = await navigateur.newPage({
    viewport: { width: Number(options.largeur ?? 390), height: Number(options.hauteur ?? 844) },
    deviceScaleFactor: Number(options.densite ?? 2),
  });
  page.on('console', (m) => m.type() === 'error' && signaler(m.text()));
  page.on('pageerror', (e) => signaler(e.stack));
  for (const moment of ['jour', 'nuit']) {
    await page.goto(`${serveur.resolvedUrls.local[0]}catalogue.html?tout${moment === 'nuit' ? '&nuit' : ''}`);
    await page.waitForSelector('body[data-pret]', { timeout: 120000 });
    const trop = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (trop > 0) signaler(`La page déborde de ${trop} px en largeur (${moment}).`);
    await page.screenshot({ ...image(`catalogue-${moment}`), fullPage: true });
    const sections = await page.locator('main > section').all();
    // Toute la largeur de la page, pour garder les marges de part et d'autre.
    const photographier = async (zone, nom) => {
      const b = await zone.boundingBox();
      const { width } = page.viewportSize();
      await page.screenshot({ ...image(`${nom}-${moment}`), fullPage: true, clip: { x: 0, y: b.y, width, height: b.height + 16 } });
    };
    for (const [i, s] of sections.entries()) {
      const nom = `section-${i + 1}-${await s.getAttribute('id')}`;
      await photographier(s, nom);
      const groupes = await s.locator('.groupe').all();
      if (groupes.length > 1) for (const [j, g] of groupes.entries()) await photographier(g, `${nom}-${j + 1}`);
    }
  }
  console.log(`Captures dans ${sortie}${erreurs ? ` (${erreurs} erreur(s))` : ''}`);
} finally {
  await navigateur.close();
  await serveur.close();
}
process.exit(erreurs ? 1 : 0);
