/**
 * Sols peints dehors : rue, chemin, cour, parquet.
 *   node src/jeu/banc/essai-sols.mjs [dossier d'une page déjà construite] [captures]
 * Compare l'écran au rendu de référence ; donne un coup de pinceau et de gomme, et compare à la même vue repeinte de zéro ;
 * suit la rue image par image pendant une promenade, la mémoire vide : elle ne doit jamais être coupée.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3];
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-sols-'));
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
const ouvrir = async (options) => {
  const page = await navigateur.newPage({ viewport: { width: L, height: L }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => erreurs.push(String(e.stack)));
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await page.goto(`${serveur.resolvedUrls.local[0]}banc.html?nu=1&fixe=1&temps=1.3&scene=sols&carte=petite&graine=12&maisons=1&tout=1&cx=2&cy=2&echelle=26&${options}`);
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
  const page = await ouvrir(options);
  await outiller(page);
  const url = page.url();
  const vue = await page.evaluate(async () => [...await window.o.photo()]);
  if (captures) writeFileSync(join(captures, `sols-${nom}.png`), await page.screenshot());
  await page.goto(`${url}&reference=1`);
  await page.waitForFunction(() => document.body.dataset.pret === 'oui', null, { timeout: 90000 });
  if (captures) writeFileSync(join(captures, `sols-${nom}-reference.png`), await page.screenshot());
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
for (const [nom, sol, x, y, l, h] of [['on peint une cour', 'paves', 18, 14, 9, 5], ['on prolonge le chemin', 'terre_battue', 12, 28, 6, 3], ['on gomme un bout de rue', null, 24, 27, 3, 6]]) {
  const r = await page.evaluate(async ([sol, x, y, l, h]) => {
    const { photo, ecart, pret, aNeuf } = window.o;
    const m = window.banc.lire().moteur;
    const avant = await photo();
    const vues = [];
    const t0 = performance.now();
    let premiere = 0;
    const { x: dx, y: dy } = window.banc.lire().etat.carte.jeu?.depart ?? { x: 0, y: 0 };
    const c = window.banc.lire().camera;
    const [X, Y] = [Math.round((c.cx - 14 + x) * 2), Math.round((c.cy - 14 + y - 8) * 2)];
    window.banc.etat((e) => ({
      ...e,
      dallages: e.dallages.map((d) => ({
        ...d,
        cases: { ...d.cases, lignes: d.cases.lignes.map((ligne, j) => {
          if (j < Y || j >= Y + 2 * h) return ligne;
          const cases = new Set();
          for (let i = 0; i < ligne.length; i += 2) for (let k = ligne[i]; k < ligne[i + 1]; k++) cases.add(k);
          for (let k = X; k < X + 2 * l; k++) if (d.sol === sol) cases.add(k); else cases.delete(k);
          const res = [];
          for (const k of [...cases].sort((a, b) => a - b)) if (res.at(-1) === k) res[res.length - 1] = k + 1; else res.push(k, k + 1);
          return res;
        }) },
      })),
    }));
    let flou = 0;
    const niveau = m.monde.sol.montre;
    for (; performance.now() - t0 < 1500 || !m.pret();) {
      await new Promise(requestAnimationFrame);
      if (m.monde.sol.montre < niveau) flou++;
      if (!premiere && m.scene.sol.some((q) => q.exacte) && m.pret()) premiere = performance.now() - t0;
      if (performance.now() - t0 > 15000) break;
    }
    await pret();
    const apres = await photo();
    await aNeuf();
    return { change: ecart(avant, apres), faux: ecart(apres, await photo()), flou, ms: Math.round(premiere) };
  }, [sol, x, y, l, h]);
  dire(r.change > 2000 && r.faux < 30 && !r.flou, `${nom} : ${r.change} pixels changés, net en ${r.ms} ms, ${r.flou} images floues, ${r.faux} faux`);
}
if (captures) writeFileSync(join(captures, 'sols-peints.png'), await page.screenshot());

// Une promenade le long de la rue, mémoire vide : sur son axe, jamais d'herbe entre deux morceaux.
const r = await page.evaluate(async () => {
  const { attendre } = window.o;
  const { moteur: m, camera, etat } = window.banc.lire();
  const c0 = { ...camera };
  const rue = etat.dallages.find((d) => d.sol === 'paves').cases;
  const dedans = (x, y) => { const l = rue.lignes[Math.floor(y * 2)]; for (let i = 0; i < l.length; i += 2) if (x * 2 >= l[i] && x * 2 < l[i + 1]) return true; return false; };
  // Assez loin du bord pour qu'aucun brin d'herbe ni lissage n'y morde.
  const coeur = (x, y) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].every(([a, b]) => dedans(x + a, y + b));
  let [images, coupees, pire] = [0, 0, 0];
  const k = Object.assign(document.createElement('canvas'), { width: 190, height: 190 }).getContext('2d', { willReadFrequently: true });
  const vrai = m.peindreGuides;
  m.peindreGuides = (...a) => {
    vrai.apply(m, a);
    const cam = window.banc.lire().camera;
    k.drawImage(m.canvas, 0, 0, 190, 190);
    const d = k.getImageData(0, 0, 190, 190).data;
    let [pave, herbe] = [0, 0];
    for (let j = 1; j < 189; j += 2) for (let i = 1; i < 189; i += 2) {
      const p = m.ecranVersMonde(cam, { x: i * 4, y: j * 4 });
      if (!coeur(p.x, p.y)) continue;
      const q = (j * 190 + i) * 4;
      if (d[q + 1] > d[q] * 1.12 && d[q + 1] > d[q + 2] * 1.35) herbe++; else pave++;
    }
    images++;
    // Des arbres et des toits passent devant : on ne compte que ce qui a la couleur de l'herbe.
    const part = herbe / Math.max(1, herbe + pave);
    pire = Math.max(pire, part);
    if (part > 0.06) coupees++;
  };
  for (let n = 0; n < 8; n++) {
    if (n % 2 === 0) { m.images.vider(); m.fiches.vider(); m.suivis.clear(); m.monde.montrees.clear(); m.aRefaire = true; }
    const de = window.banc.lire().camera.cx;
    const vers = c0.cx + (n % 2 ? -1 : 1) * (12 + 3 * n);
    const t0 = performance.now();
    for (let u = 0; u < 1;) { u = Math.min(1, (performance.now() - t0) / 900); window.banc.camera({ ...c0, cx: de + (vers - de) * u }); await new Promise(requestAnimationFrame); }
    await attendre(1200);
  }
  delete m.peindreGuides;
  return { images, coupees, pire };
});
dire(r.images > 60 && !r.coupees, `promenade : ${r.images} images, rue coupée dans ${r.coupees} (au plus ${(100 * r.pire).toFixed(1)} % d'herbe sur son axe)`);
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} fautes.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
