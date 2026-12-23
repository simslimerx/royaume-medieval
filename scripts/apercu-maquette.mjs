/** Captures de la maquette en un seul fichier : node scripts/apercu-maquette.mjs <dossier> [solutions] */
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
const sortie = resolve(process.argv[2] ?? 'maquette');
const solutions = process.argv[3]?.split(',') ?? ['carriere', 'mine', 'deux', 'galeries', 'demeure'];
mkdirSync(sortie, { recursive: true });
const page0 = pathToFileURL(resolve('dist-fichier/maquette-montagne.html')).href;
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
let erreurs = 0;
page.on('pageerror', (e) => { erreurs++; console.log(e.stack); });
page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) { erreurs++; console.log('requête réseau :', r.url()); } });
for (const s of solutions) {
  // Une planche par solution : 0, 35, 70, 100 % ; le jour en haut, la nuit en bas.
  const images = [];
  for (const nuit of ['', '&nuit']) for (const a of [0, 35, 70, 100]) {
    await page.goto('about:blank');
    await page.goto(`${page0}#solution=${s}&avancement=${a}${nuit}${['mine', 'galeries', 'demeure'].includes(s) ? '&interieur' : ''}`);
    await page.waitForSelector('body[data-pret]');
    await page.waitForTimeout(150);
    images.push(await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png')));
  }
  const url = await page.evaluate(async (liste) => {
    const c = document.createElement('canvas');
    const [l, h] = [468, 540];
    c.width = l * 4 + 18;
    c.height = h * 2 + 6;
    const x = c.getContext('2d');
    for (const [i, u] of liste.entries()) {
      const im = new Image();
      im.src = u;
      await im.decode();
      x.drawImage(im, (i % 4) * (l + 6), Math.floor(i / 4) * (h + 6), l, h);
    }
    return c.toDataURL('image/png');
  }, images);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(sortie, `maquette-${s}.png`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(s);
}
for (const [nom, width, height, d] of [['portrait', 390, 844, 2], ['paysage', 844, 390, 2], ['ordinateur', 1280, 800, 1]]) {
  const p = await navigateur.newPage({ viewport: { width, height }, deviceScaleFactor: d });
  await p.goto(`${page0}#solution=demeure&avancement=100&roche=calcaire&interieur`);
  await p.waitForSelector('body[data-pret]');
  await p.waitForTimeout(200);
  await p.screenshot({ path: join(sortie, `maquette-page-${nom}.png`), fullPage: nom !== 'ordinateur' });
  // Cible du doigt trop petite, ou débordement de côté ?
  console.log(nom, await p.evaluate(() => ({ petits: [...document.querySelectorAll('button, input')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent), deborde: document.documentElement.scrollWidth > innerWidth })));
  await p.close();
}
await navigateur.close();
process.exit(erreurs ? 1 : 0);
