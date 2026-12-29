/**
 * Fluidité sous la pluie, la neige et la brume : la même vue de la même ferme, par tous les temps.
 *   node scripts/mesure-ciel.mjs                         téléphone portrait (processeur ralenti 4 fois) et ordinateur
 *   node scripts/mesure-ciel.mjs --ecran=petite          sans que la carte graphique imitée ne sature : images choisies et travail du moteur au repos
 *   node scripts/mesure-ciel.mjs --cas=beau,orage --tours=5 --ville=1
 * Cas : sans (beau, météo éteinte), beau, nuage, pluie, orage, neige, brume, vent ; `-legeres` ou `-coupees` à la suite d'un cas pour l'autre réglage.
 * Le navigateur d'essai imite la carte graphique avec le processeur : seuls comptent les écarts entre deux cas, et le temps passé dans le moteur (ms).
 * L'allègement automatique est coupé pendant la mesure : on veut le coût entier.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, createServer, preview } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const duree = Number(options.duree ?? 5) * 1000;
const tours = Number(options.tours ?? 3);
const cas = (options.cas ?? 'sans,beau,pluie,orage,neige,brume,vent,orage-legeres,orage-coupees').split(',');
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, S, F] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/ciel.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const { f, etats } = F.sousLeCiel();
const { meteo: _meteo, ...sim } = etats.beau.simulation;
etats.sans = { ...etats.beau, simulation: sim };
// Une journée de calcul, sans écran, avec et sans la météo.
for (const nom of ['sans', 'beau', 'orage']) {
  S.avancer(etats[nom], 24);
  const l = Array.from({ length: 7 }, () => { const a = performance.now(); S.avancer(etats[nom], 24); return performance.now() - a; }).sort((a, b) => a - b);
  console.log(`${nom} : une journée de jeu se calcule en ${l[3].toFixed(0)} ms (${l[0].toFixed(0)} à ${l[6].toFixed(0)})`);
}
// Le jeu en pause : les gens et l'heure ne bougent pas d'un cas à l'autre.
const textes = Object.fromEntries(Object.entries(etats).map(([k, e]) => [k, JSON.stringify({ nom: 'La ferme', partie: M.serialiser({ ...e, horloge: { ...e.horloge, vitesse: 0 } }) })]));
await v.close();
const dossier = mkdtempSync(join(tmpdir(), 'mesure-ciel-'));
await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7900 + (process.pid % 90) } });
const navigateur = await chargerPlaywright().chromium.launch();
const VUES = { 'téléphone portrait': [{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 4], ordinateur: [{ viewport: { width: 1366, height: 768 } }, 1], /* Assez petit pour que la carte graphique imitée suive : on y lit combien d'images le moteur choisit de dessiner. */ 'petite fenêtre': [{ viewport: { width: 400, height: 320 } }, 1] };
const mediane = (l) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) / 2)];
try {
  for (const [vue, [contexte, cpu]] of Object.entries(VUES)) {
    if (options.ecran && !vue.startsWith(options.ecran)) continue;
    const res = Object.fromEntries(cas.map((k) => [k, []]));
    for (let tour = 0; tour < tours; tour++) for (const k of cas) {
      const [temps, reglage] = k.split('-');
      const ctx = await navigateur.newContext({ ...contexte, locale: 'fr-FR' });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.error(e.stack));
      if (reglage) await page.addInitScript((x) => localStorage.setItem('royaume.ciel', x), reglage);
      await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html${temps === 'sans' ? '#eteins=meteo' : ''}`);
      await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
      await page.locator('.entree').filter({ has: page.locator('b', { hasText: 'Reprendre une partie copiée' }) }).first().click();
      await page.locator('.dialogue textarea').fill(textes[temps]);
      await page.locator('.dialogue .principal').click();
      await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
      await page.evaluate((p) => { const { session: s, moteur: m } = window.jeu; if (m.ciel) m.ciel.regule = false; s.partie.reglerVitesse(0); s.camera.recadrer({ x0: p.x - 14, y0: p.y - 14, x1: p.x + 14, y1: p.y + 14 }, { marge: 0, anime: false }); }, f.milieu);
      await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 60000 }).catch(() => {});
      await page.waitForTimeout(5000);
      await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
      for (const mode of ['repos', 'glisser']) {
        const r = await page.evaluate(([d, bouge]) => new Promise((fin) => {
          const m = window.jeu.moteur;
          const l = [];
          const c = { ciel: 0, moteur: 0, dessins: 0, blocs: 0 };
          const suivre = (o, f, cle) => { const vrai = o[f]; o[f] = function (...a) { const t0 = performance.now(); try { return vrai.apply(this, a); } finally { c[cle] += performance.now() - t0; } }; return () => { delete o[f]; }; };
          const lacher = [suivre(m, 'rendre', 'moteur'), ...(m.ciel ? [suivre(m, 'pleuvoir', 'ciel')] : [])];
          const image0 = m.image;
          let avant = 0; let peints = 0; let image = image0;
          const debut = performance.now();
          const pas = (x) => {
            if (avant) l.push(x - avant);
            avant = x;
            if (m.image !== image) { image = m.image; peints += m.peints; }
            if (bouge) window.jeu.session.camera.deplacer(Math.sin((x - debut) / 500) * 5, Math.cos((x - debut) / 700) * 5);
            if (performance.now() - debut < d) return void requestAnimationFrame(pas);
            lacher.forEach((g) => g());
            const s = (performance.now() - debut) / 1000;
            fin({ l, ciel: c.ciel / Math.max(1, m.image - image0), moteur: c.moteur / l.length, parSeconde: c.moteur / s, dessins: (m.image - image0) / s, blocs: peints / s });
          };
          requestAnimationFrame(pas);
        }), [duree, mode === 'glisser']);
        const tri = [...r.l].sort((a, b) => a - b);
        res[k].push({ mode, ...r, images: (1000 * r.l.length) / r.l.reduce((a, b) => a + b, 0), pire: 1000 / tri[Math.floor(tri.length * 0.95)] });
      }
      if (options.photo && !tour) await page.screenshot({ path: `${options.photo}-${vue.replace(/\W/g, '')}-${k}.png` });
      await ctx.close();
    }
    for (const mode of ['repos', 'glisser']) for (const k of cas) {
      const l = res[k].filter((x) => x.mode === mode);
      const m = (q) => mediane(l.map((x) => x[q]));
      console.log(`${vue}, ${mode}, ${k} : ${m('images').toFixed(1)} i/s (de ${Math.min(...l.map((x) => x.images)).toFixed(1)} à ${Math.max(...l.map((x) => x.images)).toFixed(1)}), 95 % au-dessus de ${m('pire').toFixed(1)} ; ${m('dessins').toFixed(1)} images dessinées et ${m('parSeconde').toFixed(0)} ms de moteur par seconde ; ${m('ciel').toFixed(2)} ms par image pour le ciel ; ${m('blocs').toFixed(1)} blocs repeints par seconde`);
    }
  }
} finally {
  await navigateur.close();
  await serveur.close();
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(0);
