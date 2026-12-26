/**
 * Vue fixe en lisière de forêt, de 16 h à 20 h, temps ×1 : les ombres s'allongent, l'écran doit rester fluide.
 *   node src/jeu/banc/essai-soir.mjs [dossier d'une page déjà construite] [ralentissement, 1 par défaut]
 * Compte les blocs peints par image (indépendant de la machine), et vérifie que l'écran ne montre jamais deux soleils à la fois.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const frein = Number(process.argv[3] ?? 1);
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-soir-'));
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

const r = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
  const { maisons } = s.partie.etat;
  const moyenne = (c) => maisons.reduce((q, h) => q + h[c], 0) / maisons.length;
  s.partie.reglerVitesse(0);
  s.partie.reglerHeure(16);
  Object.assign(s.camera.vue, { cx: moyenne('x') - 52, cy: moyenne('y') + 30, echelle: 17 });
  await attendre(1500);
  for (const t = performance.now(); performance.now() - t < 30000 && !m.pret(); await attendre(40));
  await attendre(4000);
  let [images, blocs, pire, damiers, passages, avant, ici] = [0, 0, 0, 0, 0, 0, 0];
  const ecarts = [];
  const { rendre, peindreBloc, afficherEcran, avancerPasse } = m;
  m.peindreBloc = function (...a) { const e = peindreBloc.apply(this, a); ici += e; return e; };
  m.avancerPasse = function (...a) { const j = this.jeu; avancerPasse.apply(this, a); if (this.jeu !== j) passages++; };
  m.afficherEcran = function (...a) {
    afficherEcran.apply(this, a);
    const soleils = new Set(this.jeu.cases(this.zone, this.limite).map((c) => this.jeu.lire(c.i, c.j)).filter((b) => b?.peint).map((b) => b.soleil));
    if (soleils.size > 1) damiers++;
  };
  s.partie.reglerVitesse(1);
  await attendre(1000);
  m.rendre = (...a) => {
    ici = 0;
    rendre.apply(m, a);
    const t = performance.now();
    if (avant) ecarts.push(t - avant);
    avant = t;
    images++;
    blocs += ici;
    pire = Math.max(pire, ici);
  };
  await attendre(38000);
  Object.assign(m, { rendre });
  for (const k of ['peindreBloc', 'afficherEcran', 'avancerPasse']) delete m[k];
  ecarts.sort((a, b) => a - b);
  return { ips: (1000 * ecarts.length) / ecarts.reduce((a, b) => a + b, 0), p99: ecarts[Math.floor(ecarts.length * 0.99)], pire, damiers, passages };
});
// Sur une machine occupée par autre chose, le nombre de passages ne dit rien du moteur ; les deux autres mesures, si.
const lente = r.ips < 20;
const faute = r.pire > 8 || r.damiers > 0 || (!lente && r.passages < 10);
console.log(`${r.ips.toFixed(0)} images/s, 99 % sous ${r.p99.toFixed(0)} ms ; ${r.passages} passages d'ombres, au pire ${r.pire.toFixed(1)} blocs dans une image, ${r.damiers} images à deux soleils${lente ? ' ; machine trop occupée pour juger des passages' : ''}${faute ? '  ← FAUTE' : ''}`);
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(faute || erreurs.length ? 'Essai raté.' : 'Essai réussi.');
process.exit(faute || erreurs.length ? 1 : 0);
