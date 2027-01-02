/**
 * Ponts et portails : trois routes d'avant converties en sols, sur une rivière et à travers clôtures, haie et muret.
 *   node src/jeu/banc/essai-ponts.mjs [dossier d'une page déjà construite] [captures]
 * Compare l'écran au rendu de référence, ouvre et ferme chaque portail ; en retire un ; retire un pont ;
 * et vérifie, mémoire vide, que le chemin ne paraît jamais sans son pont.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3];
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-ponts-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const erreurs = [];
let fautes = 0;
const dire = (bon, texte) => {
  if (!bon) fautes++;
  console.log(`${texte}${bon ? '' : '  ← FAUTE'}`);
};
const L = 760;
const ouvrir = async (options, echelle = 17) => {
  const page = await navigateur.newPage({ viewport: { width: L, height: L }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => erreurs.push(String(e.stack)));
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await page.goto(`${serveur.resolvedUrls.local[0]}banc.html?nu=1&fixe=1&temps=1.3&scene=ponts&carte=moyenne&graine=3&maisons=1&cx=0&cy=0&echelle=${echelle}&${options}`);
  await page.waitForFunction(() => document.body.dataset.pret === 'oui', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return page;
};
/** Outils posés dans la page : photo, attente, comparaison. */
const outiller = (page) => page.evaluate((L) => {
  const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
  const m = () => window.banc.lire().moteur;
  const lire = (source) => {
    const k = Object.assign(document.createElement('canvas'), { width: L, height: L }).getContext('2d', { willReadFrequently: true });
    k.drawImage(source, 0, 0, L, L);
    return k.getImageData(0, 0, L, L).data;
  };
  window.o = {
    attendre,
    ecart: (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 100) n++;
      return n;
    },
    photo: () => new Promise((f) => {
      const g = m();
      const vrai = g.peindreGuides;
      g.peindreGuides = (...a) => { vrai.apply(g, a); delete g.peindreGuides; f(lire(g.canvas)); };
      g.retaille = true;
    }),
    pret: async () => {
      await attendre(150);
      for (const t = performance.now(); performance.now() - t < 20000 && !m().pret(); await attendre(40));
      await attendre(500);
    },
    aNeuf: async () => {
      const g = m();
      for (const b of g.jeu.blocs.values()) b.sale = { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 };
      g.aRefaire = true;
      await attendre(300);
      for (let i = 0; i < 100 && [...g.jeu.cases(g.zone, g.limite)].some((q) => g.jeu.lire(q.i, q.j)?.sale !== null); i++) await attendre(50);
      await attendre(300);
    },
  };
}, L);

for (const [nom, options] of [['jour', 'heure=13'], ['nuit', 'heure=23'], ['hiver', 'heure=13&jour=43']]) {
  const page = await ouvrir(options, 30);
  await outiller(page);
  const url = page.url();
  const vue = await page.evaluate(async () => [...await window.o.photo()]);
  if (captures) writeFileSync(join(captures, `ponts-${nom}.png`), await page.screenshot());
  await page.goto(`${url}&reference=1`);
  await page.waitForFunction(() => document.body.dataset.pret === 'oui', null, { timeout: 90000 });
  if (captures) writeFileSync(join(captures, `ponts-${nom}-reference.png`), await page.screenshot());
  const n = await page.evaluate(([a, L]) => {
    const k = Object.assign(document.createElement('canvas'), { width: L, height: L }).getContext('2d');
    k.drawImage(document.querySelector('#scene'), 0, 0, L, L);
    const b = k.getImageData(0, 0, L, L).data;
    let q = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 100) q++;
    return q;
  }, [vue, L]);
  const part = (100 * n) / (L * L);
  dire(part < 3, `${nom} : ${part.toFixed(2)} % de l'écran s'écarte du rendu de référence`);
  await page.close();
}

const page = await ouvrir('heure=13');
await outiller(page);
const portails = await page.evaluate(() => window.banc.lire().etat.traces.flatMap((t) => (t.portails ?? []).map((p) => [t.type, p.id])));
for (const [type, id] of portails) for (const sens of ['ferme', 'rouvre']) {
  const r = await page.evaluate(async (id) => {
    const { photo, ecart, pret, aNeuf } = window.o;
    const m = window.banc.lire().moteur;
    const avant = await photo();
    const vus = new Set();
    const vrai = m.composer;
    m.composer = function (...a) { for (const q of a[0]) if (q.pose.id.endsWith(`/g${id}`)) vus.add(q.pose.sujet.etat.ouverture); return vrai.apply(this, a); };
    const ok = window.banc.basculer(id);
    await window.o.attendre(900);
    await pret();
    delete m.composer;
    const apres = await photo();
    await aNeuf();
    return { ok, pas: vus.size, change: ecart(avant, apres), faux: ecart(apres, await photo()) };
  }, id);
  dire(r.ok && r.pas >= 2 && r.change > 60 && r.faux < 30, `${type}, on ${sens} : ${r.pas} positions, ${r.change} pixels changés, ${r.faux} faux`);
}
// Le soir, un portail « fermé la nuit » se ferme sans que personne n'y touche.
const soir = await page.evaluate(async (id) => {
  const m = window.banc.lire().moteur;
  const lire = () => m.scene.acteurs.find((a) => a.pose.id.endsWith(`/g${id}`))?.pose.sujet.etat;
  window.banc.etat((e) => ({ ...e, portes: {}, horloge: { ...e.horloge, heure: 19.9 }, traces: e.traces.map((t) => ({ ...t, portails: t.portails?.map((p) => ({ ...p, habitude: 'nuit' })) })) }));
  await window.o.attendre(1500);
  const avant = lire();
  window.banc.etat((e) => ({ ...e, horloge: { ...e.horloge, heure: 20.4 } }));
  await window.o.attendre(2200);
  return [avant, lire()];
}, portails[0][1]);
dire(soir[0]?.ouverture === 1 && soir[1]?.ouverture === 0 && soir[1]?.barree, `portail fermé la nuit : ouvert à 19 h 54, ${soir[1]?.barree ? 'barré' : 'ouvert'} à 20 h 24`);
await page.close();

// Retirer un portail referme la clôture ; retirer un pont rend la rivière.
const page2 = await ouvrir('heure=13');
await outiller(page2);
for (const [nom, quoi] of [['un portail retiré', 'portail'], ['un pont retiré', 'pont'], ['un pont changé de sol', 'sol']]) {
  const r = await page2.evaluate(async (quoi) => {
    const { photo, ecart, pret, aNeuf } = window.o;
    const avant = await photo();
    window.banc.etat((e) => quoi === 'portail' ? { ...e, traces: e.traces.map((t, i) => (i ? t : { ...t, portails: t.portails.slice(1) })) } : quoi === 'pont' ? { ...e, ponts: e.ponts.slice(1) } : { ...e, ponts: e.ponts.map((p) => ({ ...p, sol: 'brique' })) });
    await pret();
    const apres = await photo();
    await aNeuf();
    return { change: ecart(avant, apres), faux: ecart(apres, await photo()) };
  }, quoi);
  dire(r.change > 150 && r.faux < 30, `${nom} : ${r.change} pixels changés, ${r.faux} faux`);
}
if (captures) writeFileSync(join(captures, 'ponts-retouches.png'), await page2.screenshot());
await page2.close();

// Mémoire vide, dix arrivées : combien de temps le chemin est-il à l'écran sans son pont ?
const page3 = await ouvrir('heure=13');
await outiller(page3);
const seul = await page3.evaluate(async () => {
  const { attendre } = window.o;
  const { moteur: m, camera } = window.banc.lire();
  const c0 = { ...camera };
  let [images, sans, pire, depuis] = [0, 0, 0, 0];
  const vrai = m.afficherEcran;
  m.afficherEcran = function (...a) {
    vrai.apply(this, a);
    const t = performance.now();
    images++;
    // Le sol détaillé est montré, le pont est dans l'écran, et il manque.
    const p = window.banc.lire().etat.ponts[0];
    const vu = this.scene && !this.scene.trous.length && this.zone.x0 < p.a.x && this.zone.x1 > p.b.x && [...this.jeu.cases(this.zone, this.limite)].some((q) => { const b = this.jeu.lire(q.i, q.j); return b?.peint && b.ne !== Infinity; });
    if (vu && !this.scene.collages.some((c) => c.acteur.pose.id === `p:${p.id}`)) { sans++; depuis ||= t; pire = Math.max(pire, t - depuis); } else depuis = 0;
  };
  for (let n = 0; n < 10; n++) {
    Object.assign(camera, { cx: c0.cx - 70, cy: c0.cy });
    await attendre(500);
    m.images.vider(); m.fiches.vider(); m.suivis.clear(); m.monde.montrees.clear(); m.aRefaire = true;
    if (n % 2) { const t0 = performance.now(); for (let u = 0; u < 1;) { u = Math.min(1, (performance.now() - t0) / 700); camera.cx = c0.cx - 70 * (1 - u); await new Promise(requestAnimationFrame); } } else Object.assign(camera, c0);
    await attendre(2200);
  }
  delete m.afficherEcran;
  return { images, sans, pire: Math.round(pire) };
});
dire(seul.images > 60 && seul.pire < 400, `dix arrivées : ${seul.images} images, chemin sans son pont dans ${seul.sans}, au plus ${seul.pire} ms`);
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} fautes.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
