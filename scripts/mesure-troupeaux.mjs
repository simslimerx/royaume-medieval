/**
 * Fluidité avec un grand troupeau : soixante grosses bêtes à l'écran, deux cents dans le pays.
 *   node scripts/mesure-troupeaux.mjs                  téléphone portrait (processeur ralenti 4 fois) et ordinateur
 *   node scripts/mesure-troupeaux.mjs --dossier=../autre-copie --cas=vide     la même vue dans une autre version du jeu, qui n'a pas de troupeaux
 * Cas `gibier` : là où vivent le plus de bêtes sauvages ; `fuite` : les mêmes, et trois personnes au milieu d'elles. Avec `--dossier`, on compare à la version d'avant la chasse.
 * Cas : vide (la ferme sans une bête), poules (soixante volailles), troupeau (60 à l'écran, 200 en tout). Le navigateur d'essai imite la carte graphique avec le processeur :
 * seuls les écarts entre deux cas comptent, pas les nombres eux-mêmes.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, createServer, preview } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const ici = process.cwd();
const duree = Number(options.duree ?? 8) * 1000;
const tours = Number(options.tours ?? 3);
const cas = (options.cas ?? 'vide,poules,troupeau').split(',');
const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, S, F] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/ferme.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const f = F.ferme({ l: 30, h: 30, etable: 0, taille: 'moyenne', graine: 5 });
const t = F.troupe;
const base = F.auJour(F.nourrir(f, F.remplir(f.e, 'meule_foin', 'fourrage', 38)), 14, 11);
const parties = {
  vide: base,
  poules: F.regler(base, { troupes: [t('poule', 40), t('oie', 20)] }),
  troupeau: F.regler(F.regler(F.autreEnclos(base, { x: f.o.x, y: f.o.y + 44 }, 30, 24), { troupes: [t('vache', 20), t('cochon', 20), t('mouton', 20)] }), { troupes: [t('vache', 20), t('mouton', 90), t('chevre', 30)] }, 1),
};
// Les bêtes sauvages : tout le pays découvert, et l'endroit où il y en a le plus.
const lieux = { vide: f.milieu, poules: f.milieu, troupeau: f.milieu };
if (cas.includes('gibier') || cas.includes('fuite')) {
  const C = await v.ssrLoadModule('/src/jeu/banc/chasse.ts');
  const { groupesAutour } = await v.ssrLoadModule('/src/simulation/chasse.ts');
  parties.gibier = C.decouvrirTout(base);
  const tous = groupesAutour(parties.gibier, f.milieu, 400).filter((g) => g.nombre);
  const [, la] = tous.map((g) => [tous.filter((q) => Math.hypot(q.animal.x - g.animal.x, q.animal.y - g.animal.y) < 16).reduce((n, q) => n + q.nombre, 0), g.animal]).sort((a, b) => b[0] - a[0])[0];
  lieux.gibier = lieux.fuite = { x: la.x, y: la.y };
  let e = parties.gibier;
  for (let i = 0; i < 3; i++) e = F.engager(e, 'paysan', { x: la.x - 8 + 8 * i, y: la.y - 6 + 6 * i }, `marcheur-${i}`);
  parties.fuite = e;
}
// Une journée de calcul, sans écran.
for (const [nom, e] of Object.entries(parties)) if (cas.includes(nom)) {
  S.avancer(e, 24);
  const l = Array.from({ length: 5 }, () => { const a = performance.now(); S.avancer(e, 24); return performance.now() - a; }).sort((a, b) => a - b);
  console.log(`${nom} : une journée de jeu se calcule en ${l[2].toFixed(0)} ms (${l[0].toFixed(0)} à ${l[4].toFixed(0)})`);
}
const textes = Object.fromEntries(Object.entries(parties).map(([k, e]) => [k, JSON.stringify({ nom: 'La ferme', partie: M.serialiser(e) })]));
await v.close();

process.chdir(resolve(options.dossier ?? '.'));
const dossier = mkdtempSync(join(tmpdir(), 'mesure-troupeaux-'));
await build({ root: process.cwd(), logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
const serveur = await preview({ root: process.cwd(), logLevel: 'error', build: { outDir: dossier }, preview: { port: 7700 + (process.pid % 200) } });
process.chdir(ici);
const navigateur = await chargerPlaywright().chromium.launch();
const VUES = { 'téléphone portrait': [{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 4], ordinateur: [{ viewport: { width: 1366, height: 768 } }, 1] };
const mediane = (l) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) / 2)];
try {
  for (const [vue, [contexte, cpu]] of Object.entries(VUES)) {
    const res = Object.fromEntries(cas.map((k) => [k, []]));
    // Les cas alternent : une gêne passagère de la machine ne tombe pas toujours sur le même.
    for (let tour = 0; tour < tours; tour++) for (const k of cas) {
      const ctx = await navigateur.newContext({ ...contexte, locale: 'fr-FR' });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.error(e.stack));
      await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html`);
      await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
      await page.locator('.entree').filter({ has: page.locator('b', { hasText: 'Reprendre une partie copiée' }) }).first().click();
      await page.locator('.dialogue textarea').fill(textes[k]);
      await page.locator('.dialogue .principal').click();
      await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
      const m = lieux[k];
      await page.evaluate((p) => { const { session: s } = window.jeu; s.camera.recadrer({ x0: p.x - 15, y0: p.y - 15, x1: p.x + 15, y1: p.y + 15 }, { marge: 0, anime: false }); }, m);
      await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 60000 }).catch(() => {});
      await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
      await page.waitForTimeout(4000);
      for (const mode of ['repos', 'glisser']) {
        // Le temps que le processeur passe aux bêtes, à part du reste : il ne dépend pas de la carte graphique imitée.
        await page.evaluate(() => {
          const m = window.jeu.moteur;
          if (window.compte) { window.compte.ms = 0; return; }
          const c = (window.compte = { ms: 0, dans: 0 });
          const suivre = (o, f) => { const vrai = o?.[f]; if (vrai) o[f] = function (...a) { const t0 = performance.now(); c.dans++; try { return vrai.apply(this, a); } finally { if (!--c.dans) c.ms += performance.now() - t0; } }; };
          suivre(m.basseCour, 'betes');
          suivre(m.monde?.animaux, 'avancer');
        });
        const ecarts = await page.evaluate(([d, bouge]) => new Promise((fin) => {
          const l = [];
          let avant = 0;
          const debut = performance.now();
          const pas = (x) => {
            if (avant) l.push(x - avant);
            avant = x;
            if (bouge) window.jeu.session.camera.deplacer(Math.sin((x - debut) / 500) * 5, Math.cos((x - debut) / 700) * 5);
            if (performance.now() - debut < d) requestAnimationFrame(pas); else fin(l);
          };
          requestAnimationFrame(pas);
        }), [duree, mode === 'glisser']);
        const tri = [...ecarts].sort((a, b) => a - b);
        const vues = await page.evaluate(() => { const a = window.jeu.moteur.monde?.animaux; return a ? [...a.individus.values()].filter((i) => /^(volaille\/|troupeau\/|a:)/.test(i.bete.cle) && i.case >= 0).length : 0; });
        const betes = (await page.evaluate(() => window.compte.ms)) / ecarts.length;
        res[k].push({ mode, betes, images: (1000 * ecarts.length) / ecarts.reduce((a, b) => a + b, 0), pire: 1000 / tri[Math.floor(tri.length * 0.95)], vues });
      }
      if (options.photo && !tour) await page.screenshot({ path: `${options.photo}-${vue.replace(/\W/g, '')}-${k}.png` });
      await ctx.close();
    }
    for (const k of cas) for (const mode of ['repos', 'glisser']) {
      const l = res[k].filter((x) => x.mode === mode);
      console.log(`${vue}, ${mode}, ${k} : ${mediane(l.map((x) => x.images)).toFixed(1)} images par seconde (de ${Math.min(...l.map((x) => x.images)).toFixed(1)} à ${Math.max(...l.map((x) => x.images)).toFixed(1)}), 95 % au-dessus de ${mediane(l.map((x) => x.pire)).toFixed(1)}, ${mediane(l.map((x) => x.vues))} bêtes peintes, ${mediane(l.map((x) => x.betes)).toFixed(2)} ms par image pour elles`);
    }
  }
} finally {
  await navigateur.close();
  await serveur.close();
  rmSync(dossier, { recursive: true, force: true });
}
process.exit(0);
