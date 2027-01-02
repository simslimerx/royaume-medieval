/**
 * Une vue neuve paraît-elle d'un seul coup ? Pays d'essai, densité 3, deux ouvriers, processeur ralenti, rien en mémoire.
 *   node src/jeu/banc/essai-vagues.mjs [dossier d'une page déjà construite] [captures] [ralentissement, 4 par défaut]
 * On compare chaque image à la dernière : une « vague » est un groupe de choses qui apparaît. Le sol seul, puis tout le reste : une.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3] || null;
const frein = Number(process.argv[4] ?? 4);
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-vagues-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const contexte = await navigateur.newContext({ viewport: { width: 390, height: 836 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'fr-FR' });
await contexte.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }));
const page = await contexte.newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(String(e.stack)));
await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html#essai`);
await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
await page.locator('.entree').filter({ hasText: 'Nouveau pays' }).first().click();
await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 120000 });
await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 60000 });
await (await contexte.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: frein });

const VUES = [['village, bas', 0, 14, 11], ['village, droite', 22, -6, 11], ['forêt et pont', -4, 34, 11], ['de près', 6, 4, 26],
  // Une vraie promenade : dix secondes ici, puis on glisse d'un écran et demi en une seconde.
  ['promenade vers le bas', -10, -30, 11, [0, 70]], ['promenade vers la droite', -30, 6, 11, [48, 0]]];
let fautes = 0;
for (const [n, [nom, dx, dy, echelle, pas]] of VUES.entries()) {
  const r = await page.evaluate(async ({ dx, dy, echelle, pas }) => {
    const { session: s, moteur: m } = window.jeu;
    const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
    const { maisons } = s.partie.etat;
    const moyenne = (c) => maisons.reduce((q, h) => q + h[c], 0) / maisons.length;
    const [x, y] = [moyenne('x') + dx, moyenne('y') + dy];
    s.partie.reglerVitesse(0);
    // On arrive de loin, sans rien en mémoire.
    Object.assign(s.camera.vue, { cx: x - 90, cy: y - 90, echelle });
    await attendre(1200);
    m.images.vider();
    m.fiches.vider();
    m.suivis.clear();
    m.monde.montrees.clear();
    m.aRefaire = true;
    const [L, H] = [130, 278];
    const k = Object.assign(document.createElement('canvas'), { width: L, height: H }).getContext('2d', { willReadFrequently: true });
    const vues = [];
    let debut = 0;
    let derniere = 0;
    const vrai = m.rendre;
    let pire = 0;
    let avant = 0;
    m.rendre = (...a) => {
      const t = performance.now();
      if (debut && avant) pire = Math.max(pire, t - avant);
      avant = t;
      const c = m.composeA;
      vrai.apply(m, a);
      if (!debut || m.composeA === c || performance.now() - derniere < 60) return;
      derniere = performance.now();
      k.drawImage(m.canvas, 0, 0, L, H);
      vues.push({ t: derniere - debut, d: k.getImageData(0, 0, L, H).data, image: k.canvas.toDataURL('image/jpeg', 0.8) });
    };
    debut = performance.now();
    Object.assign(s.camera.vue, { cx: x, cy: y, echelle });
    if (pas) {
      while (!m.pret()) await attendre(50);
      await attendre(10000);
      const t0 = performance.now();
      for (let u = 0; u < 1;) {
        u = Math.min(1, (performance.now() - t0) / 1000);
        Object.assign(s.camera.vue, { cx: x + pas[0] * u, cy: y + pas[1] * u });
        await new Promise((f) => requestAnimationFrame(f));
      }
      vues.length = 0;
      pire = 0;
      debut = performance.now();
    }
    await attendre(250);
    while (performance.now() - debut < 40000 && !m.pret()) await attendre(30);
    const net = performance.now() - debut;
    await attendre(1500);
    delete m.rendre;
    const fin = vues.at(-1).d;
    // Le sol se précise sans vague : on ne compte que les écarts francs.
    const faux = vues.map(({ d }) => {
      let q = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - fin[i]) + Math.abs(d[i + 1] - fin[i + 1]) + Math.abs(d[i + 2] - fin[i + 2]) > 110) q++;
      return q / (L * H);
    });
    // Un fondu dure quelques images : ce qui baisse à moins de 300 ms d'écart est la même vague.
    const vagues = [];
    for (let i = 1; i < vues.length; i++) {
      const gain = faux[i - 1] - faux[i];
      if (gain < 0.0015) continue;
      const v = vagues.at(-1);
      if (v && vues[i].t - v.fin < 300) Object.assign(v, { fin: vues[i].t, part: v.part + gain });
      else vagues.push({ debut: vues[i].t, fin: vues[i].t, part: gain });
    }
    const suite = vagues.length ? vues.filter((v, i) => i === 0 || vagues.some((w) => v.t === w.fin)).map((v) => v.image) : [vues.at(-1).image];
    return { net, pire, vagues, suite };
  }, { dx, dy, echelle, pas });
  // Le sol et les routes, puis tout le reste d'un coup ; et, si l'appareil est très lent, une dernière vague. Avant 0,6 s, c'est le sol.
  const total = r.vagues.reduce((q, v) => q + v.part, 0) || 1;
  const faute = r.vagues.filter((v) => v.part / total >= 0.03 && v.fin > 600).length > 3;
  if (faute) fautes++;
  console.log(`${nom} : ${r.vagues.length} vague(s) ${r.vagues.map((v) => `${(v.fin / 1000).toFixed(1)} s (${Math.round((100 * v.part) / total)} %)`).join(', ')} ; prête à ${(r.net / 1000).toFixed(1)} s ; pire écart ${Math.round(r.pire)} ms${faute ? '  ← FAUTE' : ''}`);
  if (captures) r.suite.forEach((u, k) => writeFileSync(join(captures, `vagues-${n + 1}-${k}.jpg`), Buffer.from(u.split(',')[1], 'base64')));
}
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} vues par morceaux.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
