/** Fluidité de l'aperçu de la carte sur un petit téléphone : node scripts/mesure-carte.mjs [ralentissement] */
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node-tools/node_modules/playwright'));
}
const frein = Number(process.argv[2] ?? 4);
const adresse = pathToFileURL(resolve('dist-fichier/apercu-carte.html')).href;
const navigateur = await chromium.launch();
for (const reglages of process.argv[3] ? [process.argv[3]] : ['vers=village', 'vers=village&toits', 'vers=village&heure=22.5', 'vers=village&toits&heure=22.5', 'vers=forets', 'taille=grande', 'vers=village&toits&sans-ouvrier']) {
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await contexte.newPage();
  page.on('pageerror', (e) => console.log(e.stack));
  page.on('console', (m) => m.type() === 'error' && console.log(m.text()));
  const cdp = await contexte.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: frein });
  let t = Date.now();
  await page.goto(`${adresse}#${reglages}`);
  const nette = () => page.waitForSelector('body[data-nette="true"]', { timeout: 90000 }).then(() => Date.now() - t);
  const ouverture = await nette();
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    globalThis.images = [];
    let avant = performance.now();
    const f = (n) => { globalThis.images.push(n - avant); avant = n; requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  const travail = () => page.evaluate(() => { const d = document.body.dataset; return `${d.tuiles} tuiles, ${(d.temps / d.tuiles).toFixed(0)} ms chacune`; });
  const depart = await travail();
  const releve = () => page.evaluate(() => { const i = globalThis.images.splice(0).slice(1); const s = i.reduce((a, b) => a + b, 0); i.sort((a, b) => a - b); return `${(1000 * i.length / s).toFixed(0)} img/s (9/10 en ${i[Math.floor(i.length * 0.9)]?.toFixed(0)} ms, pire ${i.at(-1)?.toFixed(0)})`; });
  const doigts = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await releve();
  await doigts('touchStart', [[300, 600]]);
  for (let k = 1; k <= 60; k++) {
    await doigts('touchMove', [[300 - k * 4, 600 - k * 5]]);
    await page.waitForTimeout(12);
  }
  const glisser = await releve();
  t = Date.now();
  await doigts('touchEnd', []);
  await page.waitForTimeout(60);
  const apresGlisser = await nette();
  await releve();
  await doigts('touchStart', [[150, 400], [240, 450]]);
  for (let k = 1; k <= 50; k++) {
    await doigts('touchMove', [[150 - k * 1.6, 400 - k * 2], [240 + k * 1.6, 450 + k * 2]]);
    await page.waitForTimeout(12);
  }
  const pincer = await releve();
  t = Date.now();
  await doigts('touchEnd', []);
  await page.waitForTimeout(60);
  const apresPincer = await nette();
  console.log(`${reglages} [${await page.evaluate(() => document.body.dataset.equipe)}] ouverture nette ${ouverture} ms (${depart}) | glisser ${glisser}, net après ${apresGlisser} ms | pincer ${pincer}, net après ${apresPincer} ms | en tout ${await travail()}`);
  await contexte.close();
}
await navigateur.close();
