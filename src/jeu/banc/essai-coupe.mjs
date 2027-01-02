/**
 * Une maison à cheval sur plusieurs blocs paraît-elle entière, même quand les abords de l'écran tardent ?
 *   node src/jeu/banc/essai-coupe.mjs [dossier d'une page déjà construite] [captures]
 * Sur un téléphone, les ouvriers mettent des secondes à peindre ce qui est hors de l'écran : on les simule en retenant ces
 * livraisons-là. L'écran doit alors être le même que si tout était arrivé. Densité 3, deux ouvriers.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3];
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-coupe-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const page = await (await navigateur.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true })).newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(String(e.stack)));
await page.goto(`${serveur.resolvedUrls.local[0]}banc.html?nu=1&fixe=1&temps=1.3&ouvriers=2&carte=moyenne&graine=7&maisons=12&echelle=11&tout=1`);
await page.waitForFunction(() => window.banc, null, { timeout: 90000 });
let fautes = 0;
for (let n = 0; n < 6; n++) {
  const r = await page.evaluate(async (n) => {
    const { moteur: m, camera, etat } = window.banc.lire();
    const c = m.chantier;
    const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
    const pret = async (max) => {
      for (const t = performance.now(); performance.now() - t < max; await attendre(50)) {
        lacher();
        if (m.pret()) return true;
      }
      return false;
    };
    const photo = () => new Promise((f) => {
      const vrai = m.peindreGuides;
      m.peindreGuides = (...a) => {
        vrai.apply(m, a);
        delete m.peindreGuides;
        const k = Object.assign(document.createElement('canvas'), { width: 390, height: 844 });
        k.getContext('2d').drawImage(m.canvas, 0, 0, 390, 844);
        f(k);
      };
      m.retaille = true;
    });
    // Ce qui n'est pas attendu à l'écran reste chez l'ouvrier.
    const recevoir = c.recevoir.bind(c);
    let retenues = [];
    // Demandée d'avance, puis entrée à l'écran : l'ouvrier la rend.
    const lacher = () => {
      const [oui, non] = [true, false].map((v) => retenues.filter((l) => (c.enCours.get(l.cle) ?? 9) < 3.3 === v));
      retenues = non;
      for (const l of oui) recevoir(l);
    };
    c.recevoir = (l) => {
      if ((c.enCours.get(l.cle) ?? 0) < 3.3) recevoir(l);
      else retenues.push(l);
    };
    // Le cas le plus dur : une maison au bord droit, et le bord de l'écran juste avant celui des plus grandes tuiles de sol (64 m).
    const demi = 390 / 2 / 11;
    const vues = etat.maisons.flatMap((h) => [1, 3, 6].map((d) => ({ h, cx: Math.ceil((h.x + 4) / 64) * 64 - d - demi }))).filter(({ h, cx }) => h.x + 4 < cx + demi && h.x + 4 > cx - demi);
    const { h, cx } = vues[n % vues.length];
    // Comme à l'arrivée : rien en mémoire.
    m.images.vider();
    m.fiches.vider();
    m.suivis.clear();
    m.aRefaire = true;
    Object.assign(camera, { cx: cx + 300, cy: h.y, echelle: 11 });
    await attendre(300);
    Object.assign(camera, { cx, cy: h.y + 4 + n * 1.7 });
    await attendre(200);
    const net = await pret(20000);
    await attendre(1200);
    const peint = m.couverture(m.jeu);
    const avant = await photo();
    delete c.recevoir;
    for (const l of retenues) c.recevoir(l);
    await attendre(300);
    await pret(20000);
    for (const b of m.jeu.blocs.values()) b.sale = { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 };
    m.aRefaire = true;
    for (let i = 0; i < 100 && [...m.jeu.cases(m.zone, m.limite)].some((q) => !m.jeu.lire(q.i, q.j)?.peint || m.jeu.lire(q.i, q.j).sale); i++) await attendre(50);
    await attendre(400);
    const reference = await photo();
    const lire = (k) => k.getContext('2d').getImageData(0, 0, 390, 844).data;
    const [a, b] = [lire(avant), lire(reference)];
    let ecart = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 120) ecart++;
    return { net, peint, ecart: ecart / (390 * 844), images: [avant.toDataURL(), reference.toDataURL()] };
  }, n);
  const faute = !r.net || r.peint < 1 || r.ecart > 0.004;
  if (faute) fautes++;
  console.log(`vue ${n + 1} : ${(100 * r.ecart).toFixed(2)} % de l'écran faux${r.net ? '' : ', jamais prête'}, ${Math.round(100 * r.peint)} % des blocs peints${faute ? '  ← FAUTE' : ''}`);
  if (captures) r.images.forEach((u, k) => writeFileSync(join(captures, `coupe-${n + 1}-${k ? 'reference' : 'vue'}.png`), Buffer.from(u.split(',')[1], 'base64')));
}
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} vues fausses.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
