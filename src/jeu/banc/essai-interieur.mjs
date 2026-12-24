/**
 * Quand on touche une maison, son toit s'efface-t-il sur un intérieur complet ? Pays d'essai, densité 3, deux ouvriers.
 *   node src/jeu/banc/essai-interieur.mjs [dossier d'une page déjà construite] [captures] [ralentissement, 4 par défaut]
 * Trois maisons touchées dès que la vue est prête, rien en mémoire ; puis une quatrième, après huit secondes de calme.
 * On compte les meubles qui paraissent après le premier instant où l'on voit l'intérieur.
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
  dossier = mkdtempSync(join(tmpdir(), 'essai-interieur-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const contexte = await navigateur.newContext({ viewport: { width: 390, height: 836 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'fr-FR' });
await contexte.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }));
const page = await contexte.newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(String(e.stack)));
await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html`);
await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
await page.locator('.entree').filter({ hasText: 'Nouveau pays' }).first().click();
await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 120000 });
await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 60000 });
await (await contexte.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: frein });

let fautes = 0;
for (let n = 0; n < 4; n++) {
  const r = await page.evaluate(async (n) => {
    const { session: s, moteur: m } = window.jeu;
    const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
    const { maisons, meubles } = s.partie.etat;
    // Les mieux meublées : le cas le plus long.
    const combien = (h) => meubles.filter((q) => q.maisonId === h.id).length;
    const maison = [...maisons].sort((a, b) => combien(b) - combien(a) || (a.id < b.id ? -1 : 1))[n];
    const c = maison.pieces.flatMap((p) => p.contour);
    const [cx, cy] = ['x', 'y'].map((k) => maison[k] + c.reduce((q, p) => q + p[k], 0) / c.length);
    s.partie.reglerVitesse(0);
    for (const id of [...s.toits]) s.basculerToitDe(id);
    Object.assign(s.camera.vue, { cx: cx - 120, cy: cy - 90, echelle: 11 });
    await attendre(1500);
    m.images.vider();
    m.fiches.vider();
    m.suivis.clear();
    m.monde.montrees.clear();
    m.aRefaire = true;
    Object.assign(s.camera.vue, { cx, cy, echelle: 11 });
    await attendre(300);
    for (const t = performance.now(); performance.now() - t < 40000 && !m.pret(); await attendre(30));
    if (n === 3) await attendre(8000);
    // À cette taille, un sol qui se précise ne change rien ; un meuble qui paraît, si.
    const cote = 66;
    const k = Object.assign(document.createElement('canvas'), { width: cote, height: cote }).getContext('2d', { willReadFrequently: true });
    k.imageSmoothingQuality = 'high';
    const vues = [];
    let derniere = 0;
    const vrai = m.rendre;
    const debut = performance.now();
    m.rendre = (...a) => {
      const avant = m.composeA;
      vrai.apply(m, a);
      if (m.composeA === avant || performance.now() - derniere < 60) return;
      derniere = performance.now();
      const p = s.camera.versEcran({ x: cx, y: cy });
      const e = m.canvas.width / 390;
      const w = 15 * 11;
      k.drawImage(m.canvas, (p.x - w / 2) * e, (p.y - w / 2) * e, w * e, w * e, 0, 0, cote, cote);
      const presents = new Set(m.scene.acteurs.filter((q) => q.pose.sujet.genre === 'meuble').map((q) => q.pose.id));
      vues.push({ enCours: !!m.lot || !!m.ancien, t: derniere - debut, toit: m.toits.get(maison.id)?.t ?? 1, meubles: meubles.filter((q) => q.maisonId === maison.id && presents.has(`m:${q.id}`)).length, d: k.getImageData(0, 0, cote, cote).data, image: k.canvas.toDataURL('image/jpeg', 0.9) });
    };
    s.basculerToitDe(maison.id);
    const total = combien(maison);
    for (const t = performance.now(); performance.now() - t < 30000; await attendre(50)) if (vues.at(-1)?.toit === 0 && m.pret() && vues.at(-1).meubles >= total) break;
    await attendre(1500);
    m.rendre = vrai;
    const fin = vues.at(-1).d;
    const faux = vues.map(({ d }) => {
      let q = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - fin[i]) + Math.abs(d[i + 1] - fin[i + 1]) + Math.abs(d[i + 2] - fin[i + 2]) > 110) q++;
      return q / (cote * cote);
    });
    // Une fois le toit effacé (et le fondu fini), plus rien ne doit apparaître.
    const ouvert = vues.findIndex((v) => v.toit === 0);
    // La dernière image du fondu se peint en coulisse : on attend qu'elle soit montrée.
    const montre = vues.findIndex((v, i) => i >= ouvert && !v.enCours && v.t > vues[ouvert].t);
    const apres = vues.findIndex((v, i) => i >= montre && v.t > vues[montre].t + 100);
    const vagues = [];
    for (let i = Math.max(1, apres); i < vues.length; i++) {
      const gain = faux[i - 1] - faux[i];
      // Moins d'un centième : un dessin qui se précise. Un petit meuble en retard, lui, se voit au nombre de meubles.
      if (gain < 0.008) continue;
      const v = vagues.at(-1);
      if (v && vues[i].t - v.fin < 300) Object.assign(v, { fin: vues[i].t, part: v.part + gain });
      else vagues.push({ debut: vues[i].t, fin: vues[i].t, part: gain });
    }
    const suite = [vues[0], vues[Math.max(0, apres)], ...vagues.map((w) => vues.find((v) => v.t === w.fin)), vues.at(-1)].map((v) => v.image);
    return { total, debutOuverture: vues.find((v) => v.toit < 1)?.t, aLOuverture: vues[ouvert]?.meubles, vagues, manque: faux[Math.max(0, apres)], suite };
  }, n);
  const faute = r.vagues.length > 0 || r.manque > 0.01 || r.aLOuverture < r.total;
  if (faute) fautes++;
  console.log(`maison ${n + 1} (${r.total} meubles)${n === 3 ? ', après 8 s de calme' : ''} : le toit s'efface à ${(r.debutOuverture / 1000).toFixed(1)} s avec ${r.aLOuverture} meubles, ${(100 * r.manque).toFixed(1)} % de l'intérieur manque ; ensuite ${r.vagues.length} vague(s) ${r.vagues.map((v) => `${(v.fin / 1000).toFixed(1)} s`).join(', ')}${faute ? '  ← FAUTE' : ''}`);
  if (captures) r.suite.forEach((u, k) => writeFileSync(join(captures, `interieur-${n + 1}-${k}.jpg`), Buffer.from(u.split(',')[1], 'base64')));
}
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} intérieurs par morceaux.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
