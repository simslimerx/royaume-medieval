/** Captures de l'aperçu de la carte (fichier unique) : node scripts/apercu-carte.mjs <dossier> [nom=réglages ...] ; un nom en 844x390 change l'écran. */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node-tools/node_modules/playwright'));
}
const sortie = resolve(process.argv[2] ?? 'apercu');
mkdirSync(sortie, { recursive: true });
const adresse = pathToFileURL(resolve('dist-fichier/apercu-carte.html')).href;
const VUES = {
  'petite': 'graine=3',
  'moyenne': 'taille=moyenne&graine=3',
  'grande': 'taille=grande&graine=2&jour=32',
  'grande-hiver': 'taille=grande&graine=3&jour=43',
  village: 'vers=village',
  'village-ouvert': 'vers=village&toits&compteur',
  'village-nuit': 'vers=village&toits&heure=22.5',
  'village-hiver': 'vers=village&jour=43&heure=10',
  palais: 'vers=maison-v0&toits',
  pont: 'vers=pont&graine=2&jour=19',
  'pont-hiver': 'taille=moyenne&graine=3&vers=pont&jour=43',
  'premiere-neige': 'taille=moyenne&graine=3&vers=forets&jour=38.5',
  ocean: 'taille=grande&graine=3&vers=ocean',
  lac: 'taille=moyenne&graine=2&vers=lac&jour=19',
  montagne: 'taille=moyenne&graine=3&vers=montagnes&heure=9',
  lieu: 'taille=moyenne&graine=2&vers=lieux',
  'paysage-844x390': 'vers=village',
  'ordinateur-1280x800': 'taille=moyenne&graine=3&vers=forets&jour=32',
};
const demandes = process.argv.length > 3 ? process.argv.slice(3).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]) : Object.entries(VUES);
const navigateur = await chromium.launch();
let erreurs = 0;
for (const [nom, reglages] of demandes) {
  const [, l, h] = /(\d+)x(\d+)/.exec(nom) ?? [0, 390, 844];
  const page = await navigateur.newPage({ viewport: { width: Number(l), height: Number(h) }, deviceScaleFactor: Number(l) > 1000 ? 1 : 2 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { erreurs++; console.log(nom, m.text()); } });
  page.on('pageerror', (e) => { erreurs++; console.log(nom, e.stack); });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) { erreurs++; console.log('requête réseau :', r.url()); } });
  const t0 = Date.now();
  await page.goto(`${adresse}#fige&${reglages}`);
  await page.waitForSelector('body[data-nette="true"]', { timeout: 120000 }).catch(() => { erreurs++; console.log(nom, 'jamais nette'); });
  const net = Date.now() - t0;
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(sortie, `carte-${nom}.png`) });
  console.log(nom, `${net} ms`, await page.evaluate(() => document.body.dataset.equipe));
  await page.close();
}
await navigateur.close();
process.exit(erreurs ? 1 : 0);
