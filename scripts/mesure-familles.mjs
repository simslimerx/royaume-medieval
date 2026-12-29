/**
 * Ce que coûtent les familles : les règles, puis ce que lit chaque image, sans famille, avec une, et avec trente-cinq.
 *   node scripts/mesure-familles.mjs
 *   node scripts/mesure-familles.mjs --ecran --cas=ville,ville-sans,ville-loin,ville-loin-sans [--format=ordinateur]   la ville de 35 familles et 40 ouvriers, de près et de loin
 *   node scripts/mesure-familles.mjs --ecran [--tours=3] [--duree=6] [--cas=personne,ouvriers,famille,six,ouvriers24] [--dossier=../autre-copie] [--profil]
 * Chaque mesure est la meilleure de cinq : la machine peut être partagée. `--ecran` joue la même vue dans la page : la même maison, avec personne, quatre ouvriers, une famille de
 * quatre, six familles, ou autant d'ouvriers (trois bêchent, le quatrième va et vient). Le navigateur d'essai imite la carte graphique avec le processeur : seuls les écarts entre deux cas comptent.
 * Sur une machine occupée, les morceaux de carte repeints disent mieux le travail que les images par seconde.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, createServer, preview } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));

const v = await createServer({ logLevel: 'error', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const [M, c, S, D] = await Promise.all(['/src/modele/index.ts', '/src/carte/index.ts', '/src/simulation/index.ts', '/src/jeu/banc/domaine.ts'].map((x) => v.ssrLoadModule(x)));
M.brancherCarte(c.generateur, c.climatPour);
const d = D.domaine({ graine: 1 });
const attend = D.quandIlsAttendent(d.e);
const f = D.familles(attend)[0];
const r = S.installerFamille(attend, f.id, 'loue', { x: d.pre.x + 2, y: d.pre.y + 2, l: 12, h: Math.ceil(f.surface / 12) });
if (!r.ok) throw new Error(r.raison);
const une = D.jusqua(r.etat, (e) => D.familles(e)[0].etape === 'installee' && e.horloge.heure > 8.9 && e.horloge.heure < 10);
const avec = (l) => ({ ...une, simulation: { ...une.simulation, familles: { ...une.simulation.familles, familles: l } } });
/** La même famille, trente-cinq fois : le compte, les trajets et le dessin de trente-cinq. Au même endroit : seule la marche y gagne. */
const bis = (n) => JSON.parse(JSON.stringify(D.familles(une)[0]).replaceAll('famille-1', `famille-${n}`).replace('"numero":1,', `"numero":${n},`));
if ('ecran' in options) await ecran();
const cas = 'ecran' in options ? {} : { 'sans famille': avec([]), 'une famille': une, '35 familles': avec(Array.from({ length: 35 }, (_, i) => bis(i + 1))) };
const mieux = (faire) => Math.min(...Array.from({ length: 5 }, () => { const t = performance.now(); faire(); return performance.now() - t; }));
for (const [nom, e] of Object.entries(cas)) {
  S.avancer(e, 24);
  const jour = mieux(() => { let q = e; for (let k = 0; k < 1440; k++) q = S.avancer(q, 1 / 60); });
  // Une image à ×1 : trois millièmes d'heure de plus, tout relu.
  const images = Array.from({ length: 600 }, (_, k) => ({ ...e, horloge: { ...e.horloge, heure: e.horloge.heure + k / 1e5 } }));
  const lire = mieux(() => { for (const x of images) { const q = { ...x }; const t = S.portesTenues(q); S.gens(S.avecFamilles(q, t)); S.charrettesDesFamilles(q); } });
  console.log(`${nom.padEnd(13)} : une minute de jeu ${(jour / 1440).toFixed(4)} ms ; lire les gens et les maisons, par image ${(lire / 600).toFixed(4)} ms (${S.gens(e).length} gens)`);
}
await v.close();

/** Images par seconde, dans la page construite, caméra immobile sur le pré. */
async function ecran() {
  const { ssrLoadModule } = v;
  const F = await ssrLoadModule.call(v, '/src/jeu/banc/ferme.ts');
  const tours = Number(options.tours ?? 3);
  const duree = Number(options.duree ?? 6) * 1000;
  const voulus = (options.cas ?? 'personne,ouvriers,famille,six,ouvriers24').split(',');
  const p0 = D.familles(une)[0];
  // Une famille de quatre, tout le monde debout, sur un pré dégagé ; six : chacune chez elle, en deux rangs.
  const ordonnee = (n) => {
    let e = d.e;
    const jouees = [];
    for (let k = 0; k < n; k++) {
      let q = D.quandIlsAttendent(e);
      const qui = D.familles(q).find((x) => x.etape === 'attend');
      // Quatre personnes dans chacune : deux parents, deux enfants.
      const m = p0.membres[0];
      const membres = [0, 1, 2, 3].map((i) => ({ id: `${qui.id}/${i + 1}`, nom: ['Colin', 'Jeanne', 'Robin', 'Alix'][i], sexe: i % 2 ? 'femme' : 'homme', ne: q.simulation.pas - [30, 28, 9, 6][i] * 48 * 1440 - 1, ...(i < 2 && { metier: m.metier }) }));
      q = { ...q, simulation: { ...q.simulation, familles: { ...q.simulation.familles, familles: q.simulation.familles.familles.map((x) => (x.id === qui.id ? { ...x, membres, surface: 90 } : x)) }, richesse: { ...q.simulation.richesse, niveau: 12 } } };
      const places = Array.from({ length: 26 * 25 }, (_, i) => ({ x: d.pre.x + (i % 25), y: d.pre.y - (n > 1 ? 4 : 0) + Math.floor(i / 25), l: 10, h: 8 }));
      const r = S.installerFamille(q, qui.id, 'loue', places.find((p) => S.trierParcelle(q, qui.id, p).valide) ?? places[0]);
      if (!r.ok) throw new Error(r.raison);
      e = r.etat;
      jouees.push(qui.id);
    }
    return D.jusqua(e, (x) => D.familles(x).filter((f) => jouees.includes(f.id)).every((f) => f.etape === 'installee') && x.horloge.heure >= 13.4 && x.horloge.heure < 14.5 && (Math.floor(x.horloge.jour) + 1) % 7 !== 0, 24 * 90);
  };
  const villes = voulus.some((k) => k.startsWith('ville'));
  const autres = voulus.some((k) => !k.startsWith('ville'));
  const [un, six] = !autres ? [null, null] : [ordonnee(1), voulus.some((k) => ['six', 'ouvriers24'].includes(k)) ? ordonnee(6) : null];
  const ouvriers = (e, n) => { let q = e; for (let i = 0; i < n; i++) q = F.engager(q, ['paysan', 'bucheron', 'macon', 'menuisier'][i % 4], { x: d.pre.x + 3 + (i % 8) * 4, y: d.pre.y + 11 + Math.floor(i / 8) * 3 }, `ouvrier-${i}`); return F.donner(F.donner(q, 'pain', 400, { x: d.pre.x + 14, y: d.pre.y + 20.5 }), 'bois', 200, { x: d.pre.x + 16, y: d.pre.y + 20.5 }); };
  // De la terre à bêcher sous leurs yeux, un carré pour chacun : les ouvriers restent à l'écran. Le personnage du joueur, lui, ne s'en mêle pas.
  const avecChamp = (e) => {
    let q = e;
    for (let k = 0; k < 4; k++) {
      const cases = Array.from({ length: 24 }, (_, i) => ({ x: d.pre.x + k * 3 + (i % 3), y: d.pre.y + 10 + Math.floor(i / 3) }));
      const c = S.creerChamp(q, cases, 'legumes');
      if (c.ok) q = c.etat;
    }
    return { ...q, simulation: { ...q.simulation, personnes: q.simulation.personnes.map((x) => (x.id === S.ID_JOUEUR ? { ...x, autonome: false } : x)) } };
  };
  // Trente-cinq familles, quarante ouvriers : la ville du chapitre.
  let laVille = null;
  if (villes) {
    const V = await ssrLoadModule.call(v, '/src/jeu/banc/village.ts');
    let e = ouvriers(V.uneVille(V.auDebutDe(V.unVillage(6), 'ordinaire'), 35), 40);
    e = D.jusqua(e, (x) => x.horloge.heure >= 13.4 && x.horloge.heure < 14.5 && (Math.floor(x.horloge.jour) + 1) % 7 !== 0, 24 * 9);
    laVille = e;
    const n = D.familles(e);
    console.log(`la ville : ${n.length} familles, ${n.reduce((s, x) => s + x.membres.length, 0)} âmes, ${e.simulation.personnes.length - 1} ouvriers, ${n.length + e.maisons.length} maisons, ${n.reduce((s, x) => s + (x.exterieurs?.length ?? 0) + (x.traces?.length ?? 0), 0)} objets et clôtures chez elles`);
  }
  const [champ1, champ6] = [autres && avecChamp(un), six && avecChamp(six)];
  const etats = { ...(laVille && Object.fromEntries(['ville', 'ville-sans', 'ville-loin', 'ville-loin-sans'].map((k) => [k, laVille]))), ...(autres && { personne: champ1, ouvriers: ouvriers(champ1, 4), famille: champ1 }), ...(six && { six: champ6, ouvriers24: ouvriers(champ6, 24) }) };
  const textes = Object.fromEntries(voulus.map((k) => [k, JSON.stringify({ nom: 'Le domaine', partie: M.serialiser(etats[k]) })]));
  const ici = process.cwd();
  process.chdir(resolve(options.dossier ?? '.'));
  const dossier = mkdtempSync(join(tmpdir(), 'mesure-familles-'));
  await build({ root: process.cwd(), logLevel: 'error', build: { outDir: dossier, emptyOutDir: true, ...('profil' in options && { minify: false }) } });
  const serveur = await preview({ root: process.cwd(), logLevel: 'error', build: { outDir: dossier }, preview: { port: 7900 + (process.pid % 90) } });
  process.chdir(ici);
  const navigateur = await chargerPlaywright().chromium.launch();
  const res = Object.fromEntries(voulus.map((k) => [k, []]));
  try {
    for (let tour = 0; tour < tours; tour++) for (const k of voulus) {
      const ctx = await navigateur.newContext(options.format === 'ordinateur' ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR' } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.error(e.stack));
      await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html`);
      await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
      await page.locator('.entree').filter({ has: page.locator('b', { hasText: 'Reprendre une partie copiée' }) }).first().click();
      await page.locator('.dialogue textarea').fill(textes[k]);
      await page.locator('.dialogue .principal').click();
      await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
      const large = k === 'six' || k === 'ouvriers24' ? 32 : k.startsWith('ville') ? (k.includes('loin') ? 90 : 32) : 0;
      await page.evaluate(([p, g]) => { window.jeu.session.camera.recadrer({ x0: p.x, y0: p.y, x1: p.x + (g || 12), y1: p.y + (g > 32 ? g : 20) }, { marge: 0, anime: false }); window.jeu.session.partie.reglerVitesse(1); }, [d.pre, large]);
      await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 60000 }).catch(() => {});
      // Les mêmes maisons, mais leurs gens ne se montrent pas.
      if (/personne|ouvriers|sans/.test(k)) await page.evaluate(() => { const m = window.jeu.moteur; const vrai = m.lireGens; m.lireGens = function (...a) { return vrai.apply(this, a).filter((g) => !g.famille); }; });
      // Trois ouvriers sur quatre bêchent, le dernier va et vient : ils restent tous à l'écran.
      if (/ouvriers/.test(k)) await page.evaluate((pre) => {
        const m = window.jeu.moteur; const vrai = m.lireGens;
        m.lireGens = function (...a) {
          const t = performance.now() / 1000; let i = -1;
          return vrai.apply(this, a).map((g) => {
            if (!g.id.startsWith('ouvrier-')) return g;
            i++;
            const [x, y] = [pre.x + 1.5 + (i % 4) * 3, pre.y + 11 + Math.floor(i / 4) * 1.4];
            const { signe: _s, contrat: _c, ...reste } = g;
            if (i % 4 < 3) return { ...reste, x, y, lieu: 'dehors', dessin: { x, y, angle: i, pose: 'becher', phase: (t / 2.2 + i / 7) % 1, nuit: 0 } };
            const [d, sens] = [(t * 1.3 + i) % 12, Math.floor((t * 1.3 + i) / 12) % 2 ? -1 : 1];
            const q = pre.x + (sens > 0 ? d : 12 - d);
            return { ...reste, x: q, y, lieu: 'dehors', dessin: { x: q, y, angle: sens > 0 ? 0 : Math.PI, pose: 'marcher', phase: (d / 1.4) % 1, nuit: 0 } };
          });
        };
      }, d.pre);
      // Tant que les ouvriers peignent encore ce qui vient de paraître, on ne mesurerait qu'eux.
      await page.evaluate(() => new Promise((fin) => { let depuis = 0; const debut = performance.now(); const voir = () => { const c = window.jeu.moteur.chantier; if (c.enAttente || c.enCours.size || c.livrees) depuis = 0; else depuis ||= performance.now(); if ((depuis && performance.now() - depuis > 1500) || performance.now() - debut > 40000) fin(Math.round(performance.now() - debut)); else setTimeout(voir, 100); }; voir(); }));
      const cdp = await ctx.newCDPSession(page);
      if ('profil' in options) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
      const r = await page.evaluate((duree) => new Promise((fin) => {
        const { moteur: m } = window.jeu;
        // Ce que coûte une image au moteur, à part de la carte graphique imitée ; et les attitudes peintes, les morceaux recomposés.
        const c = { ms: 0, neuves: 0, dessinees: 0, morceaux: 0, m2: 0 };
        const bloc = m.peindreBloc;
        m.peindreBloc = function (j, b, qui, ...a) { if (qui && b.sale) { c.morceaux++; c.m2 += (b.sale.x1 - b.sale.x0) * (b.sale.y1 - b.sale.y0); } return bloc.call(this, j, b, qui, ...a); };
        const vrai = m.rendre;
        m.rendre = function (...a) { const t = performance.now(); const avant = this.dessineA; try { return vrai.apply(this, a); } finally { c.ms += performance.now() - t; if (this.dessineA !== avant) c.dessinees++; } };
        const f = m.foule;
        const peindre = f?.peindre;
        if (f) f.peindre = function (...a) { c.neuves++; return peindre.apply(this, a); };
        const debut = performance.now();
        let n = 0;
        const pas = () => {
          n++;
          if (performance.now() - debut < duree) return void requestAnimationFrame(pas);
          m.rendre = vrai; m.peindreBloc = bloc; if (f) f.peindre = peindre;
          const s = (performance.now() - debut) / 1000;
          fin({ images: n / s, dessinees: c.dessinees / s, ms: c.ms / n, neuves: c.neuves / s, morceaux: c.morceaux / Math.max(1, c.dessinees), m2: c.m2 / Math.max(1, c.dessinees), vus: m.foule?.vus.length ?? 0, directs: m.foule?.vus.filter((v) => v.direct).length ?? 0 });
        };
        requestAnimationFrame(pas);
      }), duree);
      if ('profil' in options) {
        const { profile } = await cdp.send('Profiler.stop');
        const propre = new Map();
        const par = new Map(profile.nodes.map((x) => [x.id, x]));
        profile.samples.forEach((id, i) => { const x = par.get(id); const nom = `${x.callFrame.functionName || '(anonyme)'}:${x.callFrame.lineNumber}:${x.callFrame.columnNumber}`; propre.set(nom, (propre.get(nom) ?? 0) + profile.timeDeltas[i] / 1000); });
        console.log(k, [...propre].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([n, t]) => `${n} ${t.toFixed(0)} ms`).join(' | '));
      }
      if (options.photo && !tour) await page.screenshot({ path: `${options.photo}-${k}.png` });
      res[k].push(r);
      await ctx.close();
    }
    const med = (l) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) / 2)];
    for (const k of voulus) {
      const l = res[k];
      const m = (c) => med(l.map((x) => x[c]));
      console.log(`${k.padEnd(10)} : ${m('images').toFixed(1)} images par seconde (${l.map((x) => x.images.toFixed(0)).join(', ')}) ; ${m('dessinees').toFixed(1)} redessinées ; moteur ${m('ms').toFixed(2)} ms par image ; ${m('morceaux').toFixed(1)} morceaux de carte repeints par image dessinée (${m('m2').toFixed(1)} m²) ; ${m('neuves').toFixed(1)} attitudes peintes par seconde ; ${m('vus')} gens à l’écran, dont ${m('directs')} posés tels quels`);
    }
  } finally {
    await navigateur.close();
    await serveur.close();
    rmSync(dossier, { recursive: true, force: true });
  }
}
process.exit(0);
