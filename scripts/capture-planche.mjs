/**
 * Photographie la planche.
 *   npm run planche                                          -> docs/planche/planche{,-jour,-nuit}.png
 *   npm run planche -- --groupe=meubles --sortie=/tmp/meubles  (travail en cours, sans toucher docs/)
 * Autres options : --jour=8 --nuit=21 --largeur=390 --densite=3 --format=jpg
 */
import { mkdirSync } from 'node:fs';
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
const sortie = resolve(options.sortie ?? 'docs/planche');
mkdirSync(sortie, { recursive: true });

// Serveur privé, sans rechargement à chaud : plusieurs captures peuvent tourner en parallèle.
const port = 5200 + (process.pid % 700);
const serveur = await createServer({ logLevel: 'error', server: { port, hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
let erreurs = 0;
const ext = options.format === 'jpg' ? 'jpg' : 'png';
const image = (nom) => ({ path: join(sortie, `${nom}.${ext}`), ...(ext === 'jpg' ? { type: 'jpeg', quality: 90 } : {}) });
try {
  const page = await navigateur.newPage({
    viewport: { width: Number(options.largeur ?? 900), height: 1000 },
    deviceScaleFactor: Number(options.densite ?? 2),
  });
  page.on('console', (m) => {
    if (m.type() === 'error') erreurs++;
    if (m.type() === 'error' || m.type() === 'info') console.log(m.text());
  });
  page.on('pageerror', (e) => {
    erreurs++;
    console.log(e.stack);
  });
  const adresse = new URLSearchParams();
  for (const cle of ['groupe', 'jour', 'nuit']) if (options[cle]) adresse.set(cle, options[cle]);
  await page.goto(`${serveur.resolvedUrls.local[0]}planche.html?${adresse}`);
  await page.waitForSelector('body[data-pret]', { timeout: 120000 });
  await page.screenshot({ ...image('planche'), fullPage: true });
  await page.locator('#jour canvas').screenshot(image('planche-jour'));
  await page.locator('#nuit canvas').screenshot(image('planche-nuit'));
  console.log(`Captures dans ${sortie}${erreurs ? ` (${erreurs} erreur(s))` : ''}`);
} finally {
  await navigateur.close();
  await serveur.close();
}
process.exit(erreurs ? 1 : 0);
