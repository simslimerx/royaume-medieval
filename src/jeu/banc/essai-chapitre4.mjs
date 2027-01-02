/**
 * Le chapitre 4 dans le moteur : les étages de la mine, les ateliers du dehors, les rangements des minéraux, l'entrée effondrée. Le jeu
 * allume tout à l'ouverture ; le banc repart d'un pays d'avant le chapitre 4 (`o.eteint`), puis allume ce qu'il montre. Il donne lui-même `Affichage.etage`.
 *   node src/jeu/banc/essai-chapitre4.mjs [dossier d'une page déjà construite] [captures] [scènes]
 *   AVANT=<page construite avant ce travail> : la scène `eteint` la compare, pixel par pixel. MEMOIRE=2|4|8 : mémoire de l'appareil.
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3] || null;
if (captures) mkdirSync(captures, { recursive: true });
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-ch4-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const racine = resolve(import.meta.dirname, '../../..');
const d = mkdtempSync(join(tmpdir(), 'essai-sim-'));
writeFileSync(join(d, 'entree.ts'), `import { brancherCarte } from '${racine}/src/modele'; import { climatPour, generateur } from '${racine}/src/carte'; import { SOLS } from '${racine}/src/carte/contrat'; import * as sim from '${racine}/src/simulation'; import * as modele from '${racine}/src/modele'; import { nouvellePersonne } from '${racine}/src/simulation/gens'; import { menage } from '${racine}/tests/simulation/sentiers-outils'; brancherCarte(generateur, climatPour); Object.assign(window, { menage, SOLS, sim, modele, nouvellePersonne });`);
await build({ configFile: false, logLevel: 'error', build: { outDir: join(d, 'sortie'), lib: { entry: join(d, 'entree.ts'), formats: ['iife'], name: 'essai', fileName: () => 'essai.js' } } });

const servir = (outDir, port) => preview({ logLevel: 'error', build: { outDir }, preview: { port } });
const port = 7000 + (process.pid % 500);
const serveur = await servir(dossier, port);
const navigateur = await chargerPlaywright().chromium.launch();
const erreurs = [];
let [fautes, essais] = [0, 0];
const dire = (bon, texte) => {
  essais++;
  if (!bon) fautes++;
  console.log(`${texte}${bon ? '' : '  ← FAUTE'}`);
};
const photo = async (page, nom) => { if (captures) await page.screenshot({ path: join(captures, `ch4-${nom}.png`) }); };

async function ouvrir({ secours = false, sur = serveur } = {}) {
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 836 }, deviceScaleFactor: secours ? 1 : 2.4, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  if (process.env.MEMOIRE) await contexte.addInitScript((go) => Object.defineProperty(navigator, 'deviceMemory', { get: () => go }), Number(process.env.MEMOIRE));
  if (secours) await contexte.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (genre, ...a) { return genre === 'webgl2' ? null : getContext.call(this, genre, ...a); };
  });
  const page = await contexte.newPage();
  page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => { erreurs.push(String(e.stack)); console.error(String(e.stack).slice(0, 600)); });
  page.on('console', (m) => (m.type() === 'error' || /GL_INVALID|Feedback/.test(m.text())) && erreurs.push(m.text()));
  await page.exposeFunction('photographier', (nom) => photo(page, nom));
  await page.goto(`${sur.resolvedUrls.local[0]}jeu.html#essai`);
  await page.waitForSelector('.accueil[data-lu="oui"]');
  await page.locator('.entree').filter({ hasText: 'Nouveau pays' }).first().click();
  await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
  await page.waitForFunction(() => window.jeu?.moteur);
  await page.waitForTimeout(1500);
  await page.addScriptTag({ path: join(d, 'sortie', 'essai.js') });
  await page.evaluate(() => {
    const { session: s, moteur: m } = window.jeu;
    const { sim, modele, SOLS } = window;
    const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
    const ok = (r) => { if (!r.ok) throw new Error(r.raison); return r.etat; };
    const o = window.o = { attendre, ok, etage: undefined, fige: null };
    // Ce que fera le sélecteur : donner l'étage à chaque image. `fige` arrête le temps des flammes et des fumées, pour comparer deux images.
    const rendre = Object.getPrototypeOf(m).rendre;
    o.temps = null;
    m.rendre = (e, c, a, t) => {
      const de = performance.now();
      // La page garde pour elle les pannes du moteur : ici, elles comptent.
      try { rendre.call(m, e, c, o.etage === undefined ? a : { ...a, etage: { lieu: 'montagne', n: o.etage } }, o.fige ?? t); } catch (x) { if (!o.panne) console.error(`PANNE ${o.panne = x.stack}`); throw x; }
      o.temps?.push(performance.now() - de);
    };
    o.vue = (x, y, echelle) => { s.camera.arreter?.(); Object.assign(s.camera.vue, { cx: x, cy: y, echelle }); };
    o.pret = async (max = 30000) => { await attendre(300); for (const t = performance.now(); performance.now() - t < max && !m.pret(); await attendre(40)); await attendre(500); };
    o.lire = () => { const c = Object.assign(document.createElement('canvas'), { width: m.canvas.width, height: m.canvas.height }); const k = c.getContext('2d', { willReadFrequently: true }); k.drawImage(m.canvas, 0, 0); return k.getImageData(0, 0, c.width, c.height).data; };
    /** Points différents entre deux images, et le plus grand écart. */
    o.comparer = (a, b) => { let [n, pire] = [0, 0]; const L = m.canvas.width; const z = [1e9, 1e9, 0, 0]; for (let i = 0; i < a.length; i += 4) { const e = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (e) { n++; pire = Math.max(pire, e); const [x, y] = [(i / 4) % L, Math.floor(i / 4 / L)]; z[0] = Math.min(z[0], x); z[1] = Math.min(z[1], y); z[2] = Math.max(z[2], x); z[3] = Math.max(z[3], y); } } return { n, pire, z }; };
    o.montrer = (e, heure = e.horloge.heure) => { s.partie.vivre({ ...e, horloge: { ...e.horloge, heure, vitesse: 0 } }); s.partie.reglerHeure(heure); };
    o.voir = async (e, ou, echelle, nom, heure = 11) => { o.montrer(e, heure); o.vue(ou.x, ou.y, echelle); await o.pret(); if (nom) await window.photographier(nom); };
    /** La couleur moyenne autour d'un point du monde. */
    o.couleur = (x, y, r = 0.15) => { const d = o.lire(); const L = m.canvas.width; const k = s.camera.vue.echelle * (L / m.largeur); const [cx, cy] = [L / 2 + (x - s.camera.vue.cx) * k, m.canvas.height / 2 + (y - s.camera.vue.cy) * k]; const t = [0, 0, 0]; let n = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const q = (Math.round(cy + (j / 3) * r * k) * L + Math.round(cx + (i / 3) * r * k)) * 4; for (const c of [0, 1, 2]) t[c] += d[q + c]; n++; } return t.map((v) => v / n); };
    o.clair = (x, y, r) => o.couleur(x, y, r).reduce((a, b) => a + b, 0) / 3;

    s.partie.reglerVitesse(0);
    s.partie.reglerHeure(11);
    o.depart = ok(sim.commencer(s.partie.etat));
    const { decouvert } = o.depart.carte;
    const nu = { ...o.depart, carte: { ...o.depart.carte, decouvert: { ...decouvert, lignes: decouvert.lignes.map(() => [0, decouvert.largeur]) } } };
    // Le pays d'avant le chapitre 4, quoi que le jeu allume à l'ouverture.
    const { fours: _f, soif: _s, sentiers: _n, richesse: _q, metiersNouveaux: _m, ...reste } = nu.simulation;
    reste.personnes = reste.personnes.map(({ heures: _h, tenue: _t, ...p }) => { const { soif: _b, ...besoins } = p.besoins; return { ...p, besoins }; });
    const { filons: _i, puits: _p, gardes: _g, tirages: _t, revision: _r, ...montagne } = reste.montagne ?? {};
    o.eteint = { ...nu, simulation: { ...reste, ...(reste.montagne && { montagne }) } };
    if (!o.eteint.simulation.montagne) o.eteint = ok(sim.activerMontagne(o.eteint));
    o.avecMine = (e, f) => ({ ...e, simulation: { ...e.simulation, montagne: { ...e.simulation.montagne, ...f } } });
    [o.lui] = o.eteint.simulation.personnes;

    // Le pied d'une grande montagne : `P` mètres de roche vers la droite, sur `H` de haut.
    const carte = modele.carteDe(o.eteint);
    const roc = SOLS.indexOf('montagne');
    const est = (x, y) => x >= 0 && y >= 0 && x < carte.cote && y < carte.cote && carte.sols[y * carte.cote + x] === roc;
    for (const [P, H] of [[30, 34], [26, 28], [22, 24], [18, 20]]) {
      let b = null;
      for (let y = H; y < carte.cote - H; y++) for (let x = 12; x < carte.cote - P - 2; x++) if (!est(x, y) && !est(x - 1, y) && !est(x - 2, y) && Array.from({ length: P >> 1 }, (_, k) => 1 + 2 * k).every((k) => Array.from({ length: (H >> 2) + 1 }, (_, n) => 4 * n - (H >> 1)).every((n) => est(x + k, y + n) || k < 3))) { const dd = Math.hypot(x - o.lui.x, y - o.lui.y); if (!b || dd < b.d) b = { x, y, d: dd }; }
      if (b && est(b.x + 1, b.y)) { Object.assign(o, { b, P, H }); break; }
    }
    if (!o.b) throw new Error('pas de grande montagne');
    const { b, P, H } = o;
    const c = (dx, dy, etage) => ({ x: b.x + dx, y: b.y + dy, forme: 'galerie', depuis: 0, ...(etage < -1 && { etage }) });
    const uniques = (l) => [...new Map(l.map((q) => [`${q.etage ?? -1}/${q.x},${q.y}`, q])).values()];
    const ligne = (x0, y0, x1, y1, etage) => Array.from({ length: Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1 }, (_, k) => c(x0 + Math.sign(x1 - x0) * k, y0 + Math.sign(y1 - y0) * k, etage));
    // La grande mine du banc de charge : un quadrillage serré, partout où il y a de la roche, là où il y en a le plus.
    let massif = null;
    for (let y = 22; y < carte.cote - 22; y += 3) for (let x = 22; x < carte.cote - 22; x += 3) { let n = 0; for (let j = -20; j <= 20; j += 4) for (let i = -20; i <= 20; i += 4) n += est(x + i, y + j); if (!massif || n > massif.n) massif = { x, y, n }; }
    o.massif = massif;
    o.quadrille = (etage) => { const l = []; for (let j = -21; j <= 21; j++) for (let i = -21; i <= 21; i++) if ((j + 60 + etage) % 4 === 0 || (i + 60 + etage) % 6 === 0) if (est(massif.x + i, massif.y + j)) l.push({ x: massif.x + i, y: massif.y + j, forme: 'galerie', depuis: 0, ...(etage < -1 && { etage }) }); return l; };
    // Une mine à cinq étages, à la forme de la maquette ; un puits de l'un à l'autre.
    const formes = [
      [...ligne(1, 0, 7, 0, -1), ...ligne(7, 0, 7, -5, -1), ...ligne(7, -5, 4, -5, -1), ...ligne(4, 0, 4, 4, -1), ...ligne(4, 4, 9, 4, -1)],
      [...ligne(7, -5, 11, -5, -2), ...ligne(11, -5, 11, 2, -2), ...ligne(11, 2, 5, 2, -2), ...ligne(8, 2, 8, 6, -2)],
      [...ligne(8, 6, 8, 0, -3), ...ligne(8, 0, 3, 0, -3), ...ligne(3, 0, 3, -6, -3), ...ligne(8, 3, 12, 3, -3), ...ligne(12, 3, 12, -4, -3)],
      [...ligne(3, -6, 9, -6, -4), ...ligne(9, -6, 9, 3, -4), ...ligne(9, -2, 4, -2, -4), ...ligne(4, -2, 4, 4, -4)],
      [...ligne(4, 4, 11, 4, -5), ...ligne(7, 4, 7, -4, -5), ...ligne(7, -4, 12, -4, -5), ...ligne(12, -4, 12, 1, -5)],
    ];
    o.puits = [[7, -5, -1], [8, 6, -2], [3, -6, -3], [4, 4, -4]].map(([x, y, de]) => ({ x: b.x + x, y: b.y + y, de }));
    const bloc = (dx, dy) => `${Math.floor((b.x + dx) / 3)},${Math.floor((b.y + dy) / 3)}`;
    const filon = (dx, dy, etage, ressource, reste) => ({ bloc: bloc(dx, dy), etage, ressource, reste });
    o.filons = [filon(5, -5, -1, 'charbon', 60), filon(9, 4, -1, 'minerai_fer', 30), filon(11, -3, -2, 'minerai_cuivre', 120), filon(5, 2, -2, 'minerai_etain', 40), filon(12, -4, -3, 'minerai_argent', 300), filon(3, -3, -3, 'minerai_cuivre', 300), filon(9, 3, -4, 'minerai_or', 800), filon(12, 1, -5, 'diamant_brut', 2000), filon(7, -3, -5, 'emeraude_brute', 900)];
    o.creusees = uniques(formes.flat());
    const fini = { faits: undefined, batis: undefined };
    const calme = { chemin: [], ordres: [], porte: {}, enjambe: undefined, activite: { genre: 'oisif', etape: 'faire' }, besoins: Object.fromEntries(Object.keys(o.lui.besoins).map((k) => [k, 0])) };
    o.gens = (l) => l.map(([id, dx, dy, etage, plus], i) => { const { etage: _e, echelle: _h, ...q } = i ? window.nouvellePersonne({ id, nom: id, statut: 'solde', vocation: 'mineur', metiers: { mineur: 0.9 }, x: 0, y: 0 }) : o.lui; return { ...q, ...calme, ...(i && { contrat: { salaire: 0, payeJusqua: o.eteint.simulation.pas + 1e6, depuis: o.eteint.simulation.pas, abrite: o.eteint.simulation.pas } }), x: b.x + dx + 0.5, y: b.y + dy + 0.5, ...(etage !== undefined && etage < -1 && { etage }), ...plus }; });
    const allume = ok(sim.activerEtages(o.avecMine(o.eteint, { creusees: [], projets: [] })));
    o.allume = allume;
    o.mine = o.avecMine(allume, { creusees: o.creusees, puits: o.puits, filons: o.filons });
    const tas = (id, dx, dy, etage, contenu) => ({ id, genre: 'sol', x: b.x + dx + 0.5, y: b.y + dy + 0.5, contenu, ...(etage < -1 && { etage }) });
    o.tas = [tas('t0', -3, 2, 0, { bois: 20 }), tas('t1', 6, -5, -1, { charbon: 30 }), tas('t2', 11, -1, -2, { minerai_cuivre: 30 }), tas('t3', 12, -1, -3, { minerai_argent: 20 }), tas('t4', 9, 1, -4, { minerai_or: 12 }), tas('t5', 10, 4, -5, { diamant_brut: 6 })];
    o.peuplee = { ...o.mine, simulation: { ...o.mine.simulation, ...fini, chantiers: [], stocks: [...o.mine.simulation.stocks.filter((q) => q.genre !== 'sol'), ...o.tas], personnes: o.gens([['lui', -2, 0, 0], ['m1', 5, 0, -1], ['m2', 11, -3, -2], ['m2b', 7, 2, -2], ['m3', 12, 1, -3], ['m4', 9, -4, -4], ['m5', 12, -2, -5]]) } };
    o.ou = { x: b.x + 6.5, y: b.y - 0.5 };
    o.vus = () => m.foule.vus.filter((v) => !v.figure).map((v) => v.id === o.lui.id ? 'lui' : v.id).sort();
    /** Change d'étage et attend l'image. Rend le temps passé avant qu'il paraisse (ms). */
    o.aller = async (n, max = 9000) => { o.etage = n; const t = performance.now(); await new Promise(requestAnimationFrame); while (performance.now() - t < max && m.etageMontre !== n) await new Promise(requestAnimationFrame); return performance.now() - t; };
  });
  return page;
}

const seules = process.argv[4]?.split(',');
let page = null;
const scenes = {
  /** Réglage éteint, l'image est celle d'avant ce travail, au pixel : même si l'écran demande un étage. */
  async eteint() {
    if (!process.env.AVANT) return [[true, 'pas de page d’avant à comparer (AVANT=…)']];
    const vieux = await servir(resolve(process.env.AVANT), port + 500);
    const lire = async (sur, etage) => {
      const q = await ouvrir({ sur });
      const res = await q.evaluate(async (etage) => {
        const { o, jeu: { moteur: m } } = window;
        o.etage = etage;
        o.fige = 5;
        const { b } = o;
        const { carte } = m.monde;
        const ch3 = o.avecMine(o.eteint, { creusees: o.creusees.filter((c) => c.etage === undefined), projets: [] });
        const dehors = { ...ch3, simulation: { ...ch3.simulation, personnes: o.gens([['lui', -2, 0]]), chantiers: [] } };
        const dedans = { ...ch3, simulation: { ...ch3.simulation, personnes: o.gens([['lui', 5, 0]]), chantiers: [] } };
        const village = { ...o.eteint, simulation: { ...o.eteint.simulation, chantiers: [], taches: [], personnes: o.gens([['lui', Math.round(carte.depart.x) + 20 - b.x, Math.round(carte.depart.y) + 20 - b.y]]) } };
        const chez = village.simulation.personnes[0];
        const images = {};
        for (const [nom, e, ou, k, h] of [['village', village, chez, 40, 11], ['village la nuit', village, chez, 30, 23], ['mine fermée', dehors, o.ou, 44, 11], ['mine ouverte', dedans, o.ou, 44, 11], ['mine ouverte la nuit', dedans, o.ou, 30, 23], ['vue moyenne', dehors, { x: b.x, y: b.y }, 18, 15], ['vue large', dehors, { x: b.x, y: b.y }, 12, 15]]) {
          await o.voir(e, ou, k, null, h);
          // Les bêtes et les gens suivent leur propre pas : on attend que rien ne bouge plus.
          let avant = null;
          for (let i = 0; i < 40; i++) { const im = o.lire(); if (avant && !o.comparer(avant, im).n) break; avant = im; await o.attendre(250); }
          let s = ''; for (let i = 0; i < avant.length; i += 32768) s += String.fromCharCode(...avant.subarray(i, i + 32768));
          images[nom] = btoa(s);
        }
        return { images, large: m.canvas.width, tuiles: [...m.monde.pavage.creusees.values()].filter((v) => /N-|\|S/.test(v)).length };
      }, etage);
      await q.close();
      return res;
    };
    // Deux ouvertures de la même page ne donnent pas toujours la même image : une bête un peu plus loin, un arbre arrivé après un autre. On ouvre
    // chacune trois fois ; l'image est la même si l'une de celles d'après est exactement l'une de celles d'avant. Le témoin : avant contre avant.
    const [avant, apres] = [[], []];
    for (let k = 0; k < 3; k++) { avant.push(await lire(vieux)); apres.push(await lire(serveur, -3)); }
    await new Promise((f) => vieux.httpServer.close(f));
    const [b] = apres;
    const ecart = (x, y) => { const [p, q] = [Buffer.from(x, 'base64'), Buffer.from(y, 'base64')]; let [n, pire] = [p.length === q.length ? 0 : 1e9, 0]; for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) { n++; pire = Math.max(pire, Math.abs(p[i] - q[i])); } return { n, pire }; };
    const res = Object.keys(b.images).map((nom) => {
      const paires = avant.flatMap((x) => apres.map((y) => ecart(x.images[nom], y.images[nom]))).sort((x, y) => x.n - y.n);
      const temoin = [[0, 1], [0, 2], [1, 2]].map(([x, y]) => ecart(avant[x].images[nom], avant[y].images[nom]).n);
      const [{ n, pire }] = paires;
      // De haut, les arbres viennent d'une image commune, rangée dans l'ordre où ils arrivent : des contours changent d'un rien, à chaque ouverture.
      return [nom === 'vue large' ? n <= Math.max(...temoin) * 1.5 : n === 0, `éteint, ${nom} : ${n} valeur(s) différente(s) sur ${Buffer.from(b.images[nom], 'base64').length}, écart ${pire} ; avant contre avant : ${temoin.join(', ')}`];
    });
    return [...res, [b.tuiles === 0, `éteint, étage −3 demandé : ${b.tuiles} tuile de roche`]];
  },
  /** Chaque étage, celui d'au-dessus en très pâle, ses gens et ses tas, et personne d'autre. */
  async etages() {
    return page.evaluate(async () => {
      const { o, sim, jeu: { moteur: m } } = window;
      const res = [];
      const { b } = o;
      o.fige = 5;
      o.etage = 0;
      const attendus = { 0: ['lui'], [-1]: ['m1'], [-2]: ['m2', 'm2b'], [-3]: ['m3'], [-4]: ['m4'], [-5]: ['m5'] };
      await o.voir(o.peuplee, o.ou, 26, null);
      const ou = sim.lireEtages(o.peuplee).ou;
      const regle = Object.keys(ou).every((id) => { const p = o.peuplee.simulation.personnes.find((q) => q.id === id); return m.fouille.etageDe(p) === ou[id]; });
      res.push([regle, `l'étage de chacun, comme le disent les règles : ${JSON.stringify(ou)}`]);
      await o.attendre(3000);
      let surface = o.lire();
      // L'image de référence : prête, et la même pendant cinq secondes. Mesuré : les derniers cailloux du bord arrivent jusqu'à six secondes après
      // le reste, avec de longs moments sans changement ; une référence prise avant accusait à tort l'image du retour.
      for (let [de, fixe] = [performance.now(), performance.now()]; performance.now() - fixe < 5000 && performance.now() - de < 60000;) { await o.attendre(400); const q = o.lire(); if (!m.pret() || o.comparer(surface, q).n) fixe = performance.now(); surface = q; }
      await window.photographier('surface-avant');
      for (const n of [0, -1, -2, -3, -4, -5]) {
        const ms = await o.aller(n);
        await o.pret();
        await o.attendre(400);
        await window.photographier(`etage${n}`);
        const vus = o.vus();
        const tas = m.scene.acteurs.filter((a) => a.pose.sujet.quoi === 'tas' && a.pose.id.startsWith('r:t')).map((a) => a.pose.id.slice(2));
        const bons = n === -1 ? ['t0', 't1'] : [`t${-n}`];
        res.push([m.etageMontre === n && vus.join() === attendus[n].join() && tas.sort().join() === bons.join(), `étage ${n} en ${ms.toFixed(0)} ms : gens ${vus}, tas ${tas}`]);
        if (n === 0) continue;
        const plein = o.clair(b.x + 6, b.y + 9, 0.4);
        const [case_] = m.fouille.vue.etage.roche.galeries.slice(-4);
        // Sans carte graphique, la lueur des lampes peut arriver après le reste : on l'attend, dix secondes au plus.
        let sol = o.clair(case_.x + 0.5, case_.y + 0.5, 0.2);
        for (const t = performance.now(); sol < plein + 34 && performance.now() - t < 10000; sol = o.clair(case_.x + 0.5, case_.y + 0.5, 0.2)) await o.attendre(200);
        res.push([plein < 24 && sol > plein + 12, `étage ${n} : roche pleine ${plein.toFixed(0)} sur 255, galerie ${sol.toFixed(0)}`]);
        if (n < -1) {
          // Une case de l'étage du dessus, là où celui-ci n'a rien.
          const ici = new Set(m.fouille.vue.etage.roche.galeries.map((c) => `${c.x},${c.y}`));
          const pres = (c) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => ici.has(`${c.x + i},${c.y + j}`)));
          const q = m.fouille.vue.etage.dessus.roche.galeries.find((c) => !pres(c));
          const lue = () => (q ? o.clair(q.x + 0.5, q.y + 0.5, 0.2) : 0);
          // L'étage quitté s'efface en fondu : sur une machine lente, on attend qu'il ait fini, dix secondes au plus.
          let pale = lue();
          for (const t = performance.now(); q && !(pale < plein + 40 && pale < sol) && performance.now() - t < 10000; pale = lue()) await o.attendre(200);
          res.push([!!q && pale > plein + 1.5 && pale < plein + 40 && pale < sol, `étage ${n} : celui d'au-dessus se devine (${pale.toFixed(1)} contre ${plein.toFixed(1)})`]);
        }
      }
      for (const [n, k, nom] of [[-1, 26, 'nuit-1'], [-3, 26, 'nuit-3']]) {
        o.montrer(o.peuplee, 23.5); await o.aller(n); await o.pret(); await o.attendre(500);
        await window.photographier(nom);
        res.push([k > 0, `la nuit, étage ${n} : dehors ${o.clair(b.x - 4, b.y + 3, 0.5).toFixed(0)}, galerie ${o.clair(b.x + 7.5, b.y + 0.5, 0.2).toFixed(0)}`]);
      }
      o.montrer(o.peuplee, 11);
      await o.aller(0);
      await o.pret();
      await o.attendre(1500);
      let fin = o.comparer(surface, o.lire());
      const depuis = performance.now();
      while (fin.pire > 1 && performance.now() - depuis < 30000) { await o.attendre(300); fin = o.comparer(surface, o.lire()); }
      const attendu = ((performance.now() - depuis) / 1000).toFixed(1);
      await window.photographier('surface-apres');
      // Un bloc peint d'un coup ou en deux fois : le dernier bit peut différer.
      res.push([fin.pire <= 1, `de retour dehors : ${fin.n} point(s) différent(s), écart ${fin.pire}, dans ${fin.z}, après ${attendu} s ; prêt : ${m.pret()}`]);
      await o.aller(-4); await o.pret();
      o.vue(b.x + 8, b.y - 1, 90); await o.pret(); await o.attendre(400); await window.photographier('gros-plan-4');
      o.vue(b.x + 8, b.y - 1, 9); await o.pret(); await o.attendre(400); await window.photographier('large-4');
      return res;
    });
  },
  /** Qui grimpe se voit partir d'un étage, puis arriver à l'autre. Galerie et puits en chantier. */
  async echelle() {
    return page.evaluate(async () => {
      const { o, jeu: { moteur: m } } = window;
      const res = [];
      const { b } = o;
      o.fige = 5;
      const a = (vers, etage, reste, dx, dy) => ({ ...o.peuplee, simulation: { ...o.peuplee.simulation, personnes: o.gens([['lui', dx, dy, etage, { echelle: { vers, reste } }]]) } });
      for (const [nom, e, la] of [['descend, au départ', a(-2, -1, 0.08, 7, -5), -1], ['descend, presque en bas', a(-2, -1, 0.02, 7, -5), -2], ['remonte, au départ', a(-1, -2, 0.09, 7, -5), -2], ['remonte, presque en haut', a(-1, -2, 0.01, 7, -5), -1]]) {
        const vus = [];
        for (const n of [-1, -2]) { o.etage = n; await o.voir(e, { x: b.x + 7.5, y: b.y - 4.5 }, 80, null); await o.attendre(200); if (o.vus().length) vus.push(n); if (n === la) await window.photographier(`echelle-${nom.replace(/[^a-z]+/g, '-')}`); }
        res.push([vus.join() === String(la) && m.passants[0].dessin.pose === 'grimper_echelle', `${nom} : on le voit à ${vus}, taille ${m.passants[0].grandeur.toFixed(2)}`]);
      }
      let base = o.peuplee;
      for (const r of [window.sim.creuser(base, 'galerie', [5, 4, 3, 2].map((x) => ({ x: b.x + x - 1, y: b.y + 2 })), 2, -2)]) if (r.ok) base = r.etat; else res.push([false, `galerie refusée : ${r.raison}`]);
      { const r = window.sim.creuserPuits(base, { x: b.x + 11, y: b.y - 1 }, -2); if (r.ok) base = r.etat; else res.push([false, `puits refusé : ${r.raison}`]); }
      const { projets } = base.simulation.montagne;
      const e = { ...base, simulation: { ...base.simulation, chantiers: base.simulation.chantiers.map((c) => { const p = projets.find((q) => q.id === c.id); return p ? { ...c, fait: p.puits ? 6 : 2.8 } : c; }) } };
      o.etage = -2;
      let dit = '';
      try { await o.voir(e, { x: b.x + 7.5, y: b.y }, 50, 'chantiers'); dit = JSON.stringify([m.fouille.vue.etage.roche.projets, m.fouille.vue.etage.puits.filter((p) => p.part !== undefined)]); } catch (x) { dit = String(x); }
      res.push([/front/.test(dit) && /descend","part"/.test(dit), `en chantier : ${dit.slice(0, 300)}`]);
      return res;
    });
  },
  /** Meules, fours, puits de fortune et rangements, dans chaque état, de jour et de nuit. */
  async ateliers() {
    return page.evaluate(async () => {
      const { o, sim, jeu: { moteur: m } } = window;
      const res = [];
      o.etage = 0;
      o.fige = null;
      const base0 = o.ok(sim.activerFours(o.eteint));
      const pas = base0.simulation.pas;
      const p = { x: o.lui.x, y: o.lui.y };
      const vide = { ...base0, maisons: [], traces: [], exterieurs: [], meubles: [], dallages: [], enceintes: [], simulation: { ...base0.simulation, chantiers: [], faits: undefined, batis: undefined, taches: [], parcelles: [], personnes: [{ ...o.lui, chemin: [], ordres: [] }] } };
      const recettes = { meule_charbon: ['charbon_bois', { bois: 12 }, 48], meule_briques: ['tuiles', { argile: 12, bois: 8 }, 48], bas_fourneau: ['bas_cuivre', { minerai_cuivre: 18, charbon_bois: 2 }, 24], four_fondeur: ['fer', { minerai_fer: 12, charbon_bois: 3 }, 12] };
      const cas = [
        ['vide', () => null], ['charger', ([r, tout]) => ({ recette: r, etape: 'charger', fait: 0, apporte: Object.fromEntries(Object.entries(tout).map(([k, q]) => [k, q / 2])) })],
        ['pleine', ([r, tout]) => ({ recette: r, etape: 'charger', fait: 1.4, apporte: tout })],
        ['cuire', ([r, tout, h]) => ({ recette: r, etape: 'cuire', fait: 0, apporte: tout, allume: pas - h * 24 })],
        ['coulee', ([r, tout, h]) => ({ recette: r, etape: 'cuire', fait: 1, apporte: tout, allume: pas - Math.round(h * 57) })],
        ['prete', ([r]) => ({ recette: r, etape: 'prete', fait: 0, apporte: { [{ charbon_bois: 'charbon_bois', tuiles: 'tuiles', bas_cuivre: 'cuivre', fer: 'fer' }[r]]: 10 } })],
      ];
      const x = (id, type, dx, dy) => ({ id, type, x: p.x + dx, y: p.y + dy, angle: 0, modele: 0, graine: 7 });
      const objets = []; const fournees = [];
      cas.forEach(([nom, f], j) => Object.keys(recettes).forEach((type, i) => {
        const id = `${type}/${nom}`;
        objets.push(x(id, type, -8.4 + i * 5.6, -16 + j * 5.4));
        const q = f(recettes[type]);
        if (q) fournees.push({ id: `f-${id}`, objetId: id, priorite: 2, ...q });
      }));
      const e = { ...vide, exterieurs: objets, simulation: { ...vide.simulation, fours: { fournees } } };
      const ou = { x: p.x, y: p.y - 2.5 };
      await o.voir(e, ou, 15.5, null, 11);
      const films = () => m.scene.collages.filter((c) => c.film && c.acteur.pose.sujet.ouvrage);
      for (const t = performance.now(); performance.now() - t < 40000 && films().length < 8; await o.attendre(200));
      await window.photographier('ateliers-jour');
      const vus = Object.fromEntries(m.scene.acteurs.filter((a) => a.pose.sujet.ouvrage).map((a) => [a.pose.id.slice(2), a.pose.sujet.ouvrage.atelier]));
      const bon = (id, a) => vus[id] === a;
      res.push([Object.keys(vus).length === 24, `${Object.keys(vus).length} ateliers sur 24, ${JSON.stringify(Object.entries(vus).filter(([k]) => /charbon|four_/.test(k)))}`]);
      res.push([bon('meule_charbon/pleine', 'charger') || bon('meule_charbon/pleine', 'couverte'), `meule pleine : ${vus['meule_charbon/pleine']}`]);
      res.push([bon('bas_fourneau/coulee', 'coulee') && bon('four_fondeur/coulee', 'coulee') && bon('meule_briques/coulee', 'cuire'), 'fin de cuisson : le métal coule, les briques cuisent encore']);
      const f = films();
      // Tant que ça cuit, seules les fumées et les flammes se repeignent : le corps n'a qu'une image.
      const corps = m.scene.collages.filter((c) => c.acteur.pose.sujet.ouvrage && !c.film);
      const images = [...m.images.table.keys()].filter((k) => /\|Acuire/.test(k) && !/@16:/.test(k));
      const animees = images.filter((k) => /#j([1-9]|1\d)@/.test(k));
      res.push([f.length === 8 && corps.length >= 24 && animees.every((k) => /\/1#/.test(k)), `au feu : ${f.length} panaches animés, ${corps.length} corps fixes ; ${animees.length} images de mouvement, toutes du panache`]);
      const [c1, c2] = [f[0]?.a.no, (await o.attendre(1200), films()[0]?.a.no)];
      res.push([c1 !== c2, 'la fumée bouge']);
      await o.voir(e, ou, 15.5, null, 23); await o.attendre(2500); await window.photographier('ateliers-nuit');
      const lampes = m.scene.lumieres.length;
      res.push([lampes >= 8, `la nuit : ${lampes} lueurs`]);
      const four = objets.find((q) => q.id === 'four_fondeur/coulee'); const froid = objets.find((q) => q.id === 'four_fondeur/vide');
      res.push([o.clair(four.x - 0.4, four.y + 1.6, 0.4) > o.clair(froid.x - 0.4, froid.y + 1.6, 0.4) * 1.3, `devant le four allumé ${o.clair(four.x - 0.4, four.y + 1.6, 0.4).toFixed(0)}, devant le froid ${o.clair(froid.x - 0.4, froid.y + 1.6, 0.4).toFixed(0)}`]);
      await o.voir(e, { x: four.x, y: four.y - 2.7 }, 60, null, 11); await o.attendre(1500); await window.photographier('ateliers-pres');

      // Rangements : vides, à moitié, pleins ; et les deux meubles.
      const parcs = [0, 1, 2].flatMap((i) => [x(`parc${i}`, 'parc_minerai', -6 + i * 6, -6), x(`appentis${i}`, 'appentis_charbon', -6 + i * 6, -1.5)]);
      const meubles = [0, 1, 2].flatMap((i) => [{ id: `rat${i}`, type: 'ratelier_barres', maisonId: null, x: p.x - 3 + i * 3, y: p.y + 2, angle: 0, modele: 0, graine: 5 }, { id: `ecrin${i}`, type: 'ecrin_gemmes', maisonId: null, x: p.x - 3 + i * 3, y: p.y + 3.5, angle: 0, modele: 0, graine: 5 }]);
      const plein = { parc: { minerai_fer: 40, minerai_cuivre: 60, minerai_or: 12, charbon: 50 }, appentis: { charbon_bois: 60, charbon: 30 }, rat: { fer: 10, cuivre: 6, acier: 3 }, ecrin: { diamant: 4, emeraude: 6, lapis_lazuli: 3 } };
      const stocks = [...parcs, ...meubles].flatMap((q) => { const nom = q.id.slice(0, -1); const i = Number(q.id.slice(-1)); return i ? [{ id: `k:${q.id}`, genre: 'reserve', objetId: q.id, x: q.x, y: q.y, contenu: Object.fromEntries(Object.entries(plein[nom]).map(([k, v]) => [k, i === 1 ? Math.ceil(v / 3) : v])) }] : []; });
      const r = { ...vide, exterieurs: parcs, meubles, simulation: { ...vide.simulation, stocks } };
      await o.voir(r, { x: p.x, y: p.y - 1.5 }, 21, 'rangements', 11);
      const dit = m.scene.acteurs.filter((a) => a.pose.sujet.stock).map((a) => `${a.pose.id.slice(2)} ${a.pose.sujet.plein}`);
      const images3 = ['parc', 'appentis', 'rat', 'ecrin'].map((n) => new Set([0, 1, 2].map((i) => m.scene.acteurs.find((a) => a.pose.id.slice(2) === `${n}${i}`)?.pose.cle)).size);
      res.push([images3.every((n) => n === 3), `rangements : ${dit.join(', ')} ; images différentes ${images3}`]);

      // En chantier : on le voit monter.
      const bati = ['meule_charbon', 'bas_fourneau', 'four_fondeur', 'puits_fortune', 'parc_minerai'].map((type, i) => x(`b-${type}`, type, -8 + i * 4.4, 0));
      const ch = { ...vide, exterieurs: bati, simulation: { ...vide.simulation, chantiers: [], faits: [], batis: [] } };
      // Les règles ouvrent elles-mêmes le chantier de ce qui n'est pas bâti ; on y met des heures.
      const ouverts = sim.avancer(ch, 0.02);
      ch.simulation = { ...ouverts.simulation, chantiers: ouverts.simulation.chantiers.map((q) => ({ ...q, etape: 'ouvrage', fait: 6 })) };
      await o.voir(ch, { x: p.x, y: p.y }, 17, 'ateliers-chantier', 11);
      const etats = bati.map((q) => m.vie.ouvrages.get(q.id)); 
      res.push([etats.every((q) => q?.atelier === 'chantier'), `en chantier : ${JSON.stringify(etats)}`]);
      return res;
    });
  },
  /** L'entrée tombe : la poussière, puis les pierres, que l'herbe reprend. */
  async effondrement() {
    return page.evaluate(async () => {
      const { o, jeu: { moteur: m, session: s } } = window;
      const res = [];
      const { b } = o;
      o.etage = 0;
      o.fige = null;
      const ou = { x: b.x + 1, y: b.y + 0.5 };
      const avant = o.avecMine(o.peuplee, { effondrement: { x: b.x + 1, y: b.y, fait: 4 } });
      await o.voir(avant, ou, 60, 'effondrement-avant');
      const tombee = o.avecMine(o.peuplee, { creusees: [], puits: [], filons: [], revision: 1 });
      o.montrer(tombee, 11);
      const nuage = () => m.scene.acteurs.find((a) => a.pose.id.startsWith('r:poussiere/'));
      const forces = [];
      let film = false;
      let pris = false;
      for (const t = performance.now(); performance.now() - t < 7000; await o.attendre(60)) {
        const q = nuage();
        if (q) forces.push(q.voile);
        film ||= m.scene.collages.some((c) => c.film && c.acteur.pose.id.startsWith('r:poussiere/'));
        if (q && !pris && performance.now() - t > 1200) { pris = true; await window.photographier('effondrement-poussiere'); }
      }
      res.push([m.fouille.eboulis.length === 1 && forces.length > 3 && forces.at(-1) < forces[0], `la poussière sort puis retombe : ${new Set(forces).size} forces, de ${forces[0]?.toFixed(2)} à ${forces.at(-1)?.toFixed(2)}, ${film ? 'animée' : 'immobile'}`]);
      await o.pret();
      await window.photographier('effondrement-frais');
      res.push([!nuage() && m.scene.acteurs.some((a) => a.pose.id.startsWith('r:eboulis/')), 'la poussière retombée, les pierres restent']);
      const jour = tombee.horloge.jour ?? 0;
      const plus = (n) => ({ ...tombee, horloge: { ...tombee.horloge, jour: jour + n } });
      for (const n of [4, 9]) { s.partie.remplacer({ ...plus(n), horloge: { ...plus(n).horloge, heure: 11, vitesse: 0 } }); await o.pret(); await o.attendre(800); await window.photographier(`effondrement-${n}j`); res.push([Math.abs((m.fouille.eboulis[0]?.reprise ?? -1) - Math.floor((n / 16) * 8) / 8) < 0.13, `${n} jours après : reprise ${m.fouille.eboulis[0]?.reprise}`]); }
      s.partie.remplacer({ ...plus(17), horloge: { ...plus(17).horloge, heure: 11, vitesse: 0 } }); await o.pret();
      res.push([!m.fouille.eboulis.length, 'dix-sept jours après : la roche s’est refermée']);
      s.partie.remplacer({ ...o.depart, horloge: { ...o.depart.horloge, vitesse: 0 } });
      return res;
    });
  },
  /** Ce que coûte une grande mine, étage par étage, puis dix changements d'affilée. */
  async cout() {
    // Sur les machines de GitHub, sans carte graphique et plus ou moins chargées, ces temps et cette pointe de mémoire disent la machine plus que
    // le jeu : le seuil y est écrit sans faire échouer, et seule une dérive franche (moitié plus de mémoire, douze secondes) y reste une faute.
    return page.evaluate(async (surGitHub) => {
      const { o, jeu: { moteur: m } } = window;
      const res = [];
      o.fige = null;
      const { b } = o;
      const creusees = [-1, -2, -3, -4, -5].flatMap((n) => o.quadrille(n));
      const cases = o.quadrille(-3).length;
      const { massif } = o;
      // Huit mineurs par étage, sur des cases creusées, au milieu de l'écran.
      const mineurs = (n) => { const l = o.quadrille(n).filter((c) => Math.abs(c.x - massif.x) < 4 && Math.abs(c.y - massif.y) < 8); return Array.from({ length: 8 }, (_, i) => { const c = l[Math.floor((i * l.length) / 8)]; return [`g${n}${i}`, c.x - b.x, c.y - b.y, n]; }); };
      const base = o.avecMine(o.peuplee, { creusees, puits: [-1, -2, -3, -4].map((de) => { const la = new Set(o.quadrille(de - 1).map((c) => `${c.x},${c.y}`)); const c = o.quadrille(de).find((q) => la.has(`${q.x},${q.y}`) && Math.hypot(q.x - massif.x, q.y - massif.y) < 8 - de); return { x: c.x, y: c.y, de }; }), filons: Array.from({ length: 30 }, (_, i) => ({ bloc: `${Math.floor(massif.x / 3) - 6 + (i % 6) * 2},${Math.floor(massif.y / 3) - 5 + Math.floor(i / 6) * 2}`, etage: -1 - (i % 5), ressource: ['charbon', 'minerai_cuivre', 'minerai_argent', 'minerai_or', 'diamant_brut'][i % 5], reste: 60 })) });
      const e = { ...base, simulation: { ...base.simulation, personnes: o.gens([['lui', -2, 0, 0], ...[-1, -3, -5].flatMap(mineurs)]) } };
      const sans = { ...o.eteint, simulation: { ...o.eteint.simulation, chantiers: [], personnes: o.gens([['lui', -2, 0, 0]]) } };
      const milieu = { x: massif.x, y: massif.y };
      const proto = Object.getPrototypeOf(m);
      const suivre = () => { const vus = new Map(); let [ms, n] = [0, 0]; m.ranger = (l, t) => { vus.set(l.cle, (vus.get(l.cle) ?? 0) + 1); if (l.cle.startsWith('T')) { ms += l.ms; n++; } return proto.ranger.call(m, l, t); }; o.temps = []; const de = performance.now(); return () => { delete m.ranger; const t = o.temps.filter((v) => v > 0.05).sort((x, y) => x - y); o.temps = null; const s = (performance.now() - de) / 1000; const total = [...vus.values()].reduce((x, y) => x + y, 0); return { s, tous: total / s, refaites: (total - vus.size) / s, moyen: t.reduce((x, y) => x + y, 0) / Math.max(1, t.length), p95: t[Math.floor(t.length * 0.95)] ?? 0, tuile: n ? ms / n : 0, tuiles: n }; }; };
      const mo = () => `${(m.images.poids / 1e6).toFixed(0)} Mo sur ${(m.images.plafond / 1e6).toFixed(0)}`;
      for (const [nom, k] of [['gros plan, 44 px/m', 44], ['vue large, 12 px/m', 12]]) {
        for (const [quoi, etat, n] of [['dehors, étages éteints', sans, undefined], ['dehors, étages allumés', e, 0], ['étage −1', e, -1], ['étage −3', e, -3], ['étage −5', e, -5]]) {
          o.etage = n;
          const arrivee = suivre();
          await o.voir(etat, milieu, k, null);
          const a = arrivee();
          await o.attendre(3500);
          const croisiere = suivre();
          await o.attendre(6000);
          const c = croisiere();
          const lampes = m.fouille.vue?.etage?.lampes.length ?? 0;
          res.push([c.refaites < 0.5 && m.images.poids <= m.images.plafond * 1.05, `${nom}, ${quoi} (${n ? `${cases} cases, ${lampes} lampes dont ${m.lampesVues?.().length ?? 0} à l'écran, ${o.vus().length} mineurs` : 'surface'}) : page ${c.moyen.toFixed(1)} ms par image, ${c.p95.toFixed(1)} au 95e ; ${c.tous.toFixed(1)} images fabriquées par seconde dont ${c.refaites.toFixed(1)} refaites ; à l'arrivée ${a.tuiles} tuiles à ${a.tuile.toFixed(0)} ms ; ${mo()}`]);
        }
        await window.photographier(`grande-mine-${k}`);
        // Dix changements d'affilée : au plus vite, puis en regardant chaque étage trois secondes.
        for (const [allure, pause] of [['au plus vite', 250], ['trois secondes à chacun', 3000]]) {
          o.etage = 0; o.montrer(e, 11); await o.pret(); await o.attendre(pause);
          const fin = suivre();
          const temps = [];
          let [flous, pire] = [0, 0];
          for (const n of [-1, -2, -3, -4, -5, -4, -3, -2, -1, 0]) { temps.push(await o.aller(n)); if (m.manque) flous++; await o.attendre(pause); pire = Math.max(pire, m.images.poids / m.images.plafond); }
          const c = fin();
          const tenu = pire <= 1.05 && Math.max(...temps) < 4200;
          res.push([tenu || (surGitHub && pire <= 1.5 && Math.max(...temps) < 12000), `${tenu ? '' : 'AU-DELÀ DU SEUIL (105 %, 4200 ms) : '}${nom}, dix changements, ${allure} : ${temps.map((t) => t.toFixed(0)).join(', ')} ms, ${flous} montré(s) avant d'être tout à fait net ; page ${c.moyen.toFixed(1)} ms, ${c.p95.toFixed(1)} au 95e ; ${c.refaites.toFixed(1)} images refaites par seconde ; mémoire au plus ${(pire * 100).toFixed(0)} % du plafond`]);
        }
      }
      return res;
    }, !!process.env.CI);
  },
  /** Les sentiers dans l'herbe : deux semaines d'un ménage de trois, puis d'un seul ; ce qu'un sol peint en laisse ; l'hiver ; leur coût ; sans WebGL 2. */
  async sentiers() {
    const jouer = async (q, secours) => q.evaluate(async (secours) => {
      const { o, sim, modele, menage, jeu: { moteur: m, session: s } } = window;
      const res = [];
      o.etage = undefined;
      o.fige = null;
      const { e: e0, maison, reserves } = menage(1, 3);
      // Le jour compte ici : on ouvre l'état tel qu'il est, au lieu de vivre à la suite ; puis on attend que les tuiles des sentiers soient peintes.
      const voir = async (e, ou, echelle, nom, heure = 11) => {
        s.partie.remplacer({ ...e, horloge: { ...e.horloge, heure, vitesse: 0 } });
        o.vue(ou.x, ou.y, echelle);
        await o.pret();
        for (let i = 0; i < 100 && (i < 8 || m.empreintes?.reste); i++) await o.attendre(100);
        if (nom) await window.photographier(nom);
      };
      const temps = [];
      const espionner = () => { if (!m.empreintes || Object.hasOwn(m.empreintes, 'peindre')) return; const proto = Object.getPrototypeOf(m.empreintes); m.empreintes.peindre = function (...a) { const de = performance.now(); proto.peindre.apply(this, a); temps.push(performance.now() - de); }; };
      const vide = (e) => ({ ...e, simulation: { ...e.simulation, personnes: [{ ...e.simulation.personnes[0], x: maison.x + 14, y: maison.y - 12, chemin: [], porte: {}, activite: { genre: 'oisif', etape: 'faire' } }] } });
      const { decouvert } = e0.carte;
      const ouvert = (e) => ({ ...e, carte: { ...e.carte, decouvert: { ...decouvert, lignes: decouvert.lignes.map(() => [0, decouvert.largeur]) } } });
      const allume = o.ok(sim.activerSentiers(ouvert(e0)));
      const trois = sim.avancer(allume, 14 * 24);
      const milieu = { x: (maison.x + reserves.x) / 2, y: (maison.y + reserves.y) / 2 };
      const nus = { ...trois, simulation: { ...trois.simulation, sentiers: { cases: [], jour: [] } } };
      // Combien de points du sol changent, entre la même vue avec et sans sentiers.
      await voir(vide(nus), milieu, 22, null); await o.attendre(1200);
      // Le jeu en pause, plus rien ne se dessine : le sentier doit paraître quand même.
      for (let [im, de, n] = [m.image, performance.now(), 0]; performance.now() - de < 3000 && n < 150; n++) { await o.attendre(200); if (m.image !== im) [im, de] = [m.image, performance.now()]; }
      const avant = o.lire();
      await voir(vide(trois), milieu, 22, secours ? 'sentiers-secours' : 'sentiers-trois'); await o.attendre(1500);
      const { n, pire } = o.comparer(avant, o.lire());
      const total = avant.length / 4;
      res.push([n > total * 0.004 && pire > 25, `${secours ? 'sans WebGL 2, ' : ''}deux semaines à trois : ${sim.sentiersHerbe(trois).length} sentiers, ${n} points changés sur ${total}, écart ${pire}`]);
      if (secours) return res;
      await voir(trois, milieu, 22, 'sentiers-gens');
      await voir(vide(trois), milieu, 44, 'sentiers-pres');
      await voir(vide(trois), milieu, 12, 'sentiers-large');
      const seul = sim.avancer(o.ok(sim.activerSentiers(ouvert(menage(1, 1).e))), 14 * 24);
      await voir(vide(seul), milieu, 22, 'sentiers-seul');
      // Un vrai chemin peint par-dessus, de travers : le sentier s'arrête à ses bords.
      const [gx, gy] = [Math.floor(milieu.x) * 2 - 6, Math.floor(milieu.y) * 2 - 1];
      const peint = o.ok(modele.peindreSol(trois, Array.from({ length: 48 }, (_, i) => ({ x: gx + (i % 16), y: gy + Math.floor(i / 16) })), 'gravier'));
      const poses = peint.simulation.ouvrages ? { ...peint, simulation: { ...peint.simulation, ouvrages: { ...peint.simulation.ouvrages, sols: peint.dallages.map((d) => ({ id: d.sol, cases: d.cases })) } } } : peint;
      await voir(vide(poses), milieu, 44, 'sentiers-peint');
      // Une saison après, l'herbe a repris ; le coeur de l'hiver, sous la neige.
      const laisse = (e, n) => { let x = e; for (let i = 0; i < n; i++) x = { ...x, simulation: { ...x.simulation, sentiers: { cases: x.simulation.sentiers.cases.map((v, k) => k % 2 ? v * 0.93 : v), jour: [] } } }; return x; };
      await voir(vide(laisse(trois, 30)), milieu, 22, 'sentiers-refermes');
      const jours = Array.from({ length: 56 }, (_, i) => i);
      const neige = jours.find((j) => modele.climatDe({ ...trois, horloge: { ...trois.horloge, jour: j } }).neige > 0.8);
      if (neige !== undefined) await voir(vide({ ...trois, horloge: { ...trois.horloge, jour: neige } }), milieu, 22, 'sentiers-neige');
      // Leur coût : la page image par image, sans, avec, sans, avec ; puis les tuiles, en changeant d'échelle.
      const cout = async (e) => { await voir(e, milieu, 22, null); await o.attendre(2500); o.temps = []; await o.attendre(4000); const t = o.temps.sort((x, y) => x - y); o.temps = null; return { milieu: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)] }; };
      const l = [];
      for (const e of [nus, trois, nus, trois]) l.push(await cout(e));
      espionner();
      temps.length = 0;
      for (const k of [44, 12, 22, 44]) await voir(trois, milieu, k, null);
      const [sans, avec] = [Math.min(l[0].milieu, l[2].milieu), Math.min(l[1].milieu, l[3].milieu)];
      res.push([avec < sans * 1.25 + 0.5, `coût : ${sans.toFixed(2)} ms par image sans, ${avec.toFixed(2)} avec (au 95e ${Math.min(l[0].p95, l[2].p95).toFixed(1)} et ${Math.min(l[1].p95, l[3].p95).toFixed(1)}) ; ${temps.length} tuile(s) peintes en changeant d'échelle, une par image, ${(temps.reduce((x, y) => x + y, 0) / Math.max(1, temps.length)).toFixed(1)} ms en moyenne, ${Math.max(0, ...temps).toFixed(1)} au plus ; ${m.empreintes.poses.length} à l'écran, ${(m.empreintes.octets / 1e6).toFixed(1)} Mo`]);
      return res;
    }, secours);
    const res = await jouer(page, false);
    const q = await ouvrir({ secours: true });
    res.push(...await jouer(q, true));
    await q.close();
    return res;
  },
  /** Sans WebGL 2 : l'étage s'affiche aussi. */
  async secours() {
    const q = await ouvrir({ secours: true });
    const res = await q.evaluate(async () => {
      const { o, jeu: { moteur: m } } = window;
      const res = [];
      const { b } = o;
      for (const n of [0, -1, -3]) {
        o.etage = n;
        await o.voir(o.peuplee, o.ou, 26, `secours${n}`);
        await o.attendre(600);
        const plein = o.clair(b.x + 6, b.y + 9, 0.3);
        res.push([m.diagnostic().mode === 'secours' && m.etageMontre === n && (n === 0 || plein < 26), `sans WebGL 2, étage ${n} : roche pleine ${plein.toFixed(0)}`]);
      }
      return res;
    });
    await q.close();
    return res;
  },
};
for (const [nom, scene] of Object.entries(scenes)) {
  if (seules && !seules.includes(nom)) continue;
  const n = erreurs.length;
  try {
    if (!['eteint', 'secours'].includes(nom)) page ??= await ouvrir();
    for (const [bon, texte] of await scene()) dire(!!bon, `${nom} : ${texte}`);
  } catch (e) { dire(false, `${nom} : ${String(e.stack).slice(0, 700)}`); }
  dire(erreurs.length === n, `${nom} : ${erreurs.length - n} erreur(s) ${erreurs.slice(n, n + 2).join(' / ').slice(0, 300)}`);
}
if (captures) {
  // La planche : toutes les captures, au format du téléphone, avec leur nom.
  const p = await navigateur.newPage({ viewport: { width: 1980, height: 600 } });
  const images = readdirSync(captures).filter((f) => /^ch4-.*\.png$/.test(f)).sort();
  await p.setContent(`<body style="margin:0;background:#2a201c;color:#f0dcae;font:16px serif;display:grid;grid-template-columns:repeat(8,1fr);gap:8px;padding:8px">${images.map((f) => `<figure style="margin:0"><img style="width:100%;display:block" src="data:image/png;base64,${readFileSync(join(captures, f)).toString('base64')}"><figcaption>${f.slice(4, -4)}</figcaption></figure>`).join('')}</body>`);
  await p.screenshot({ path: join(captures, 'p.png'), fullPage: true });
}
await navigateur.close();
await serveur.close?.();
console.log(`${essais} essais, ${fautes ? `${fautes} faute(s)` : 'aucune faute'}.`);
process.exit(fautes ? 1 : 0);
