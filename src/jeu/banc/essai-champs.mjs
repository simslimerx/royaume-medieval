/**
 * Les champs, dans le vrai jeu (pays d'essai) : tous leurs états, un travail à moitié fait, les trous des oiseaux, les oiseaux
 * eux-mêmes, l'épouvantail, le vrai passage d'une saison.
 *   node src/jeu/banc/essai-champs.mjs [dossier d'une page déjà construite] [captures] [ralentissement, 1 par défaut]
 * Vérifie que seuls les carreaux changés se repeignent, qu'aucune ligne ne se voit entre deux carreaux, et mesure la fluidité.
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
  dossier = mkdtempSync(join(tmpdir(), 'essai-champs-'));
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
      let [n, faux] = [0, 0];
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
        let q = 0;
        for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) q++;
        faux = Math.max(faux, q);
      };
      await attendre(ms);
      delete m.composerAutour;
      return { n, faux };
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
const photo = async (nom) => { if (captures) await page.screenshot({ path: join(captures, `champs-${nom}.png`) }); };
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
  writeFileSync(join(d, 'entree.ts'), `import { brancherCarte } from '${racine}/src/modele'; import { climatPour, generateur } from '${racine}/src/carte'; import * as sim from '${racine}/src/simulation'; import * as dessin from '${racine}/src/rendu/chantiers'; brancherCarte(generateur, climatPour); Object.assign(window, { sim, dessin });`);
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


const la = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  const { x, y } = window.o.ici();
  window.o.vue(x, y, 12);
  await window.o.pret();
  const c = window.o.libre(9);
  const [cx, cy] = [Math.round(c.x), Math.round(c.y)];
  const e = s.partie.etat;
  const cases = (x0, y0, l, h) => Array.from({ length: l * h }, (_, i) => ({ x: x0 + (i % l), y: y0 + Math.floor(i / l) }));
  const base = { priorite: 2, herbes: 0, soin: 1, fait: 0, depuis: e.simulation.pas, croissance: 0 };
  window.champ = (id, culture, liste, plus) => ({ ...base, id, culture, surface: liste.length, sol: 1, graines: liste.length * 0.05, cases: liste, x: liste.reduce((q, p) => q + p.x, 0) / liste.length + 0.5, y: liste.reduce((q, p) => q + p.y, 0) / liste.length + 0.5, ...plus });
  window.lots = [cases(cx - 7, cy - 9, 6, 7), cases(cx + 1, cy - 9, 6, 7), cases(cx - 7, cy, 6, 7), cases(cx + 1, cy, 6, 7)];
  window.grand = cases(cx - 7, cy - 9, 14, 17).filter((p) => !(p.x > cx + 3 && p.y > cy + 4));
  window.centre = { x: cx, y: cy };
  window.semer = (parcelles) => { s.partie.vivre({ ...s.partie.etat, simulation: { ...s.partie.etat.simulation, parcelles } }); };
  return window.sim.creerChamp(e, window.grand, 'ble').ok ?? false;
});
console.log(`tracé accepté par les règles : ${la}`);
// Quatre champs à la fois, un état chacun.
for (const [nom, etats] of [
  ['1-debut', [['ble', { phase: 'friche' }], ['legumes', { phase: 'friche', part: 0.5, genre: 'becher' }], ['ble', { phase: 'bechee' }], ['legumes', { phase: 'bechee', part: 0.5 }]]],
  ['2-pousse', [['ble', { phase: 'pousse', croissance: 0.15 }], ['ble', { phase: 'pousse', croissance: 0.6, herbes: 0.7 }], ['legumes', { phase: 'pousse', croissance: 0.25 }], ['legumes', { phase: 'pousse', croissance: 0.7, herbes: 0.8 }]]],
  ['3-mur', [['ble', { phase: 'mure' }], ['ble', { phase: 'mure', part: 0.5 }], ['legumes', { phase: 'mure' }], ['legumes', { phase: 'mure', part: 0.5 }]]],
  ['4-perdu', [['ble', { phase: 'friche', origine: 'moisson' }], ['ble', { phase: 'friche', origine: 'gel' }], ['ble', { phase: 'friche', origine: 'perdue' }], ['ble', { phase: 'pousse', croissance: 0.3, pille: 1 }]]],
]) {
  const n = await page.evaluate(async (etats) => {
    const { moteur: m } = window.jeu;
    // La part faite se donne en heures : on la cherche dans ce que la simulation en dit.
    const parcelles = etats.map(([culture, { part, genre, ...plus }], i) => window.champ(`champ-${i}`, culture, window.lots[i], plus));
    window.semer(parcelles);
    const { champs } = window.sim;
    const lus = champs(window.jeu.session.partie.etat);
    window.semer(parcelles.map((p, i) => { const { part } = etats[i][1]; if (!part) return p; const essai = { ...p, fait: 1 }; window.semer([essai]); const u = champs(window.jeu.session.partie.etat)[0]?.travail?.avancement; return u ? { ...p, fait: part / u } : p; }));
    window.o.vue(window.centre.x, window.centre.y - 0.5, 23);
    await window.o.pret();
    return { lus: lus.length, carreaux: m.vie.carreaux.length, vus: m.scene.acteurs.filter((a) => a.pose.sujet.genre === 'carreau').length };
  }, etats);
  await photo(nom);
  dire(n.vus > 3 && n.vus === n.carreaux, `${nom} : ${n.vus} carreaux à l'écran sur ${n.carreaux}`);
}

// Un grand champ : on y travaille case après case, un ou deux carreaux changent, sans trou ni à-coup.
const travail = await page.evaluate(async () => {
  const { moteur: m } = window.jeu;
  const p = window.champ('grand', 'ble', window.grand, { phase: 'mure' });
  window.semer([{ ...p, fait: 1 }]);
  const u = window.sim.champs(window.jeu.session.partie.etat)[0].travail.avancement;
  window.semer([p]);
  await window.o.pret();
  let demandes = 0;
  const { vouloir } = m.chantier;
  const vues = new Set();
  m.chantier.vouloir = function (c, q, f) { if (c.startsWith('c|') && !vues.has(c)) { vues.add(c); demandes++; } return vouloir.call(this, c, q, f); };
  let [vides, pire, surface] = [0, 0, 0];
  for (const part of [0.3, 0.32, 0.34, 0.36]) {
    const avant = demandes;
    const r = await window.o.suivreScenes(1500, () => window.semer([{ ...p, fait: part / u }]), (sc) => sc.acteurs.filter((a) => a.pose.sujet.genre === 'carreau').length === m.vie.carreaux.length);
    if (part > 0.3) { pire = Math.max(pire, demandes - avant); surface = Math.max(surface, r.surface); }
    vides += r.vides;
  }
  delete m.chantier.vouloir;
  await window.o.pret();
  return { total: m.vie.carreaux.length, vides, pire, surface };
});
await photo('5-moisson');
const perimes = await page.evaluate(async () => {
  const { moteur: m } = window.jeu;
  m.options.finesseAuto = false;
  const { rendre } = m;
  m.rendre = (e, c, a) => rendre.call(m, e, c, a, 1.3);
  // Les bêtes respirent et tournent la tête sans attendre l'heure : on les fige, tout le reste doit être égal.
  m.monde.animaux.avancer = () => [];
  await window.o.attendre(600);
  const a = window.o.lire();
  window.neufs = m.canvas.toDataURL('image/jpeg', 0.8);
  for (const q of m.jeu.blocs.values()) q.sale = { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 };
  m.aRefaire = true;
  await window.o.attendre(3000);
  const z = window.o.lire();
  delete m.monde.animaux.avancer;
  m.rendre = rendre;
  m.options.finesseAuto = true;
  let faux = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - z[i]) + Math.abs(a[i + 1] - z[i + 1]) + Math.abs(a[i + 2] - z[i + 2]) > 60) faux++;
  return faux;
});
await photo('5-moisson-a-neuf');
dire(perimes === 0, `après la moisson : ${perimes} pixels différents d'un écran repeint à neuf`);
dire(travail.vides === 0 && travail.pire > 0 && travail.pire <= 6, `moisson d'un champ de ${travail.total} carreaux : ${travail.pire} dessins demandés au plus pour cinq cases, ${travail.surface} blocs de surface, ${travail.vides} scènes avec un trou`);

// Aucune ligne entre deux carreaux : de part et d'autre d'une jointure, l'écart de couleur ressemble à celui d'ailleurs.
const joints = await page.evaluate(async () => {
  const { moteur: m } = window.jeu;
  window.semer([window.champ('grand', 'ble', window.grand, { phase: 'bechee' })]);
  const res = [];
  for (const e of [17.3, 23, 31.7]) {
    window.o.vue(window.centre.x + 0.13, window.centre.y - 0.27, e);
    await window.o.pret();
    const d = window.o.lire();
    const [L, H] = [m.canvas.width, m.canvas.height];
    const k = (e * L) / m.largeur;
    const col = (X) => { let s = 0; let n = 0; for (let y = Math.round(H / 2 - 5 * k); y < H / 2 + 5 * k; y += 2) { const i = (y * L + X) * 4; const j = i + 4; s += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]); n++; } return s / n; };
    const joint = Math.round(L / 2 + (Math.round(window.centre.x / 8) * 8 - window.centre.x - 0.13) * k);
    const ailleurs = [];
    for (let x = joint - Math.round(2.5 * k); x < joint - 6; x += 3) if (x > 0) ailleurs.push(col(x));
    ailleurs.sort((a, b) => a - b);
    res.push({ joint: Math.max(...[-1, 0, 1].map((q) => col(joint + q))), haut: ailleurs[Math.floor(ailleurs.length * 0.95)] });
  }
  return res;
});
dire(joints.every((q) => q.joint < q.haut * 1.6 + 3), `jointures : écart ${joints.map((q) => `${q.joint.toFixed(0)} contre ${q.haut.toFixed(0)}`).join(', ')}`);

// Les oiseaux, puis l'épouvantail qui les fait partir.
const oiseaux = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  window.semer([window.champ('grand', 'ble', window.grand, { phase: 'pousse', croissance: 0.01 })]);
  s.partie.reglerHeure(10);
  s.partie.reglerVitesse(1);
  window.o.vue(window.centre.x, window.centre.y, 26);
  await window.o.attendre(6000);
  const bandes = m.vie.bandes.length;
  const pilleurs = () => [...m.monde.animaux.individus.keys()].filter((k) => k.startsWith('pilleur')).length;
  const la = pilleurs();
  await window.photographier('6-oiseaux');
  const e = s.partie.etat;
  s.partie.vivre({ ...e, exterieurs: [...e.exterieurs, ...[[-3, -5], [3, -5], [-3, 3], [3, 3]].map(([dx, dy], i) => ({ id: `epou-${i}`, type: 'epouvantail', modele: i % 3, graine: 4 + i, x: window.centre.x + dx, y: window.centre.y + dy, angle: 0.3 * i, echelle: 1 }))], simulation: { ...e.simulation, faits: [...(e.simulation.faits ?? []), ...[0, 1, 2, 3].map((i) => ({ id: `epou-${i}`, genre: 'exterieur', type: 'epouvantail', x: window.centre.x + (i % 2 ? 3 : -3), y: window.centre.y + (i < 2 ? -5 : 3), qualite: 1 }))] } });
  await window.o.attendre(900);
  const envol = pilleurs();
  await window.photographier('7-envol');
  await window.o.attendre(5000);
  return { bandes, la, envol, apres: pilleurs(), restent: m.vie.bandes.length };
});
await photo('8-epouvantails');
dire(oiseaux.bandes === 1 && oiseaux.la > 2 && oiseaux.apres === 0, `oiseaux : ${oiseaux.la} posés, ${oiseaux.envol} à l'envol, ${oiseaux.apres} une fois gardé`);

// Fluidité avec un grand champ mûr.
const v = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  window.semer([window.champ('grand', 'ble', window.grand, { phase: 'mure' })]);
  window.o.vue(window.centre.x, window.centre.y, 24);
  await window.o.pret();
  await window.o.attendre(5000);
  const fixe = await window.o.mesurer(4000);
  const glisse = await window.o.mesurer(5000, (t) => { s.camera.vue.cx = window.centre.x + Math.sin(t * 1.6) * 6; s.camera.vue.cy = window.centre.y + Math.sin(t * 1.1) * 8; });
  s.partie.reglerVitesse(0);
  return { fixe, glisse };
});
console.log(`  grand champ mûr : vue fixe ${v.fixe.ips.toFixed(1)} images/s, glissement ${v.glisse.ips.toFixed(1)} (moteur ${v.glisse.js.toFixed(1)} ms)`);
await heure(22);
await page.evaluate(async () => { window.o.vue(window.centre.x, window.centre.y, 24); await window.o.pret(); });
await photo('9-nuit');

await navigateur.close();
await serveur.close();
for (const e of new Set(erreurs)) console.error(e.slice(0, 600));
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} fautes, ${erreurs.length} erreurs.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
