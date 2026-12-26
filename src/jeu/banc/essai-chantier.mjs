/**
 * Bâtir et vivre, dans le vrai jeu (pays d'essai) : les dix étapes d'une maison de bois et d'une de pierre, la hutte, un meuble
 * fabriqué puis posé, un feu dans ses trois états, les signes de besoin, trente personnes à l'écran, la nuit et l'hiver.
 *   node src/jeu/banc/essai-chantier.mjs [dossier d'une page déjà construite] [captures] [ralentissement, 1 par défaut]
 * Vérifie qu'une étape remplace l'autre sans trou et mesure la fluidité.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3] || null;
if (captures) mkdirSync(captures, { recursive: true });
const frein = Number(process.argv[4] ?? 1);
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-chantier-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const contexte = await navigateur.newContext({ viewport: { width: 390, height: 836 }, deviceScaleFactor: 2.4, isMobile: true, hasTouch: true, locale: 'fr-FR' });
const page = await contexte.newPage();
page.setDefaultTimeout(90000);
const erreurs = [];
page.on('pageerror', (e) => { erreurs.push(String(e.stack)); console.error(String(e.stack).slice(0, 600)); });
page.on('console', (m) => (m.type() === 'error' || /GL_INVALID|Feedback/.test(m.text())) && erreurs.push(m.text()));
let fautes = 0;
const dire = (bon, texte) => {
  if (!bon) fautes++;
  console.log(`${texte}${bon ? '' : '  ← FAUTE'}`);
};
await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html#essai`);
await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
await page.locator('.entree').filter({ hasText: 'Nouveau pays' }).first().click();
await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 120000 });
await page.waitForTimeout(1500);

await page.evaluate(() => {
  const { session: s, moteur: m } = window.jeu;
  const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
  const image = () => new Promise(requestAnimationFrame);
  const lire = () => {
    const c = Object.assign(document.createElement('canvas'), { width: m.canvas.width, height: m.canvas.height });
    const k = c.getContext('2d', { willReadFrequently: true });
    k.drawImage(m.canvas, 0, 0);
    return k.getImageData(0, 0, c.width, c.height).data;
  };
  window.o = {
    attendre,
    image,
    ici: () => s.promeneur.ou(),
    vue: (x, y, echelle) => { s.camera.arreter?.(); Object.assign(s.camera.vue, { cx: x, cy: y, echelle }); },
    pret: async (max = 15000) => {
      await attendre(250);
      for (const t = performance.now(); performance.now() - t < max && !m.pret(); await attendre(40));
      await attendre(700);
    },
    /** Le pose à un endroit, à l'arrêt. */
    poser: (x, y) => {
      const e = s.partie.etat;
      const [p, ...reste] = e.simulation.personnes;
      s.partie.vivre({ ...e, simulation: { ...e.simulation, personnes: [{ ...p, x, y, activite: { genre: 'oisif', etape: 'faire', fin: 0 }, chemin: [], passage: undefined, entame: undefined }, ...reste] } });
    },
    /** Deux photos de la même image : une avec sa place repeinte mais lui retiré, une sans rien repeindre. Elles doivent être égales. */
    couture: async () => {
      const f = m.foule;
      // Même instant pour les trois : flammes, bêtes et respiration ne bougent plus.
      const { rendre } = m;
      m.rendre = (e, c, a) => rendre.call(m, e, c, a, 1.3);
      // Ni finesse qui baisse entre deux photos.
      m.options.finesseAuto = false;
      m.net = true;
      m.ajusterCanevas();
      await attendre(300);
      const prendre = (sansLui, sansPlace) => new Promise((fin) => {
        const { peindreGens, peindreGuides } = m;
        m.peindreGens = () => {
          const parts = { ...f.parts };
          if (sansLui) for (const k of Object.keys(f.parts)) f.parts[k] = [0, 0];
          if (!sansPlace) peindreGens.call(m);
          Object.assign(f.parts, parts);
        };
        m.peindreGuides = (...a) => { peindreGuides.apply(m, a); delete m.peindreGuides; delete m.peindreGens; clearInterval(relance); fin(lire()); };
        // Une image qui se prépare en coulisse ne montre rien : on redemande.
        const relance = setInterval(() => { m.retaille = true; }, 60);
      });
      const [b, a, c, b2] = [await prendre(true, true), await prendre(true, false), await prendre(false, false), await prendre(true, true)];
      m.rendre = rendre;
      m.options.finesseAuto = true;
      let [faux, visible] = [0, 0];
      for (let i = 0; i < a.length; i += 4) {
        const d = (x, y) => Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]);
        // Ce qui se précise encore tout seul entre la première et la dernière photo ne prouve rien.
        if (d(b, b2) > 6) continue;
        if (d(a, b) > 24) faux++;
        if (d(c, b) > 40) visible++;
      }
      return { faux, visible, places: f.vus.length };
    },
    /** Pendant qu'il marche : ce qu'on recompose autour de lui est-il le même, au pixel près, que l'écran recomposé en entier ? */
    partiel: async (ms) => {
      const { composerAutour } = m;
      let [n, faux, faibles] = [0, 0, 0];
      m.composerAutour = function (coin, etat, affichage, t) {
        composerAutour.call(m, coin, etat, affichage, t);
        if (n++ % 8) return;
        const a = lire();
        const { temps } = m;
        m.temps = m.compose.temps;
        // La carte de lumière affichée est peut-être d'une image ou deux plus vieille, sur un appareil lent : c'est elle qu'on compare.
        if (m.carte) m.carte.image = m.image;
        m.afficherEcran(m.compose.env, etat, t);
        m.peindreGuides(etat, affichage, m.compose.env, 0);
        m.temps = temps;
        const b = lire();
        // Un écart de quelques tons sur 255 ne se voit pas, et l'écran entier est refait trois fois par seconde : on le compte à part.
        let [q, peu] = [0, 0];
        for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); if (d > 24) q++; else if (d > 6) peu++; }
        faux = Math.max(faux, q);
        faibles = Math.max(faibles, peu);
      };
      await attendre(ms);
      delete m.composerAutour;
      return { n, faux, faibles };
    },
    /** Rouge du personnage ou de son point autour d'un endroit : nombre de pixels CSS. */
    rouge: (x, y, rayon = 14) => {
      const { cx, cy, echelle } = s.camera.vue;
      const d = lire();
      const [l, h] = [m.canvas.width, m.canvas.height];
      const k = l / m.largeur;
      const [px, py] = [(x - cx) * echelle * k + l / 2, (y - cy) * echelle * k + h / 2];
      let n = 0;
      for (let j = Math.max(0, Math.floor(py - rayon * k)); j < Math.min(h, py + rayon * k); j++) for (let i = Math.max(0, Math.floor(px - rayon * k)); i < Math.min(l, px + rayon * k); i++) {
        const q = (j * l + i) * 4;
        if (d[q] > 110 && d[q] > 1.7 * d[q + 1] && d[q] > 1.5 * d[q + 2]) n++;
      }
      return n / k / k;
    },
    /** Carrés unis de l'écran (36 px CSS de côté) : un vide, jamais un paysage ni une brume dessinée. */
    unis: () => {
      const d = lire();
      const [l, h] = [m.canvas.width, m.canvas.height];
      const c = Math.round((36 * l) / m.largeur);
      let n = 0;
      for (let y = 0; y + c <= h; y += c) for (let x = 0; x + c <= l; x += c) {
        let uni = true;
        const o = (y * l + x) * 4;
        for (let j = 0; uni && j < c; j += 3) for (let i = 0; uni && i < c; i += 3) { const q = ((y + j) * l + x + i) * 4; uni = d[q] === d[o] && d[q + 1] === d[o + 1] && d[q + 2] === d[o + 2]; }
        if (uni) n++;
      }
      return n;
    },
    /** Fluidité, et blocs repeints (hors de sa place), pendant qu'une vue fixe vit. */
    mesurer: async (ms, bouger = null) => {
      let [blocs, images, dessinees, avant] = [0, 0, 0, 0];
      const ecarts = [];
      const { rendre, peindreBloc } = m;
      m.peindreBloc = function (...a) { const e = peindreBloc.apply(this, a); if (!a[2] && a[0] !== m.passe?.jeu) blocs += e; return e; };
      const js = [];
      m.rendre = (...a) => { const t = performance.now(); const n = m.image; rendre.apply(m, a); js.push(performance.now() - t); if (avant) ecarts.push(t - avant); avant = t; images++; if (m.image !== n) dessinees++; };
      const t0 = performance.now();
      while (performance.now() - t0 < ms) { bouger?.((performance.now() - t0) / 1000); await image(); }
      m.rendre = rendre;
      delete m.peindreBloc;
      ecarts.sort((a, b) => a - b);
      js.sort((a, b) => a - b);
      return { ips: (1000 * ecarts.length) / ecarts.reduce((a, b) => a + b, 0), p95: ecarts[Math.floor(ecarts.length * 0.95)], js: js[Math.floor(js.length * 0.95)], dessinees: (1000 * dessinees) / ms, blocs: (1000 * blocs) / ms };
    },
  };
});
const photo = async (nom) => { if (captures) await page.screenshot({ path: join(captures, `chantier-${nom}.png`) }); };
const heure = (h) => page.evaluate((h) => { window.jeu.session.partie.reglerHeure(h); }, h);


await page.evaluate(() => {
  const { session: s, moteur: m } = window.jeu;
  const o = window.o;
  o.vivre = (f) => s.partie.vivre(f(s.partie.etat));
  o.sim = (f) => o.vivre((e) => ({ ...e, simulation: { ...e.simulation, ...f(e.simulation) } }));
  /** Les arbres de chez soi, du plus proche au plus loin. */
  o.arbres = () => {
    const p = o.ici();
    const { possede } = s.partie.etat.carte;
    const chez = (a) => { const l = possede.lignes[Math.floor(a.y)] ?? []; for (let i = 0; i < l.length; i += 2) if (a.x >= l[i] && a.x < l[i + 1]) return true; return false; };
    return [...m.monde.foret.blocs.values()].flatMap((b) => b.liste).filter((a) => a.sorte === 'arbre' && chez(a)).sort((u, v) => Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(v.x - p.x, v.y - p.y));
  };
  o.tache = (a, fait) => o.sim((q) => ({ taches: [...q.taches.filter((t) => t.id !== 'essai'), { id: 'essai', genre: 'abattre', priorite: 2, sauvageId: a.id, x: a.x, y: a.y, rayon: 0.4, heures: 8, fait: 8 * fait, produit: { bois: 6 } }] }));
  o.finir = (a) => o.vivre((e) => ({ ...e, carte: { ...e.carte, sauvages: [...e.carte.sauvages, { id: a.id, parTravail: true }] }, simulation: { ...e.simulation, taches: e.simulation.taches.filter((t) => t.id !== 'essai'), marques: [...e.simulation.marques, { id: `souche-${a.id}`, genre: 'souche', x: a.x, y: a.y, rayon: 0.4, depuis: e.simulation.pas }], stocks: [...e.simulation.stocks, { id: `tas-${a.id}`, genre: 'sol', x: a.x + 1.7, y: a.y + 0.6, contenu: { bois: 6 } }] } }));
  /** Pendant `ms`, à chaque scène neuve : l'arbre n'est-il montré ni debout, ni au travail, ni en souche ? Et ce qu'on a repeint. */
  o.guetter = async (a, ms, faire) => {
    const { peindreBloc, rendre } = m;
    let [vides, doubles, scenes, blocs, surface] = [0, 0, 0, 0, 0];
    m.peindreBloc = function (j, b, f, c) { const v = peindreBloc.call(m, j, b, f, c); if (!f && j !== m.passe?.jeu) { blocs++; surface += v; } return v; };
    let vue = m.scene;
    const temps = [];
    m.rendre = (...x) => {
      const t = performance.now();
      rendre.apply(m, x);
      temps.push(performance.now() - t);
      if (m.scene === vue || !m.scene) return;
      vue = m.scene;
      scenes++;
      const la = vue.acteurs.some((q) => q.pose.id.startsWith('r:') && Math.hypot(q.pose.x - a.x, q.pose.y - a.y) < 0.1);
      const debout = [...m.monde.foret.blocs.values()].some((b) => b.liste.some((q) => q.id === a.id));
      if (!la && !debout) vides++;
      if (la && debout) doubles++;
    };
    await o.attendre(400);
    [blocs, surface] = [0, 0];
    temps.length = 0;
    faire();
    await o.attendre(ms);
    m.rendre = rendre;
    delete m.peindreBloc;
    temps.sort((p, q) => p - q);
    return { vides, doubles, scenes, blocs, surface: +surface.toFixed(1), pire: +temps[temps.length - 1].toFixed(1), median: +temps[Math.floor(temps.length / 2)].toFixed(1) };
  };
  o.lire = () => { const c = Object.assign(document.createElement('canvas'), { width: m.canvas.width, height: m.canvas.height }); const k = c.getContext('2d'); k.drawImage(m.canvas, 0, 0); return k.getImageData(0, 0, c.width, c.height).data; };
});


await page.exposeFunction('photographier', photo);
// La simulation et le modèle, dans la page : de quoi fabriquer des états sans dépendre de l'interface.
{
  const racine = resolve(import.meta.dirname, '../../..');
  const d = mkdtempSync(join(tmpdir(), 'essai-sim-'));
  writeFileSync(join(d, 'entree.ts'), `import { brancherCarte } from '${racine}/src/modele'; import { climatPour, generateur } from '${racine}/src/carte'; import * as sim from '${racine}/src/simulation'; import * as dessin from '${racine}/src/rendu/chantiers'; import * as modele from '${racine}/src/modele'; import { tracerPiece } from '${racine}/tests/modele/outils'; import { nouvellePersonne } from '${racine}/src/simulation/gens'; brancherCarte(generateur, climatPour); Object.assign(window, { modele, tracerPiece, nouvellePersonne, sim, dessin });`);
  await build({ configFile: false, logLevel: 'error', build: { outDir: join(d, 'sortie'), lib: { entry: join(d, 'entree.ts'), formats: ['iife'], name: 'essai', fileName: () => 'essai.js' } } });
  await page.addScriptTag({ path: join(d, 'sortie', 'essai.js') });
}
await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const o = window.o;
  s.partie.reglerVitesse(0);
  s.partie.reglerHeure(11);
  const r = window.sim.commencer(s.partie.etat);
  if (!r.ok) throw new Error(r.raison);
  s.partie.vivre({ ...r.etat, horloge: { ...r.etat.horloge, vitesse: 0 } });
  /** Remplace ce que la simulation dirait d'un chantier, pour montrer une étape précise. */
  o.vie = (f) => {
    const { vie } = m;
    const zones = [];
    vie.suivre = () => zones.splice(0);
    f(vie);
    zones.push({ x0: m.zone.x0 - 5, y0: m.zone.y0 - 5, x1: m.zone.x1 + 5, y1: m.zone.y1 + 5 });
  };
  /** Un endroit dégagé : ni maison, ni objet, ni clôture, ni arbre à moins de `r` mètres ; le plus près possible du joueur. */
  o.libre = (r, eviter = []) => {
    const e = s.partie.etat;
    const p = o.ici();
    const genes = [...eviter.map((q) => ({ ...q, d: r })), ...e.maisons.flatMap((h) => { const d = Math.max(...h.pieces.flatMap((q) => q.contour.map((c) => Math.hypot(c.x, c.y)))); return { x: h.x, y: h.y, d }; }), ...e.exterieurs.map((q) => ({ x: q.x, y: q.y, d: 1 })), ...e.traces.flatMap((t) => t.trace.flatMap((a, i) => (i ? Array.from({ length: 9 }, (_, k) => ({ x: a.x + ((t.trace[i - 1].x - a.x) * k) / 8, y: a.y + ((t.trace[i - 1].y - a.y) * k) / 8, d: 0.5 })) : []))), ...[...m.monde.foret.blocs.values()].flatMap((b) => b.liste).filter((q) => q.sorte !== 'buisson').map((q) => ({ x: q.x, y: q.y, d: 1.5 }))];
    const eau = (x, y) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dy]) => m.monde.carte.eaux[Math.floor(y + dy) * m.monde.carte.cote + Math.floor(x + dx)] > 0);
    let mieux = null;
    for (let y = p.y - 60; y < p.y + 60; y += 2) for (let x = p.x - 60; x < p.x + 60; x += 2) {
      if (x < 12 || y < 12 || x > m.monde.cote - 12 || y > m.monde.cote - 12 || eau(x, y) || genes.some((g) => Math.hypot(g.x - x, g.y - y) < g.d + r)) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (!mieux || d < mieux.d) mieux = { x, y, d };
    }
    return mieux ?? { x: p.x, y: p.y };
  };
  o.rendreVie = () => { delete m.vie.suivre; m.vie.lu.simulation = null; m.vie.lu.parcelles = null; };
  /** Pendant `ms` après `faire` : images les plus longues, blocs retouchés, et scènes où une chose attendue manquait. */
  o.suivreScenes = async (ms, faire, la) => {
    const { peindreBloc, rendre } = m;
    let [vides, scenes, surface] = [0, 0, 0];
    let vue = m.scene;
    const temps = [];
    m.peindreBloc = function (j, b, f, c) { const v = peindreBloc.call(m, j, b, f, c); if (!f && j !== m.passe?.jeu) surface += v; return v; };
    m.rendre = (...x) => { const t = performance.now(); rendre.apply(m, x); temps.push(performance.now() - t); if (m.scene && m.scene !== vue) { vue = m.scene; scenes++; if (!la(vue)) vides++; } };
    faire();
    await o.attendre(ms);
    m.rendre = rendre;
    delete m.peindreBloc;
    temps.sort((a, b) => a - b);
    return { vides, scenes, surface: +surface.toFixed(1), pire: +temps[temps.length - 1].toFixed(0) };
  };
});

// Deux maisons d'une pièce, l'une de bois et de chaume, l'autre de pierre et de tuiles.
const lieux = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  const e = s.partie.etat;
  const modele = e.maisons.find((q) => q.pieces.length === 1) ?? e.maisons[0];
  const { x, y } = window.o.ici();
  window.o.vue(x, y, 12);
  await window.o.pret();
  const la = window.o.libre(7);
  const lb = window.o.libre(7, [la]);
  const copier = (nom, l, mur, toit) => {
    let texte = JSON.stringify(modele);
    const ids = new Set([...texte.matchAll(/"(?:id|a|b|murId|pieceId|salle|salleId)":"([^"]+)"/g)].map((q) => q[1]));
    for (const id of ids) texte = texte.replaceAll(`"${id}"`, `"${id}-${nom}"`);
    const h = JSON.parse(texte);
    return { ...h, id: `essai-${nom}`, x: l.x, y: l.y, toit, pieces: h.pieces.map((p) => ({ ...p, mur })), ...(h.murs && { murs: h.murs.map((q) => ({ ...q, materiau: mur })) }) };
  };
  const [bois, pierre] = [copier('bois', la, 'bois', 'chaume'), copier('pierre', lb, 'pierre', 'tuiles')];
  s.partie.vivre({ ...e, maisons: [...e.maisons, bois, pierre] });
  const sim = s.partie.etat.simulation;
  window.maisons = { bois, pierre };
  return { x, y, reels: window.sim.chantiers(window.sim.avancer(s.partie.etat, 0.2)).map((c) => c.id), sim: !!sim };
});
dire(lieux.reels.includes('essai-bois') && lieux.reels.includes('essai-pierre'), `la simulation ouvre ses chantiers : ${lieux.reels.join(', ')}`);
for (const nom of ['bois', 'pierre']) {
  let [vides, pire, surface] = [0, 0, 0];
  for (let i = 0; i < 10; i++) {
    const r = await page.evaluate(async ([nom, i]) => {
      const { session: s, moteur: m } = window.jeu;
      const h = window.maisons[nom];
      const { cx, cy } = s.camera.vue;
      if (Math.hypot(cx - h.x, cy - h.y) > 0.5) { window.o.vue(h.x, h.y, 30); await window.o.pret(); }
      const f = (i, u) => { const d = window.dessin.avancementGlobal((i + u) / 10); return { ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Math.round(v * 12) / 12])), ...(d.portes === undefined && { portes: Math.min(1, d.ouvertures * 2), fenetres: Math.max(0, d.ouvertures * 2 - 1) }) }; };
      const dessin = f(i, 0.55);
      const r = await window.o.suivreScenes(2200, () => window.o.vie((v) => { v.maisons = new Map([[h.id, { dessin, couverte: dessin.toit >= 0.9995 }]]); }), (sc) => sc.acteurs.some((a) => a.pose.id === `h:${h.id}`));
      await window.o.pret();
      return r;
    }, [nom, i]);
    vides += i ? r.vides : 0;
    pire = Math.max(pire, r.pire);
    surface = Math.max(surface, r.surface);
    await photo(`${nom}-${String(i + 1).padStart(2, '0')}`);
  }
  dire(!vides, `maison de ${nom}, dix étapes : ${vides} scènes sans elle, ${surface} blocs de surface repeints au plus, image la plus longue ${pire} ms`);
  const fin = await page.evaluate(async (nom) => {
    const h = window.maisons[nom];
    const r = await window.o.suivreScenes(2500, () => window.o.vie((v) => { v.maisons = new Map(); }), (sc) => sc.acteurs.some((a) => a.pose.id === `h:${h.id}`));
    await window.o.pret();
    return r;
  }, nom);
  await photo(`${nom}-finie`);
  dire(!fin.vides, `finie : ${fin.vides} scènes sans elle, image la plus longue ${fin.pire} ms`);
}

// Dedans et dehors : meuble qu'on fabrique, qui attend, puis en place ; hutte ; matériaux.
const objets = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { x, y } = window.o.libre(5);
  const e = s.partie.etat;
  s.partie.vivre({ ...e, exterieurs: [...e.exterieurs, { id: 'essai-hutte', type: 'hutte_branches', modele: 0, graine: 3, x: x - 4, y: y + 1, angle: 0, echelle: 1 }, { id: 'essai-puits', type: 'puits', modele: 0, graine: 3, x: x - 4, y: y - 3, angle: 0, echelle: 1 }], meubles: [...e.meubles, { id: 'essai-table', type: 'table_bois', modele: 0, graine: 2, maisonId: null, x: x - 0.5, y: y + 3, angle: 0 }] });
  window.o.vue(x - 2, y, 44);
  await window.o.pret();
  return { x, y };
}).catch((e) => ({ erreur: String(e) }));
if (objets.erreur) dire(false, objets.erreur);
for (const [nom, part, pret] of [['commence', 0.125, false], ['a-moitie', 0.5, false], ['presque', 0.875, false], ['a-porter', 1, true]]) {
  await page.evaluate(async ([part, pret, p]) => {
    window.o.vie((v) => { v.objets = new Map([['essai-hutte', { part, pret, x: p.x - 4, y: p.y + 1 }], ['essai-puits', { part, pret, x: p.x - 4, y: p.y - 3 }], ['essai-table', { part, pret, x: p.x - 1.5, y: p.y - 2.5 }]]); });
    await window.o.pret();
  }, [part, pret, objets]);
  await photo(`objets-${nom}`);
}
await page.evaluate(async () => { window.o.vie((v) => { v.objets = new Map(); }); await window.o.pret(); });
await photo('objets-finis');

// Le vrai chemin : la simulation avance, le moteur suit.
const vrai = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { sim } = window;
  window.o.rendreVie();
  const avant = s.partie.etat;
  let e = avant;
  const h = window.maisons.bois;
  const p = e.simulation.personnes[0];
  e = { ...e, simulation: { ...e.simulation, stocks: [...e.simulation.stocks, { id: 'sol-mat', genre: 'sol', x: h.x + 5, y: h.y + 4, contenu: { bois: 300, paille: 200, planches: 200, pierre: 120, argile: 120, legumes: 200 } }], importances: { batir: 3, apporter_materiaux: 3 } } };
  const vues = new Set();
  const t0 = performance.now();
  let etapes = '';
  for (let i = 0; i < 400 && performance.now() - t0 < 60000; i++) {
    e = sim.avancer(e, 3);
    const q = sim.etapeMaison(e, h.id);
    if (q && !vues.has(q.numero)) { vues.add(q.numero); etapes += `${q.numero} `; if (q.numero === 4 || q.numero === 6) { s.partie.vivre({ ...e, horloge: { ...e.horloge, vitesse: 0 } }); window.o.vue(h.x + 1, h.y + 1, 30); await window.o.pret(); await window.photographier(`vrai-${q.numero}`); window.enTravaux = m.vie.maisons.has(h.id); } }
    if (q?.finie) break;
  }
  s.partie.vivre({ ...avant, horloge: { ...avant.horloge, vitesse: 0 } });
  return { etapes, suivi: window.enTravaux, heures: e.horloge.jour };
});
dire(vrai.suivi === true, `chantier mené par la simulation : étapes vues ${vrai.etapes}(jusqu'au jour ${vrai.heures})`);

// Un feu dans ses trois états, de jour et de nuit ; et les signes.
const feu = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  const f = e.meubles.find((q) => (q.type === 'atre_pierre' || q.type === 'foyer') && q.maisonId);
  const h = e.maisons.find((q) => q.id === f?.maisonId);
  if (!h) return null;
  window.feu = f.id;
  s.partie.reglerHeure(22);
  if (!s.toits.has(h.id)) s.basculerToitDe(h.id);
  const [c, si] = [Math.cos(h.angle), Math.sin(h.angle)];
  window.o.vue(h.x + f.x * c - f.y * si, h.y + f.x * si + f.y * c, 60);
  await window.o.pret();
  return { type: f.type };
});
dire(!!feu, feu ? `feu : ${feu.type}` : 'aucun feu trouvé');
const clartes = {};
for (const etat of ['allume', 'garni', 'vide']) {
  clartes[etat] = await page.evaluate(async (etat) => {
    window.o.vie((v) => { v.eteints = etat === 'allume' ? new Map() : new Map([[window.feu, etat]]); v.cleEteints = etat; });
    await window.o.pret();
    const d = window.o.lire();
    let n = 0;
    for (let i = 0; i < d.length; i += 4) n += d[i];
    return n / (d.length / 4);
  }, etat);
  await photo(`feu-${etat}`);
}
dire(clartes.allume > clartes.garni + 1 && Math.abs(clartes.garni - clartes.vide) < 3, `clarté de nuit : ${clartes.allume.toFixed(1)} allumé, ${clartes.garni.toFixed(1)} garni, ${clartes.vide.toFixed(1)} vide`);

// Trente personnes : fluidité, et signes au-dessus des têtes.
for (const h of [11, 22]) {
  await heure(h);
  const foule = await page.evaluate(async () => {
    const { session: s, moteur: m } = window.jeu;
    window.o.rendreVie();
    const p = window.o.ici();
    window.centreFoule = p;
    window.o.vue(p.x, p.y, 20);
    await window.o.pret();
    s.partie.reglerVitesse(1);
    await window.o.attendre(5000);
    const vrais = m.suivreGens;
    const res = {};
    const base = window.sim.gens(s.partie.etat)[0];
    const signes = ['faim', 'froid', 'sommeil', 'repos'];
    const noms = Array.from({ length: 30 }, (_, i) => ({ ...base, id: `figurant-${i}`, personne: { graine: 100 + i * 17, role: ['paysan', 'bucheron', 'macon', 'berger', 'tisserande', 'boulanger'][i % 6] }, signe: undefined }));
    for (const n of [1, 10, 30]) {
      const etatGens = (temps) => [base, ...noms.slice(0, n)].map((g, i) => {
        if (!i) return g;
        const a = i * 2.4;
        const u = temps * 0.55 + i * 3.1;
        const [bx, by] = [Math.cos(a) * (2 + (i % 5) * 1.5), Math.sin(a) * (3 + (i % 7) * 1.9)];
        const x = p.x + bx + Math.cos(u * 0.6) * 2.2;
        const y = p.y + by + Math.sin(u * 0.6) * 2.2;
        const angle = Math.atan2(Math.cos(u * 0.6), -Math.sin(u * 0.6));
        return { ...g, x, y, lieu: 'dehors', maisonId: undefined, ...(i % 7 === 0 && { signe: { besoin: signes[(i / 7) % 4], grave: i % 14 === 0 } }), dessin: { x, y, angle, pose: i % 3 ? 'marcher' : 'bucheronner', phase: (i % 3 ? u * 1.3 * 0.9 : temps / 1.7 + i) % 1 } };
      });
      window.figurants = etatGens;
      m.lireGens = (etat, temps) => etatGens(temps);
      await window.o.attendre(1500);
      res[n] = await window.o.mesurer(5000);
    }
    window.oterFoule = () => { delete m.lireGens; };
    m.suivreGens = vrais;
    delete m.suivreGens;
    return res;
  });
  await photo(`foule-${h}h`);
  console.log(`  à ${h} h : ${Object.entries(foule).map(([n, v]) => `${n} personne(s) ${v.ips.toFixed(1)} images/s (moteur ${v.js.toFixed(1)} ms)`).join(' ; ')}`);
  dire(foule[30].ips > 0.5 * foule[1].ips, `trente personnes : ${Math.round((100 * foule[30].ips) / foule[1].ips)} % de la cadence d'une seule`);
  const coin = await page.evaluate(() => window.o.partiel(3000));
  dire(coin.n > 3 && !coin.faux && coin.faibles < 200, `foule recomposée par morceaux : ${coin.n} images, ${coin.faux} pixels différents d'un écran entier, ${coin.faibles} à peine`);
}
const signes = await page.evaluate(async () => { const { session: s } = window.jeu; s.partie.reglerVitesse(0); const p = window.centreFoule; window.o.vue(p.x, p.y, 24); await window.o.attendre(1500); return window.jeu.moteur.signes.length; });
await photo('signes');
dire(signes > 0, `${signes} signes de besoin à l'écran`);
await page.evaluate(() => window.oterFoule());

// L'hiver.
await page.evaluate(async () => {
  const { session: s } = window.jeu;
  const e = s.partie.etat;
  s.partie.remplacer({ ...e, horloge: { ...e.horloge, jour: 43, heure: 11, vitesse: 0 } });
  const h = window.maisons.pierre;
  const d = window.dessin.avancementGlobal(0.55);
  window.o.vie((v) => { v.maisons = new Map([[h.id, { dessin: { ...d, portes: 0, fenetres: 0 }, couverte: false }]]); });
  window.o.vue(h.x, h.y, 30);
  await window.o.pret(30000);
});
await photo('hiver');

// Le départ d'un pays neuf : la caravane pleine, puis qui se vide à mesure que la maison se monte, sans un seul matériau.
const arrivee = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { sim, modele } = window;
  window.o.rendreVie();
  let e = sim.commencer(modele.nouvellePartieCarte({ taille: 'petite', graine: 1 })).etat;
  s.partie.remplacer({ ...e, horloge: { ...e.horloge, heure: 10, vitesse: 0 } });
  const c = e.exterieurs.find((x) => x.id === e.simulation.caravane.objetId);
  window.chariot = c;
  window.o.vue(c.x + 0.8, c.y, 60);
  await window.o.pret(30000);
  return { charge: m.vie.caravane?.charge, acteur: m.scene.acteurs.filter((a) => a.pose.sujet.quoi === 'caravane').length, charrette: m.scene.acteurs.filter((a) => a.pose.sujet.type === 'charrette').length, ane: [...m.monde.animaux.individus.keys()].filter((k) => k.startsWith('ane/')).length };
});
dire(arrivee.charge === '8.10.8.1.2.1' && arrivee.acteur === 1 && !arrivee.charrette && arrivee.ane === 1, `départ : caravane ${arrivee.charge}, ${arrivee.ane} âne`);
await photo('caravane-pleine');
await page.evaluate(async () => { const { session: s } = window.jeu; const { x, y } = window.o.ici(); window.o.vue((x + window.chariot.x) / 2, (y + window.chariot.y) / 2, 30); await window.o.pret(); s.partie.reglerHeure(21.5); await window.o.pret(); });
await photo('caravane-nuit');
await page.evaluate(() => {
  const { session: s } = window.jeu;
  const { modele, tracerPiece } = window;
  s.partie.reglerHeure(10);
  let e = s.partie.etat;
  const c = window.chariot;
  const bon = (r) => { if (r.ok) e = r.etat; return r.ok; };
  // La maison conseillée, au plus près du chariot.
  for (const [dx, dy] of [[-7, -1], [-7, 3], [-2, 4], [-2, -8], [5, -2], [5, 3], [-9, -6], [-9, 6], [6, -8], [6, 6]]) {
    const o = { x: Math.round(c.x + dx), y: Math.round(c.y + dy) };
    if (!bon(tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'bois' }))) continue;
    bon(modele.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches'));
    for (const x of [1, 3]) bon(modele.poserOuvertureAuPoint(e, 'fenetre', { x: o.x + x, y: o.y }, 1, undefined, 'volet_bois'));
    bon(modele.poserMeuble(e, { type: 'lit_planches', point: { x: o.x + 1, y: o.y + 1.6 } }));
    window.logis = { ...o, id: e.maisons.at(-1).id };
    break;
  }
  window.depart = window.debutMontage = e;
});
await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  s.partie.vivre({ ...e, exterieurs: e.exterieurs.filter((x) => x.id !== e.simulation.caravane.objetId) });
  window.o.vue(window.chariot.x, window.chariot.y, 60);
  await window.o.pret();
  window.aTerre = m.scene.acteurs.filter((a) => a.pose.id === 'r:pieces').length;
  await window.photographier('caravane-a-terre');
  s.partie.vivre(e);
});
dire((await page.evaluate(() => window.aTerre)) === 1, 'charrette enlevée : ses pièces attendent à terre');
const montage = [];
for (const etape of [2, 4, 5, 7, 9, 11]) {
  const r = await page.evaluate(async (etape) => {
    const { session: s, moteur: m } = window.jeu;
    const { sim } = window;
    let e = window.depart;
    const { id, x, y } = window.logis;
    for (let i = 0; i < 24 * 8 * 4; i++) {
      const q = sim.etapeMaison(e, id);
      if (q.finie ? !sim.chantiers(e).length : q.numero >= etape) break;
      e = sim.avancer(e, 0.25);
    }
    window.depart = e;
    s.partie.vivre({ ...e, horloge: { ...e.horloge, vitesse: 0 } });
    s.partie.reglerHeure(11);
    window.o.vue((x + 2 + window.chariot.x) / 2, (y + 1.5 + window.chariot.y) / 2, 36);
    await window.o.pret();
    const q = sim.etapeMaison(e, id);
    return { numero: q.numero, finie: q.finie, charge: m.vie.caravane?.charge, peinte: m.scene.acteurs.find((a) => a.pose.sujet.quoi === 'caravane')?.pose.sujet.type, jour: e.horloge.jour };
  }, etape);
  montage.push(r);
  await photo(`caravane-etape-${String(etape).padStart(2, '0')}`);
}
// Celui qui bâtit à cheval sur un mur se voit en entier, à chaque étape sans toit.
const visible = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { sim } = window;
  const res = [];
  let e = window.debutMontage;
  const { id, x, y } = window.logis;
  s.partie.reglerHeure(11);
  for (const etape of [2, 3, 5, 6]) {
    for (let i = 0; i < 24 * 8 * 4; i++) { const q = sim.etapeMaison(e, id); if (q.numero > etape || (q.numero === etape && q.fraction > 0.45)) break; e = sim.avancer(e, 0.1); }
    const [p, ...reste] = e.simulation.personnes;
    window.o.vue(x + 2, y + 1.5, 70);
    s.partie.vivre({ ...e, horloge: { ...e.horloge, vitesse: 0 }, simulation: { ...e.simulation, personnes: [{ ...p, perche: undefined, poste: undefined, x: x + 1.4, y: y + 0.05, chemin: [], activite: { genre: 'oisif', etape: 'faire', fin: 0 } }, ...reste] } });
    s.partie.reglerHeure(11);
    await window.o.pret();
    res.push({ etape: sim.etapeMaison(e, id).numero, rouge: Math.round(window.o.rouge(x + 1.4, y + 0.05, 30)) });
    await window.photographier(`batisseur-${String(etape).padStart(2, '0')}`);
  }
  return res;
});
dire(visible.every((v) => v.rouge > 60), `au pied du mur qu'il bâtit : ${visible.map((v) => `étape ${v.etape}, ${v.rouge} px de rouge`).join(' ; ')}`);
// À deux ouvriers, chacun son poste : sur l'échelle, puis sur le toit, on les voit toujours par-dessus la maison.
const perches = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { sim } = window;
  let e = window.debutMontage;
  const { id, x, y } = window.logis;
  const [p] = e.simulation.personnes;
  const { pas } = e.simulation;
  const q = { ...window.nouvellePersonne({ id: 'essai-ouvrier', nom: 'Aubin', statut: 'solde', vocation: 'charpentier', metiers: { charpentier: 0.9 }, x: p.x + 1, y: p.y + 1 }), autonome: true, contrat: { salaire: 0, payeJusqua: pas + 1e6, depuis: pas, abrite: pas } };
  e = { ...e, simulation: { ...e.simulation, personnes: [...e.simulation.personnes, q] } };
  const res = {};
  const poses = new Set();
  for (let i = 0; i < 24 * 5 * 30; i++) {
    e = sim.avancer(e, 1 / 30);
    const gens = sim.gens(e);
    for (const g of gens) if (g.poste) poses.add(g.dessin.pose);
    const heure = e.horloge.heure;
    const deux = gens.filter((g) => g.perche).length;
    for (const [cle, bon] of [['echelle', gens.some((g) => g.perche === 'echelle' && g.hauteur > 0.8)], ['toit', gens.some((g) => g.perche === 'toit')], ['ouvrage', deux > 0 && gens.some((g) => g.perche && ['couvrir_toit', 'clouer_charpente', 'monter_piece'].includes(g.dessin.pose))], ['couvre', gens.some((g) => g.perche && g.dessin.pose === 'couvrir_toit')]]) {
      if (res[cle] || !bon || heure < 5.5 || heure > 19) continue;
      s.partie.vivre({ ...e, horloge: { ...e.horloge, vitesse: 0 } });
      s.partie.reglerHeure(heure);
      window.o.vue(x + 2, y + 1.5, 62);
      await window.o.pret();
      const vus = m.foule.vus.filter((v) => gens.some((g) => g.id === v.id && g.perche));
      const lire = () => { const c = Object.assign(document.createElement('canvas'), { width: m.canvas.width, height: m.canvas.height }); const k = c.getContext('2d'); k.drawImage(m.canvas, 0, 0); return k.getImageData(0, 0, c.width, c.height).data; };
      const { poserDirects } = m;
      const prendre = (sans) => new Promise((fin) => { const { peindreGuides } = m; m.poserDirects = sans ? () => {} : poserDirects; m.peindreGuides = (...a) => { peindreGuides.apply(m, a); delete m.peindreGuides; delete m.poserDirects; clearInterval(iv); fin(lire()); }; const iv = setInterval(() => { m.retaille = true; }, 60); });
      const [a, b] = [await prendre(false), await prendre(true)];
      let n = 0;
      for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 60) n++;
      res[cle] = { etape: sim.etapeMaison(e, id).numero, heure: +heure.toFixed(1), direct: vus.length > 0 && vus.every((v) => v.direct), n, qui: gens.map((g) => `${g.nom} ${g.perche ?? 'à terre'} ${g.dessin.pose}`).join(', ') };
      await window.photographier(`perche-${cle}`);
    }
    if (res.echelle && res.toit && res.ouvrage && res.couvre) break;
    if (sim.etapeMaison(e, id).finie) break;
  }
  return { ...res, poses: [...poses] };
});
for (const cle of ['echelle', 'toit', 'ouvrage', 'couvre']) { const v = perches[cle]; dire(!!v && v.direct && v.n > 600, v ? `perché, ${cle} (étape ${v.etape}, ${v.heure} h) : ${v.n} pixels de gens par-dessus la maison ; ${v.qui}` : `perché, ${cle} : jamais vu`); }
console.log(`  poses vues au chantier : ${perches.poses.join(', ')}`);
const somme = (c) => c.split('.').reduce((n, q) => n + Number(q), 0);
dire(montage.every((r, i) => r.charge === r.peinte && (!i || somme(r.charge) <= somme(montage[i - 1].charge))) && montage.at(-1).finie && somme(montage.at(-1).charge) < 6, `maison de la caravane : ${montage.map((r) => `${r.finie ? 'finie' : `étape ${r.numero}`} ${r.charge}`).join(', ')}, au jour ${montage.at(-1).jour}`);
await page.evaluate(async () => { const { session: s } = window.jeu; const e = s.partie.etat; s.partie.remplacer({ ...e, horloge: { ...e.horloge, jour: 43, heure: 11, vitesse: 0 } }); await window.o.pret(30000); });
await photo('caravane-hiver');

await navigateur.close();
await serveur.close();
for (const e of new Set(erreurs)) console.error(e.slice(0, 600));
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} fautes, ${erreurs.length} erreurs.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
