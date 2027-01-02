/**
 * Le chapitre 3, réglage par réglage, allumé ICI et nulle part ailleurs : attelage, cultures, réserves, pêche et collets, outils,
 * terrassement, montagne, halte réduite, dormeur à terre. Chaque scène dit ce qui doit s'afficher, et ce qui reste pareil éteint.
 *   node src/jeu/banc/essai-chapitre3.mjs [dossier d'une page déjà construite] [captures] [scènes]
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3] || null;
if (captures) mkdirSync(captures, { recursive: true });
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-ch3-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const racine = resolve(import.meta.dirname, '../../..');
const d = mkdtempSync(join(tmpdir(), 'essai-sim-'));
writeFileSync(join(d, 'entree.ts'), `import { brancherCarte, sauvagesDuBloc } from '${racine}/src/modele'; import { climatPour, generateur } from '${racine}/src/carte'; import { SOLS } from '${racine}/src/carte/contrat'; import * as sim from '${racine}/src/simulation'; import { nouvellePersonne } from '${racine}/src/simulation/gens'; import * as modele from '${racine}/src/modele'; import { guesDe } from '${racine}/src/carte/gues'; import * as dessin from '${racine}/src/rendu/chantiers'; import { peupler } from '${racine}/src/jeu/interface/morceaux'; import anciennes from '${racine}/tests/interface/parties-v3-038.json'; brancherCarte(generateur, climatPour); Object.assign(window, { peupler, anciennes, SOLS, sim, dessin, modele, guesDe, sauvagesDuBloc, nouvellePersonne });`);
await build({ configFile: false, logLevel: 'error', build: { outDir: join(d, 'sortie'), lib: { entry: join(d, 'entree.ts'), formats: ['iife'], name: 'essai', fileName: () => 'essai.js' } } });

const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const erreurs = [];
let fautes = 0;
const dire = (bon, texte) => {
  if (!bon) fautes++;
  console.log(`${texte}${bon ? '' : '  ← FAUTE'}`);
};

async function ouvrir(secours) {
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 836 }, deviceScaleFactor: secours ? 1 : 2.4, isMobile: true, hasTouch: true, locale: 'fr-FR' });
  if (process.env.MEMOIRE) await contexte.addInitScript((go) => Object.defineProperty(navigator, 'deviceMemory', { get: () => go }), Number(process.env.MEMOIRE));
  if (secours) await contexte.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (genre, ...a) { return genre === 'webgl2' ? null : getContext.call(this, genre, ...a); };
  });
  const page = await contexte.newPage();
  page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => { erreurs.push(String(e.stack)); console.error(String(e.stack).slice(0, 600)); });
  page.on('console', (m) => (m.type() === 'error' || /GL_INVALID|Feedback/.test(m.text())) && erreurs.push(m.text()));
  await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html#essai`);
  await page.waitForSelector('.accueil[data-lu="oui"]');
  await page.locator('.entree').filter({ hasText: 'Nouveau pays' }).first().click();
  await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
  await page.waitForFunction(() => window.jeu?.moteur);
  await page.waitForTimeout(1500);
  await page.addScriptTag({ path: join(d, 'sortie', 'essai.js') });
  await page.evaluate(() => {
    const { session: s, moteur: m } = window.jeu;
    const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
    const o = window.o = {
      attendre,
      ou: () => s.promeneur.ou(),
      vue: (x, y, echelle) => { s.camera.arreter?.(); Object.assign(s.camera.vue, { cx: x, cy: y, echelle }); },
      pret: async () => { await attendre(400); for (const t = performance.now(); performance.now() - t < 20000 && !m.pret(); await attendre(40)); await attendre(800); },
      sim: (f) => { const e = s.partie.etat; s.partie.vivre({ ...e, simulation: { ...e.simulation, ...f(e.simulation) } }); },
      lire: () => { const c = Object.assign(document.createElement('canvas'), { width: m.canvas.width, height: m.canvas.height }); const k = c.getContext('2d', { willReadFrequently: true }); k.drawImage(m.canvas, 0, 0); return k.getImageData(0, 0, c.width, c.height).data; },
      /** Un endroit dégagé de `r` mètres, le plus près possible de ce point. */
      libre: (p, r) => {
        const e = s.partie.etat;
        const carte = window.modele.carteDe(e);
        const traces = e.traces.flatMap((t) => t.trace.slice(1).flatMap((q, i) => { const a = t.trace[i]; const n = Math.ceil(Math.hypot(q.x - a.x, q.y - a.y)); return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((q.x - a.x) * k) / n, y: a.y + ((q.y - a.y) * k) / n, d: 0.6 })); }));
        const genes = [...e.maisons.map((h) => ({ x: h.x, y: h.y, d: Math.max(...h.pieces.flatMap((q) => q.contour.map((c) => Math.hypot(c.x, c.y)))) })), ...e.exterieurs.map((q) => ({ x: q.x, y: q.y, d: 1.5 })), ...traces];
        // Un pré : le même sol que le terrain de départ.
        const pre = carte.sols[Math.floor(carte.depart.y + 20) * carte.cote + Math.floor(carte.depart.x + 20)];
        const eau = (x, y) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]].some(([dx, dy]) => [Math.floor(y + dy) * carte.cote + Math.floor(x + dx)].some((i) => carte.eaux[i] > 0 || carte.sols[i] !== pre));
        const points = [];
        for (let y = 20; y < carte.cote - 20; y += 2) for (let x = 20; x < carte.cote - 20; x += 2) points.push({ x, y, d: Math.hypot(x - p.x, y - p.y) });
        for (const q of points.sort((a, b) => a.d - b.d)) {
          if (genes.some((g) => Math.hypot(g.x - q.x, g.y - q.y) < g.d + r) || eau(q.x, q.y)) continue;
          const blocs = new Set([[-r, -r], [r, -r], [-r, r], [r, r]].map(([dx, dy]) => `${Math.floor((q.x + dx) / 32)},${Math.floor((q.y + dy) / 32)}`));
          if (![...blocs].some((k) => window.sauvagesDuBloc(e, ...k.split(',').map(Number)).some((g) => Math.hypot(g.x - q.x, g.y - q.y) < 1.5 + r))) return { x: q.x, y: q.y };
        }
        return p;
      },
      montrer: (etat) => { s.partie.vivre({ ...etat, horloge: { ...etat.horloge, vitesse: 0 } }); s.partie.reglerHeure(etat.horloge.heure); },
      /** Avance par petits pas jusqu'à ce que `test` soit vrai ; null si cela n'arrive pas. */
      jusqua: (etat, test, heures, pas = 0.05) => { let e = etat; for (let h = 0; h < heures; h += pas) { if (test(e)) return e; e = window.sim.avancer(e, pas); } return null; },
    };
    s.partie.reglerVitesse(0);
    s.partie.reglerHeure(11);
    const r = window.sim.commencer(s.partie.etat);
    if (!r.ok) throw new Error(r.raison);
    s.partie.vivre({ ...r.etat, horloge: { ...r.etat.horloge, vitesse: 0 } });
  });
  return page;
}
const photo = async (page, nom) => { if (captures) await page.screenshot({ path: join(captures, `ch3-${nom}.png`) }); };
const seules = process.argv[4]?.split(',');
const page = await ouvrir(false);
await page.exposeFunction('photographier', (nom) => photo(page, nom));
const preparer = (page) => page.evaluate(() => {
  const { session: s, moteur: m } = window.jeu;
  const o = window.o;
  o.depart = s.partie.etat;
  const ok = (r) => { if (!r.ok) throw new Error(r.raison); return r.etat; };
  o.ok = ok;
  const [lui] = o.depart.simulation.personnes;
  o.pre = o.libre(lui, 9);
  const ici = (q) => Math.hypot(q.x - o.pre.x, q.y - o.pre.y) < 16;
  const nu = (e) => ({ ...e, exterieurs: e.exterieurs.filter((q) => !ici(q)), traces: e.traces.filter((t) => !t.trace.some(ici)), simulation: { ...e.simulation, chantiers: [], faits: undefined, batis: undefined, taches: [], parcelles: [] } });
  o.nu = nu;
  const decouvert = (e) => ({ ...e, carte: { ...e.carte, decouvert: { ...e.carte.decouvert, lignes: e.carte.decouvert.lignes.map(() => [0, e.carte.decouvert.largeur]) } } });
  // Le jeu allume tout à l'ouverture d'un pays. Éteindre, c'est ôter ce que chaque `activer…` a posé : le pays d'avant, exactement.
  const eteindre = (e) => { const { attelage, cuisine, peche, outils, usure, terrassement, montagne, meteo, ...simulation } = e.simulation; return { ...e, simulation }; };
  o.tousAllumes = ['attelage', 'cuisine', 'peche', 'outils', 'usure', 'terrassement', 'montagne'].filter((k) => !o.depart.simulation[k]);
  o.vierge = eteindre(nu(decouvert(o.depart)));

  /** Le joueur, à cet endroit, occupé comme on le dit. */
  o.joueur = (e, f) => ({ ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((p, i) => (i ? p : { ...p, chemin: [], ordres: [], porte: {}, besoins: { faim: 0, froid: 0, sommeil: 0, repos: 0 }, activite: { genre: 'oisif', etape: 'faire' }, enjambe: undefined, ...f })) } });
  // Un pays sans maison, où l'on vient d'arriver.
  o.arrive = window.sim.recevoirCaravane(o.joueur({ ...o.vierge, maisons: [], meubles: [] }, { x: o.pre.x, y: o.pre.y }));
  o.exterieur = (type, x, y, plus) => ({ id: `essai-${type}-${x}`, type, x, y, angle: 0, modele: 0, graine: 7, ...plus });
  o.poser = (e, l) => ({ ...e, exterieurs: [...e.exterieurs, ...l] });
  /** L'image au centre, sur `r` mètres de côté : de quoi dire si une chose y est. */
  o.empreinte = (x, y, r) => {
    const d = o.lire(); const { width: L, height: H } = m.canvas; const k = s.camera.vue.echelle * (L / m.largeur);
    const [cx, cy] = [L / 2 + (x - s.camera.vue.cx) * k, H / 2 + (y - s.camera.vue.cy) * k];
    const res = [];
    for (let j = -20; j <= 20; j++) for (let i = -20; i <= 20; i++) { const q = (Math.round(cy + (j / 20) * r * k) * L + Math.round(cx + (i / 20) * r * k)) * 4; res.push(d[q], d[q + 1], d[q + 2]); }
    return res;
  };
  o.ecart = (a, b) => a.reduce((t, v, i) => t + (Math.abs(v - b[i]) > 24 ? 1 : 0), 0) / a.length;
  o.voir = async (etat, ou, echelle, nom) => { o.montrer(etat); o.vue(ou.x, ou.y, echelle); await o.pret(); await o.attendre(500); if (nom) await window.photographier(nom); };
});
await preparer(page);

const scenes = {
  async pays() {
    // Le jeu tel qu'il s'ouvre : tout allumé, dans un pays neuf puis dans des pays d'avant la fin du chapitre 3.
    return page.evaluate(async () => {
      const { sim, modele, o, peupler, anciennes, jeu: { moteur: m, session: s } } = window;
      const res = [[!o.tousAllumes.length, `ce pays s'est ouvert tout allumé ${o.tousAllumes.length ? `sauf ${o.tousAllumes}` : ''}`]];
      const pays = { neuf: modele.nouvellePartieCarte({ taille: 'petite', graine: 1 }), ...Object.fromEntries(Object.entries(anciennes.parties).map(([nom, texte]) => [nom, modele.deserialiser(texte).etat])) };
      for (const [nom, avant] of Object.entries(pays)) {
        const e = peupler(avant);
        s.partie.remplacer({ ...e, horloge: { ...e.horloge, vitesse: 0 } });
        s.partie.reglerHeure(11);
        const a = sim.attelage(s.partie.etat);
        const [ane] = a.betes;
        const chariot = e.exterieurs.find((q) => q.id === e.simulation.caravane?.objetId);
        const ou = chariot ?? a.charrettes[0] ?? ane;
        o.vue((ou.x + ane.x) / 2, (ou.y + ane.y) / 2, 46); await o.pret(); await o.attendre(1200);
        await window.photographier(`pays-${nom}`);
        const vues = m.foule.vus.filter((v) => v.figure);
        const [anes, faux, dessines] = [vues.filter((v) => /^(bete|attelee)\//.test(v.id)).length, m.pilleurs(s.partie.etat).filter((b) => b.cle.startsWith('ane/')).length, m.scene.acteurs.filter((q) => q.pose.sujet.quoi === 'caravane').length];
        const chariots = vues.filter((v) => v.id.startsWith('chariot/')).length;
        res.push([anes === 1 && faux === 0 && dessines === (chariot ? 1 : 0) && chariots === (chariot ? 0 : 1), `${nom} : ${anes} âne, ${faux} âne de caravane en plus, ${dessines} caravane, ${chariots} charrette, à ${Math.hypot(ou.x - ane.x, ou.y - ane.y).toFixed(1)} m`]);
        // Rien ne la cache : un tour complet de son piquet sans passer sous la caravane ni sous un toit.
        let cachee = 0;
        for (let k = 0; k < 110; k++) {
          const f = (() => { m.suivreGens(s.partie.etat, s.camera.vue, k); return m.foule.vus.find((v) => v.id.startsWith('bete/')); })();
          const dans = (c) => { let d = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if (c[i].y > f.y !== c[j].y > f.y && f.x < ((c[j].x - c[i].x) * (f.y - c[i].y)) / (c[j].y - c[i].y) + c[i].x) d = !d; return d; };
          if (!f || m.cachesPres(s.partie.etat, a.betes).some(dans)) cachee++;
        }
        res.push([cachee === 0, `${nom} : l'âne caché ${cachee} fois sur 110 en un tour de piquet`]);
        // Chaque meuble de réserve montre ce que disent les règles.
        const gardes = [...m.recolte.gardes].filter(([, g]) => g.plein !== undefined);
        const reserves = s.partie.etat.meubles.filter((q) => sim.reserveDe(s.partie.etat, q.id)?.capacite);
        const justes = gardes.filter(([id, g]) => Math.abs(g.plein - sim.reserveDe(s.partie.etat, id).plein) < 0.13).length;
        const tuiles = [...m.monde.pavage.creusees.values()].filter(Boolean).length;
        const montres = m.scene.acteurs.filter((q) => q.pose.sujet.plein !== undefined).length;
        res.push([justes === gardes.length, `${nom} : ${justes} meubles de réserve justes sur ${gardes.length} (${reserves.length} contenants en tout), ${montres} remplissages à l'écran`]);
        res.push([tuiles === 0, `${nom} : ${tuiles} tuile de sol changée sans rien de creusé`]);
      }
      // Ces pays-là n'ont pas de meuble de réserve : le village d'essai, si. On garnit un meuble et l'on ouvre le toit.
      s.partie.remplacer(o.depart);
      s.partie.reglerHeure(11);
      const lire = (id) => sim.reserveDe(s.partie.etat, id);
      await o.pret();
      const meubles = o.depart.meubles.filter((q) => q.maisonId && m.recolte.gardes.get(q.id)?.plein !== undefined);
      const chez = o.depart.maisons.map((h) => [h, meubles.filter((q) => q.maisonId === h.id)]).sort((a, b) => b[1].length - a[1].length)[0];
      const vides = new Map(chez[1].map((q) => [q.id, m.recolte.gardes.get(q.id)?.plein]));
      { const [q] = chez[1]; const [c, z] = [Math.cos(chez[0].angle), Math.sin(chez[0].angle)]; o.vue(chez[0].x + q.x * c - q.y * z, chez[0].y + q.x * z + q.y * c, 70); }
      if (!s.toits.has(chez[0].id)) s.basculerToitDe(chez[0].id);
      await o.pret(); await o.attendre(1500); await window.photographier('pays-reserves-avant');
      const garnir = new Map(chez[1].map((q, i) => [q.id, lire(q.id).capacite * [0.25, 0.5, 1][i % 3]]));
      const e = o.depart;
      s.partie.vivre({ ...e, horloge: { ...s.partie.etat.horloge, vitesse: 0 }, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((q) => (garnir.has(q.objetId) ? { ...q, contenu: { legumes: garnir.get(q.objetId) } } : q)) } });
      await o.pret(); await o.attendre(1500); await window.photographier('pays-reserves-apres');
      const vus = chez[1].map((q) => [q.type, vides.get(q.id), m.recolte.gardes.get(q.id)?.plein, lire(q.id).plein, m.scene.acteurs.find((a) => a.pose.id === `m:${q.id}`)?.pose.sujet.plein]);
      res.push([vus.length > 0 && vus.every(([, , garde, regle, peint]) => garde === regle && peint === regle), `village d'essai, règles et dessin d'accord : ${vus.map(([t, a, , r, p]) => `${t} ${a} puis ${r} (peint ${p})`).join(', ')}`]);
      s.basculerToitDe(chez[0].id);
      s.partie.remplacer(o.depart);
      s.partie.reglerHeure(11);
      await o.pret();
      return res;
    });
  },
  async attelage() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m } } = window;
      const res = [];
      const e0 = o.arrive;
      const car = e0.exterieurs.find((q) => q.id === e0.simulation.caravane?.objetId);
      await o.voir(e0, car, 60, 'attelage-eteint');
      res.push([m.foule.vus.filter((v) => v.figure).length === 0 && m.pilleurs(e0).length === 1, 'éteint : l’âne de la caravane, aucune bête']);
      const e = o.ok(sim.activerAttelage(e0));
      await o.voir(e, car, 60, 'attelage-repos');
      res.push([m.foule.vus.some((v) => v.id.startsWith('bete/')) && m.foule.vus.some((v) => v.id.startsWith('longe/')) && m.pilleurs(e).length === 0, 'allumé : l’âne à sa longe, la caravane sans le sien']);
      const [ane] = e.simulation.attelage.betes;
      const malade = { ...e, simulation: { ...e.simulation, attelage: { ...e.simulation.attelage, betes: [{ ...ane, malade: 0 }] } } };
      await o.voir(malade, ane, 90, 'malade');
      res.push([sim.attelage(malade).betes[0].dessin === 'couche' && m.foule.vus.some((v) => v.id.startsWith('bete/')), 'bête malade : couchée à son piquet']);
      const p = o.pre;
      const sans = { ...e, exterieurs: e.exterieurs.filter((q) => q.id !== car.id) };
      const mener = (avec, f, espece = 'ane', att = {}) => o.joueur({ ...sans, simulation: { ...sans.simulation, attelage: { ...sans.simulation.attelage, charrettes: [{ id: 'charrette-1', x: p.x - 3, y: p.y, angle: 0 }], betes: [{ ...ane, espece, meneur: sans.simulation.personnes[0].id, x: p.x - 1.4, y: p.y, angle: 0 }], ...att } } }, { x: p.x, y: p.y, chemin: [{ x: p.x + 9, y: p.y }], mene: { bete: ane.id, avec, ...(avec === 'charrette' && { charrette: 'charrette-1' }) }, ...f });
      const att = (x) => sim.attelage(x);
      const c1 = mener('charrette', { porte: { bois: 30, pierre: 14, paille: 12 } });
      await o.voir(c1, { x: p.x - 2, y: p.y }, 62, 'charrette');
      res.push([['attelee', 'brancards', 'chariot', 'roues'].every((id) => m.foule.vus.some((v) => v.id === `${id}/charrette-1`)), `charrette attelée et chargée : ${JSON.stringify(att(c1).charrettes).slice(0, 150)}`]);
      await o.voir(mener('charrette', { porte: { bois: 30, pierre: 14, paille: 12, argile: 9 } }, 'cheval'), { x: p.x - 2, y: p.y }, 34, 'charrette-cheval');
      await o.voir(mener('bat', { porte: { bois: 14 } }), { x: p.x - 1, y: p.y }, 110, 'bat');
      res.push([m.foule.vus.some((v) => v.id.startsWith('bete/')), 'l’âne bâté suit son meneur']);
      await o.voir(mener('selle', {}, 'cheval'), p, 110, 'cavalier');
      res.push([m.passants[0].dessin.pose === 'cavalier' && m.foule.vus.findIndex((v) => v.id.startsWith('bete/')) < m.foule.vus.findIndex((v) => !v.figure), 'le cavalier par-dessus son cheval']);
      await o.voir(mener('araire', { chemin: [{ x: p.x + 9, y: p.y }] }, 'cheval', { araire: { x: p.x, y: p.y, angle: 0 } }), { x: p.x + 1, y: p.y }, 80, 'araire');
      res.push([m.foule.vus.some((v) => v.id === 'araire'), 'l’araire et sa bête']);
      await o.voir({ ...sans, simulation: { ...sans.simulation, attelage: { ...sans.simulation.attelage, charrettes: [{ id: 'charrette-1', x: p.x, y: p.y, angle: 0.4 }], araire: { x: p.x + 1, y: p.y + 4, angle: 0 }, betes: [{ ...ane, espece: 'cheval', x: p.x - 3, y: p.y + 5, piquet: { x: p.x - 3, y: p.y + 5 } }] } } }, { x: p.x, y: p.y + 2 }, 50, 'dete' + 'lee');
      return res;
    });
  },
  async mouvement() {
    // Le cavalier et sa bête ne se décalent pas ; la charrette roule sans à-coup.
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m, session: s } } = window;
      const e = o.ok(sim.activerAttelage(o.arrive));
      const p = o.pre;
      const [ane] = e.simulation.attelage.betes;
      const car = e.simulation.caravane.objetId;
      const roule = (avec, espece) => o.joueur({ ...e, exterieurs: e.exterieurs.filter((q) => q.id !== car), simulation: { ...e.simulation, attelage: { ...e.simulation.attelage, charrettes: [{ id: 'charrette-1', x: p.x - 8, y: p.y, angle: 0 }], betes: [{ ...ane, espece, meneur: e.simulation.personnes[0].id, x: p.x - 7, y: p.y, angle: 0 }] } } }, { x: avec === 'selle' ? p.x - 7 : p.x - 5.38, y: p.y, chemin: [{ x: p.x + 40, y: p.y }], mene: { bete: ane.id, avec, ...(avec === 'charrette' && { charrette: 'charrette-1' }) }, porte: avec === 'selle' ? {} : { bois: 30 } });
      const res = [];
      for (const [avec, espece] of [['selle', 'cheval'], ['charrette', 'ane']]) {
        await o.voir(roule(avec, espece), p, 40);
        s.partie.reglerVitesse(1);
        const ecarts = []; const temps = []; let n = 0;
        const rendre = m.rendre.bind(m);
        m.rendre = (...a) => { const t = performance.now(); rendre(...a); temps.push(performance.now() - t); };
        for (const t = performance.now(); performance.now() - t < 2500;) {
          await new Promise(requestAnimationFrame);
          const b = m.foule.vus.find((v) => v.id.startsWith('bete/') || v.id.startsWith('attelee/')); const g = m.foule.vus.find((v) => !v.figure);
          if (b && g) { ecarts.push(b.x - g.x); n++; }
        }
        delete m.rendre;
        s.partie.reglerVitesse(0);
        // D'une image à l'autre, la place de la bête auprès de la personne ne saute pas.
        const sauts = ecarts.slice(1).map((v, i) => Math.abs(v - ecarts[i]));
        temps.sort((a, b) => a - b);
        res.push([n > 10 && Math.max(...sauts) < 0.12, `${avec} en marche : ${n} images, la bête suit sans saut (au plus ${Math.max(...sauts).toFixed(2)} m), ${temps[temps.length >> 1].toFixed(1)} ms par image (page)`]);
      }
      return res;
    });
  },
  async reserves() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m } } = window;
      const p = o.pre;
      const types = ['sacs_grain', 'jarre', 'caisse', 'huche_pain', 'saloir', 'garde_manger', 'casier_vin', 'cellier', 'sechoir_herbes', 'crochets_cheminee', 'ratelier_outils'];
      const e0 = o.vierge;
      const meubles = types.map((type, i) => ({ id: `essai-m${i}`, type, maisonId: null, x: p.x - 4 + (i % 4) * 2.6, y: p.y - 3 + Math.floor(i / 4) * 2.4, angle: 0, modele: 0, graine: 5 }));
      const fumoir = o.exterieur('fumoir', p.x + 6.5, p.y + 1);
      const remplir = (e) => ({ ...e, simulation: { ...e.simulation, stocks: e.simulation.stocks.map((q) => (q.objetId?.startsWith('essai-') ? { ...q, contenu: { [q.objetId === fumoir.id ? 'viande' : 'legumes']: q.objetId === fumoir.id ? 4 : 2 + (Number(q.objetId.slice(7)) % 4) * 2 } } : q)) } });
      const garni = { ...e0, meubles: [...e0.meubles, ...meubles], exterieurs: [...e0.exterieurs, fumoir] };
      const res = [];
      await o.voir(garni, { x: p.x + 1, y: p.y }, 38, 'reserves-eteint');
      res.push([m.recolte.gardes.size === 0 && !m.recolte.pleins.has(fumoir.id), 'éteint : meubles pleins comme avant']);
      const e = remplir(o.ok(sim.activerOutils(o.ok(sim.activerCultures(garni)))));
      await o.voir(e, { x: p.x + 1, y: p.y }, 38, 'reserves');
      await o.voir(e, { x: p.x + 6.5, y: p.y + 1 }, 110, 'fumoir');
      res.push([m.recolte.gardes.size >= 9, `allumé : ${[...m.recolte.gardes].filter(([id]) => id.startsWith('essai-')).map(([id, g]) => `${types[id.slice(7)]} ${g.plein ?? `${g.outils.length} outils`}`).join(', ')} ; fumoir ${m.recolte.pleins.get(fumoir.id)}`]);
      return res;
    });
  },
  async peche() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m } } = window;
      const res = [];
      const p = o.pre;
      const e = o.ok(sim.activerPeche({ ...o.vierge, maisons: [], meubles: [], exterieurs: [], traces: [] }));
      const c = (id, dx, f) => ({ id, x: p.x + dx, y: p.y, depuis: 0, usure: 0, ...f });
      const avec = { ...e, simulation: { ...e.simulation, peche: { ...e.simulation.peche, collets: [c('a', -2, {}), c('b', 0, { prise: { espece: 'lievre', pas: 0 } }), c('c', 2, { detendu: true })] } } };
      await o.voir(o.vierge, p, 110, 'collets-eteint');
      res.push([!m.vie.abords.some((q) => q.pose.sujet.quoi === 'collet'), 'éteint : aucun collet']);
      await o.voir(avec, p, 110, 'collets');
      res.push([m.vie.abords.filter((q) => q.pose.sujet.quoi === 'collet').length === 3, 'trois collets : tendu, pris, détendu']);
      // Une vraie partie de pêche, demandée comme le joueur.
      const lui = e.simulation.personnes[0];
      const { berge } = sim.peche(e);
      const pret = { ...e, simulation: { ...e.simulation, peche: { ...e.simulation.peche, ligne: { usure: 0 } } } };
      const a = sim.actionsSur(pret, { point: berge.eau }).find((q) => q.id === 'pecher');
      if (!a?.demande) return [...res, [false, 'pas de pêche proposée']];
      const parti = o.ok(sim.ordonner(o.joueur(pret, { ...berge.pied }), lui.id, a.demande));
      const la = o.jusqua(parti, (x) => sim.lignesTendues(x).length > 0, 14, 1 / 60);
      if (!la) return [...res, [false, `il ne pêche pas : ${sim.gens(sim.avancer(parti, 0.5))[0].phrase}`]];
      const g = sim.gens(la)[0];
      await o.voir(la, g, 120, 'ligne');
      res.push([m.foule.vus.some((v) => v.id.startsWith('fil/')) && m.passants[0].dessin.pose === 'ferrer', 'son fil va jusqu’à l’eau, et sa pose n’en dessine pas un second']);
      // Un lapin de moins.
      // La scène au repos d'abord : tant qu'elle se refait pour autre chose, le compte se corrigerait par hasard.
      for (let [vue, depuis] = [m.scene, performance.now()], fin = depuis + 60000; performance.now() - depuis < 6000 && performance.now() < fin; await o.attendre(100)) if (m.scene !== vue) [vue, depuis] = [m.scene, performance.now()];
      const groupe = m.scene.animaux[0] ?? { id: 'rien', nombre: 0 };
      const moins = { ...la, simulation: { ...la.simulation, peche: { ...la.simulation.peche, coins: [{ x: 0, y: 0, pas: la.simulation.pas, groupe: groupe.id }] } } };
      if (groupe.nombre) { await o.voir(moins, g, 120); res.push([m.scene.animaux.find((q) => q.id === groupe.id).nombre === groupe.nombre - 1, `groupe de ${groupe.nombre} ${groupe.espece} : un de moins`]); }
      return res;
    });
  },
  async cultures() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m } } = window;
      const p = o.pre;
      const e0 = o.ok(sim.activerCultures(o.vierge));
      const base = { cases: [], phase: 'pousse', croissance: 0.7, herbes: 0, soin: 1, heures: 0, depuis: 0, x: p.x, y: p.y, surface: 9, sol: 1, priorite: 2 };
      const genres = sim.ORDRE_CULTURES;
      const cases = (x, y) => Array.from({ length: 9 }, (_, i) => ({ x: Math.floor(x) + (i % 3), y: Math.floor(y) + Math.floor(i / 3) }));
      const parcelles = genres.map((culture, i) => ({ ...base, id: `essai-p${i}`, culture, cases: cases(p.x - 7 + (i % 4) * 4, p.y - 6 + Math.floor(i / 4) * 4), ...(i % 4 === 1 && { soif: 0.9 }), ...(i % 4 === 2 && { arrose: e0.simulation.pas }) }));
      const e = { ...e0, simulation: { ...e0.simulation, parcelles } };
      const lus = sim.champs(e);
      await o.voir(e, p, 32, 'cultures');
      return [[m.vie.carreaux.length >= 11 && lus.slice(0, 11).every((c, i) => c.espece === genres[i]), `onze cultures : ${lus.slice(0, 11).map((c) => `${c.espece}${c.soif ? ' (soif)' : ''}${c.arrose ? ' (arrosé)' : ''}`).join(', ')}`]];
    });
  },
  async terre() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m, session: s } } = window;
      const res = [];
      const { carte } = m.monde;
      const e0 = o.ok(sim.activerTerrassement(o.vierge));
      const lui = o.pre;
      // Au bord de l'eau la plus proche : un canal qui y rejoint, un fossé sec, un étang, un tracé.
      let b = null;
      for (let y = 20; y < carte.cote - 20; y++) for (let x = 20; x < carte.cote - 20; x++) if (carte.eaux[y * carte.cote + x] && !carte.eaux[y * carte.cote + x - 1] && Array.from({ length: 14 }, (_, k) => k + 1).every((k) => !carte.eaux[y * carte.cote + x - k])) { const d = Math.hypot(x - lui.x, y - lui.y); if (!b || d < b.d) b = { x, y, d }; }
      const pas = e0.simulation.pas;
      const c = (dx, dy, f = {}) => ({ x: b.x + dx, y: b.y + dy, depuis: pas - 30000, ...f });
      const canaux = [...Array.from({ length: 10 }, (_, k) => c(-1 - k, 0)), ...Array.from({ length: 10 }, (_, k) => c(-1 - k, 1)), ...Array.from({ length: 25 }, (_, k) => c(-14 + (k % 5), -2 + Math.floor(k / 5)))];
      const fosses = Array.from({ length: 7 }, (_, k) => c(-8, -2 - k, { depuis: pas - 60 }));
      const remblais = [c(0, 5), c(0, 6), c(1, 5), c(1, 6)].filter((q) => carte.eaux[q.y * carte.cote + q.x]);
      const uniques = [...new Map(canaux.map((q) => [`${q.x},${q.y}`, q])).values()];
      const ou = { x: b.x - 6, y: b.y };
      await o.voir(e0, ou, 40, 'terre-avant');
      const avant = o.empreinte(b.x - 9.8, b.y + 0.5, 0.4);
      const tuiles = [...m.monde.pavage.creusees.values()].filter(Boolean).length;
      const e = { ...e0, simulation: { ...e0.simulation, terrassement: { canaux: uniques, fosses, remblais, projets: [{ id: 'essai-t', genre: 'creuser', fait: 0.3, priorite: 2, cases: [{ x: b.x - 4, y: b.y - 5 }, { x: b.x - 3, y: b.y - 5 }, { x: b.x - 2, y: b.y - 5 }] }], deblais: 0 } } };
      const cote = o.empreinte(b.x - 3, b.y + 10, 1);
      await o.voir(e, ou, 40, 'terre');
      const k = o.ecart(avant, o.empreinte(b.x - 9.8, b.y + 0.5, 0.4));
      res.push([tuiles === 0, 'allumé, rien de creusé : aucune tuile ne change']);
      res.push([k > 0.9, `canal en eau : ${(k * 100).toFixed(0)} % des points changés ; plus loin, ${(o.ecart(cote, o.empreinte(b.x - 3, b.y + 10, 1)) * 100).toFixed(0)} %`]);
      const cles = [...m.monde.pavage.creusees.values()].filter(Boolean).length;
      const no = m.fouille.vue.no; await o.attendre(600);
      res.push([cles > 0 && m.fouille.vue.no === no, `${cles} tuiles portent une clé de creusement, et rien ne se relit au calme`]);
      o.vue(ou.x, ou.y, 3); await o.pret(); await o.attendre(900); await window.photographier('terre-loin');
      return res;
    });
  },
  async montagne() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m, session: s } } = window;
      const res = [];
      const { carte } = m.monde;
      const e0 = o.ok(sim.activerMontagne(o.vierge));
      const roc = window.SOLS.indexOf('montagne');
      const est = (x, y) => carte.sols[y * carte.cote + x] === roc;
      let b = null;
      for (let y = 12; y < carte.cote - 12; y++) for (let x = 12; x < carte.cote - 16; x++) if (!est(x, y) && Array.from({ length: 11 }, (_, k) => k + 1).every((k) => [-4, -2, 0, 2, 4, 5].every((n) => est(x + k, y + n)))) { const d = Math.hypot(x - o.pre.x, y - o.pre.y); if (!b || d < b.d) b = { x, y, d }; }
      if (!b) return [[false, 'pas de montagne']];
      const cr = (forme, l) => l.map(([dx, dy]) => ({ x: b.x + dx, y: b.y + dy, forme }));
      const creusees = [...cr('galerie', [1, 2, 3, 4, 5, 6].map((k) => [k, 0])), ...cr('salle', Array.from({ length: 12 }, (_, i) => [1 + (i % 4), 3 + Math.floor(i / 4)])), ...cr('carriere', Array.from({ length: 12 }, (_, i) => [1 + (i % 4), -4 + Math.floor(i / 4)]))];
      const e = o.joueur({ ...e0, simulation: { ...e0.simulation, montagne: { ...e0.simulation.montagne, creusees: [...e0.simulation.montagne.creusees, ...creusees] } } }, { x: b.x - 2, y: b.y + 0.5 });
      const vue = sim.roche(e);
      const lit = { id: 'essai-lit', type: 'lit_planches', maisonId: null, x: b.x + 3, y: b.y + 4.5, angle: 0, modele: 0, graine: 3 };
      const meuble = { ...e, meubles: [...e.meubles, lit] };
      const ou = { x: b.x + 2, y: b.y };
      await o.voir(e0, ou, 40, 'montagne-avant');
      await o.voir(meuble, ou, 40, 'montagne-fermee');
      res.push([!m.scene.collages.some((q) => q.zone.x0 < lit.x && q.zone.x1 > lit.x && q.zone.y0 < lit.y && q.zone.y1 > lit.y && q.zone.x1 - q.zone.x0 < 4) && !m.fouille.vue.ouvert, `montagne fermée : ${vue.bouches.length} bouches, le lit caché`]);
      const dedans = o.joueur(meuble, { x: b.x + 4.5, y: b.y + 0.5 });
      await o.voir(dedans, ou, 40, 'montagne-ouverte');
      res.push([m.fouille.vue.ouvert && m.foule.vus.length === 1, 'le joueur dans la galerie : la montagne s’ouvre, on le voit']);
      return res;
    });
  },
  async charge() {
    // Tout allumé, au milieu du village, pendant que la charrette roule ; puis le même village, éteint.
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m, session: s } } = window;
      const nu = { ...o.depart, carte: o.vierge.carte, simulation: { ...o.vierge.simulation, chantiers: [], faits: undefined, batis: undefined } };
      const [lui] = nu.simulation.personnes;
      const reglages = ['activerAttelage', 'activerCultures', 'activerPeche', 'activerUsure', 'activerTerrassement', 'activerOutils', 'activerMontagne'];
      const tout = reglages.reduce((e, n) => { const q = sim[n](e); return q.ok === undefined ? q : o.ok(q); }, nu);
      const pas = tout.simulation.pas;
      const x0 = Math.floor(lui.x); const y0 = Math.floor(lui.y);
      const garni = { ...tout, simulation: { ...tout.simulation,
        attelage: { ...tout.simulation.attelage, charrettes: [{ id: 'charrette-1', x: lui.x - 4.5, y: lui.y, angle: 0 }], betes: [{ ...tout.simulation.attelage.betes[0], meneur: lui.id, x: lui.x - 1.62, y: lui.y, angle: 0 }, { ...tout.simulation.attelage.betes[0], id: 'bete-essai', espece: 'cheval', x: lui.x + 3, y: lui.y + 5, piquet: { x: lui.x + 3, y: lui.y + 5 } }] },
        terrassement: { canaux: Array.from({ length: 60 }, (_, k) => ({ x: x0 - 10 + (k % 20), y: y0 - 6 + Math.floor(k / 20), depuis: pas - 40000 })), fosses: [], remblais: [], projets: [], deblais: 0 },
        peche: { ...tout.simulation.peche, collets: [0, 1, 2].map((k) => ({ id: `c${k}`, x: lui.x - 4 + 3 * k, y: lui.y + 3, depuis: 0, usure: 0 })) } } };
      const mesurer = async (e, f, nom) => {
        await o.voir(o.joueur(e, { x: lui.x, y: lui.y, chemin: [{ x: lui.x + 30, y: lui.y }], porte: { bois: 30, pierre: 10 }, ...f }), lui, 40, nom ?? (f.mene ? 'charge-allume' : 'charge-eteint'));
        s.partie.reglerVitesse(1);
        const temps = []; const trains = []; const rendre = m.rendre.bind(m); const ecarts = [];
        let [peints, peinture] = [0, 0]; const peindre = Object.getPrototypeOf(m.foule).peindre.bind(m.foule); m.foule.peindre = (...a) => { const t = performance.now(); peindre(...a); peinture += performance.now() - t; peints++; }; let avant = performance.now();
        m.rendre = (...a) => { const t = performance.now(); rendre(...a); const fin = performance.now(); temps.push(fin - t); trains.push(m.foule.vus.filter((v) => v.id.startsWith('roues/')).length); ecarts.push(t - avant); avant = t; };
        await o.attendre(6000);
        // Les attitudes du premier tour de roue sont peintes : ce qui suit est l'allure de croisière.
        const debut = temps.length; [peints, peinture] = [0, 0]; const roulent = []; let ensemble = 0; for (let i = 0; i < 25; i++) { await o.attendre(200); ensemble = Math.max(ensemble, m.foule.vus.filter((v) => v.figure).length); roulent.push(m.foule.vus.filter((v) => v.id.startsWith('roues/')).length); }
        delete m.foule.peindre;
        delete m.rendre;
        s.partie.reglerVitesse(0);
        const tri = (l) => l.slice().sort((a, b) => a - b); const [a, b] = [tri(temps.slice(debut)), tri(ecarts.slice(debut))]; const premier = tri(temps.slice(3, debut));
        // Les images où trois charrettes roulent ensemble : elles sortent du cadre plus ou moins tôt, selon leur route et l'allure de la machine.
        const aTrois = temps.slice(debut).filter((_, i) => trains[debut + i] >= 3);
        return { aTrois: { n: aTrois.length, moyen: aTrois.reduce((x, y) => x + y, 0) / aTrois.length }, roulent: roulent.reduce((x, y) => x + y, 0) / roulent.length, peints: peints / 5, peinture: peinture / 5, premier: premier.reduce((x, y) => x + y, 0) / premier.length, n: temps.length, moyen: a.reduce((x, y) => x + y, 0) / a.length, median: a[a.length >> 1], p95: a[Math.floor(a.length * 0.95)], ecart: b[b.length >> 1], figures: m.foule.vus.filter((v) => v.figure).length, ensemble };
      };
      const dire = (q) => `${q.moyen.toFixed(1)} ms en moyenne (${q.premier.toFixed(1)} au départ), ${q.median.toFixed(1)} médian, ${q.p95.toFixed(1)} au 95e, une image toutes les ${q.ecart.toFixed(0)} ms, ${q.figures} figures (${q.ensemble} au plus ensemble), ${q.roulent.toFixed(1)} charrettes en marche ; attitudes : ${q.peints.toFixed(0)} cases et ${q.peinture.toFixed(0)} ms par seconde`;
      const a = await mesurer(nu, {});
      const b = await mesurer(garni, { mene: { bete: garni.simulation.attelage.betes[0].id, avec: 'charrette', charrette: 'charrette-1' } });
      // Trois convois à la fois, chacun son meneur, sa bête et son chargement.
      const type = garni.simulation.personnes[0];
      const trois = { ...garni, simulation: { ...garni.simulation,
        personnes: [garni.simulation.personnes[0], ...[1, 2].map((k) => ({ ...type, id: `essai-meneur-${k}`, nom: `Meneur ${k}`, x: lui.x, y: lui.y + 4 * k, chemin: [{ x: lui.x + 30, y: lui.y + 4 * k }], ordres: [], porte: k === 1 ? { paille: 20, planches: 8 } : { pierre: 18 }, besoins: { faim: 0, froid: 0, sommeil: 0, repos: 0 }, activite: { genre: 'oisif', etape: 'faire' }, mene: { bete: `essai-bete-${k}`, avec: 'charrette', charrette: `essai-char-${k}` } }))],
        attelage: { ...garni.simulation.attelage, charrettes: [...garni.simulation.attelage.charrettes, ...[1, 2].map((k) => ({ id: `essai-char-${k}`, x: lui.x - 4.5, y: lui.y + 4 * k, angle: 0 }))], betes: [...garni.simulation.attelage.betes, ...[1, 2].map((k) => ({ ...garni.simulation.attelage.betes[0], id: `essai-bete-${k}`, espece: k === 1 ? 'cheval' : 'ane', meneur: `essai-meneur-${k}`, x: lui.x - 1.62, y: lui.y + 4 * k, angle: 0 }))] } } };
      const t = await mesurer(trois, { mene: { bete: garni.simulation.attelage.betes[0].id, avec: 'charrette', charrette: 'charrette-1' } }, 'charge-trois');
      return [[t.aTrois.n >= 10 && t.aTrois.moyen < 33 && t.moyen < 33, `trois charrettes : ${t.aTrois.moyen.toFixed(1)} ms par image où les trois roulent (${t.aTrois.n} images) ; ${dire(t)}`], [a.figures === 0, `village éteint : ${dire(a)}`], [b.ensemble >= 4 && b.moyen < 33, `village tout allumé : ${dire(b)}`]];
    });
  },
  async usure() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m } } = window;
      const res = [];
      const p = o.pre;
      const cloture = (type, y) => ({ id: `essai-${type}`, type, modele: 0, graine: 3, ferme: false, trace: [{ x: p.x - 4, y }, { x: p.x + 4, y }] });
      const neuve = { ...o.vierge, exterieurs: [...o.vierge.exterieurs, o.exterieur('epouvantail', p.x, p.y + 3)], traces: [...o.vierge.traces, cloture('cloture_piquets', p.y - 2.5), cloture('cloture_tressee', p.y + 0.8)] };
      const e = o.ok(sim.activerUsure(neuve));
      const u = e.simulation.usure;
      await o.voir(neuve, p, 44, 'usure-eteint');
      const avant = o.empreinte(p.x - 2, p.y - 2.5, 1);
      res.push([!m.vie.clotures.size && !m.vie.couches.size, 'éteint : clôtures droites, épouvantail debout']);
      const vieux = { ...e, simulation: { ...e.simulation, usure: { ...u, clotures: [{ id: 'essai-cloture_piquets', etat: 0.1 }, { id: 'essai-cloture_tressee', etat: 0.35 }],
        degats: [{ id: 'd1', genre: 'cloture', type: 'cloture_piquets', a: { x: p.x - 3, y: p.y - 2.5 }, b: { x: p.x, y: p.y - 2.5 }, depuis: 0 }, { id: 'd2', genre: 'epouvantail', objetId: `essai-epouvantail-${p.x}`, a: { x: p.x, y: p.y + 3 }, b: { x: p.x, y: p.y + 3 }, depuis: 0 }] } } };
      await o.voir(vieux, p, 44, 'usure');
      res.push([m.vie.clotures.size === 2 && m.vie.couches.size === 1 && o.ecart(avant, o.empreinte(p.x - 2, p.y - 2.5, 1)) > 0.05, 'clôtures vieillies, un bout couché, épouvantail renversé']);
      const maison = e.maisons.find((h) => ['chaume', 'bardeaux'].includes(h.toit)) ?? e.maisons[0];
      const chaume = { ...e, maisons: e.maisons.map((h) => (h === maison ? { ...h, toit: 'chaume' } : h)) };
      const feu = { maisonId: maison.id, x: maison.x, y: maison.y, depuis: e.simulation.pas - 20, minutes: 60, prevu: 0 };
      const avec = (toit, f) => ({ ...chaume, simulation: { ...chaume.simulation, usure: { ...u, toits: [{ id: maison.id, pieces: maison.pieces.map((q) => q.id), type: 'chaume', etat: 1, trous: 0, ...toit }], ...(f && { feu: { ...feu, ...f } }) } } });
      await o.voir(avec({ etat: 0.1, trous: 2 }), maison, 44, 'toit-troue');
      res.push([m.vie.toits.get(maison.id)?.palier === 'troue', `toit troué : ${JSON.stringify(m.vie.toits.get(maison.id))}`]);
      await o.voir(avec({}), maison, 44, 'toit-refait');
      res.push([m.vie.toits.get(maison.id)?.frais === 1, `refait : ${JSON.stringify(m.vie.toits.get(maison.id))}`]);
      await o.voir(avec({ etat: 0.7, brule: true }, {}), maison, 44, 'toit-feu');
      // Ses douze images arrivent l'une après l'autre.
      const depuis = performance.now();
      while (performance.now() - depuis < 20000 && !m.scene.collages.some((c) => c.film && c.acteur.pose.sujet.genre === 'feu_toit')) await o.attendre(100);
      res.push([m.vie.feu?.force > 0 && m.scene.collages.some((c) => c.film && c.acteur.pose.sujet.genre === 'feu_toit') && m.scene.acteurs.some((a) => a.pose.sujet.genre === 'feu_toit'), `feu : force ${m.vie.feu?.force}, ${m.scene.collages.filter((c) => c.film).length} choses animées après ${((performance.now() - depuis) / 1000).toFixed(1)} s`]);
      await o.voir(avec({ etat: 0.7, brule: true }, { minutes: 10 }), maison, 44, 'toit-eteint');
      res.push([m.vie.feu?.force === 0, 'éteint : la tache noire et un filet de fumée']);
      return res;
    });
  },
  async tempete() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m, session: s } } = window;
      const res = [];
      const allume = o.ok(sim.activerUsure(o.vierge));
      const e = { ...allume, simulation: { ...allume.simulation, usure: { ...allume.simulation.usure, depuis: -1e6 } } };
      const moyenne = () => { const d = o.lire(); let t = 0; for (let i = 0; i < d.length; i += 404) t += d[i] + d[i + 1] + d[i + 2]; return t / (d.length / 404) / 3; };
      const mesurer = async () => { const temps = []; const rendre = m.rendre.bind(m); m.rendre = (...a) => { const t = performance.now(); rendre(...a); temps.push(performance.now() - t); }; const blocs = m.peints; await o.attendre(3000); delete m.rendre; temps.sort((a, b) => a - b); return `${temps.length} passages en 3 s, ${(temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1)} ms en moyenne, ${temps[Math.floor(temps.length * 0.95)].toFixed(1)} au 95e`; };
      const p = o.pre;
      // Le premier jour de tempête que les règles donnent à ce pays, vers le plus fort.
      let jour = null;
      for (let j = 0; j < 400 && jour === null; j++) { const q = sim.tempete({ ...e, horloge: { ...e.horloge, jour: j, heure: 18 } }); if (q?.phase === 'en_cours') jour = j; }
      if (jour === null) return [[false, 'pas de tempête trouvée']];
      const e2 = { ...e, horloge: { ...e.horloge, jour, heure: 18, vitesse: 0 } };
      const nue = { ...e2, simulation: { ...e2.simulation, usure: undefined } };
      const aller = async (x, nom) => { s.partie.remplacer(x); s.partie.reglerHeure(18); o.vue(p.x, p.y, 40); await o.pret(); await o.attendre(2500); if (nom) await window.photographier(nom); };
      await aller(nue, 'tempete-sans');
      const clair = moyenne(); const a = await mesurer();
      await aller(e2);
      res.push([m.ciel.force === 0 && Math.abs(moyenne() - clair) < 2, `sans la météo, rien ne se voit : clarté ${clair.toFixed(0)} puis ${moyenne().toFixed(0)}`]);
      m.ciel.regule = false;
      await aller({ ...e2, simulation: { ...e2.simulation, meteo: { depuis: -1e6 } } }, 'tempete');
      const sombre = moyenne(); const b = await mesurer();
      res.push([m.ciel.force > 0.5 && sombre < clair * 0.92, `jour ${jour}, 18 h : force ${m.ciel.force}, clarté ${clair.toFixed(0)} puis ${sombre.toFixed(0)}`]);
      res.push([true, `coût sans tempête : ${a} ; avec : ${b}`]);
      // Le même pays sans météo : avec elle, un simple ciel de nuages aurait déjà sa force.
      const { meteo: _meteo, ...calme } = o.depart.simulation;
      s.partie.remplacer({ ...o.depart, simulation: calme });
      await o.pret();
      await o.attendre(2500);
      res.push([m.ciel.force === 0, 'la tempête finie, plus rien']);
      return res;
    });
  },
  async secours() {
    const b = await ouvrir(true);
    await b.exposeFunction('photographier', (nom) => photo(b, nom));
    await preparer(b);
    const res = await b.evaluate(async () => {
      const { sim, o } = window;
      const p = o.pre;
      const e = o.ok(sim.activerTerrassement(o.ok(sim.activerAttelage(o.arrive))));
      const lui = e.simulation.personnes[0];
      const pas = e.simulation.pas;
      const plein = o.joueur({ ...e, exterieurs: e.exterieurs.filter((q) => q.id !== e.simulation.caravane.objetId), simulation: { ...e.simulation,
        terrassement: { canaux: Array.from({ length: 24 }, (_, k) => ({ x: Math.floor(p.x) - 6 + (k % 12), y: Math.floor(p.y) + 4 + Math.floor(k / 12), depuis: pas - 40000 })), fosses: [], remblais: [], projets: [], deblais: 0 },
        attelage: { ...e.simulation.attelage, charrettes: [{ id: 'charrette-1', x: p.x - 4.5, y: p.y, angle: 0 }], betes: [{ ...e.simulation.attelage.betes[0], meneur: lui.id, x: p.x - 1.62, y: p.y, angle: 0 }] } } }, { x: p.x, y: p.y, chemin: [{ x: p.x + 9, y: p.y }], mene: { bete: e.simulation.attelage.betes[0].id, avec: 'charrette', charrette: 'charrette-1' }, porte: { bois: 30 } });
      await o.voir(plein, { x: p.x - 1, y: p.y + 1 }, 40, 'secours');
      return [[window.jeu.moteur.diagnostic().mode === 'secours', 'sans WebGL 2 : charrette et canal dessinés']];
    });
    await b.close();
    return res;
  },
  async memoire() {
    // Gros plan sur un écran dense, tout allumé : ce que l'écran demande tient-il en mémoire sans se refaire sans fin ?
    // Sur GitHub, sans carte graphique, une image de plus refaite ici ou là dit la machine : le seuil s'écrit sans faire échouer, sauf dérive franche.
    return page.evaluate(async (surGitHub) => {
      const { sim, o, jeu: { moteur: m, session: s } } = window;
      const tout = ['activerAttelage', 'activerCultures', 'activerPeche', 'activerUsure', 'activerTerrassement', 'activerOutils', 'activerMontagne'].reduce((e, n) => { const q = sim[n](e); return q.ok === undefined ? q : o.ok(q); }, o.vierge);
      const h = tout.maisons[0];
      const res = [];
      const suivre = () => {
        const vus = new Map(); let ms = 0; const temps = []; let flous = 0; let n = 0;
        const [ranger, rendre] = [Object.getPrototypeOf(m).ranger.bind(m), Object.getPrototypeOf(m).rendre.bind(m)];
        m.ranger = (l, t) => { vus.set(l.cle, (vus.get(l.cle) ?? 0) + 1); ms += l.ms; return ranger(l, t); };
        m.rendre = (...a) => { const t = performance.now(); rendre(...a); temps.push(performance.now() - t); n++; const z = m.zone; if (m.scene?.sol.some((q) => !q.exacte && q.r.x0 < z.x1 && q.r.x1 > z.x0 && q.r.y0 < z.y1 && q.r.y1 > z.y0)) flous++; };
        return () => { delete m.ranger; delete m.rendre; temps.sort((a, b) => a - b); return { livrees: [...vus.values()].reduce((a, b) => a + b, 0), refaites: [...vus.values()].reduce((a, b) => a + b - 1, 0), ms, moyen: temps.reduce((a, b) => a + b, 0) / Math.max(1, temps.length), p95: temps[Math.floor(temps.length * 0.95)] ?? 0, flous, n }; };
      };
      const dire = (q, d) => `${(q.livrees / d).toFixed(1)} images fabriquées par seconde dont ${(q.refaites / d).toFixed(1)} refaites (${(q.ms / d).toFixed(0)} ms d'ouvrier), page ${q.moyen.toFixed(1)} ms par image, ${q.p95.toFixed(1)} au 95e, mémoire ${(m.images.poids / 1e6).toFixed(0)} Mo sur ${(m.images.plafond / 1e6).toFixed(0)}`;
      for (const [nom, ech] of [['gros plan', 44], ['vue moyenne', 20], ['vue large', 9]]) {
        await o.voir(tout, h, ech, `memoire-${ech}`); await o.attendre(6000);
        const fin = suivre(); await o.attendre(8000); const q = fin();
        const tenu = q.refaites / 8 < 0.5;
        res.push([tenu || (surGitHub && q.refaites / 8 < 2), `${tenu ? '' : 'AU-DELÀ DU SEUIL (0,5 refaite par seconde) : '}${nom}, ${ech} px/m : ${dire(q, 8)}`]);
      }
      // Le doigt pousse la carte de vingt mètres, puis s'arrête.
      await o.voir(tout, h, 44); await o.attendre(4000);
      const fin = suivre(); const de = performance.now();
      for (let k = 0; k < 1;) { k = Math.min(1, (performance.now() - de) / 5000); o.vue(h.x + 20 * k, h.y, 44); await new Promise(requestAnimationFrame); }
      const arret = performance.now(); const vuNet = () => { const z = m.zone; return !m.manque && !m.enCoulisse && m.scene.sol.every((q) => q.exacte || q.r.x0 >= z.x1 || q.r.x1 <= z.x0 || q.r.y0 >= z.y1 || q.r.y1 <= z.y0); };
      while (performance.now() - arret < 15000 && !vuNet()) await o.attendre(30);
      const net = performance.now() - arret; const g = fin();
      res.push([true, `glissement de 20 m : sol encore grossier sur ${g.flous} images de ${g.n}, l’écran net ${(net / 1000).toFixed(1)} s après l'arrêt ; ${dire(g, (performance.now() - de) / 1000)}`]);
      await window.photographier('memoire-glisse');
      return res;
    }, !!process.env.CI);
  },
  async divers() {
    return page.evaluate(async () => {
      const { sim, o, jeu: { moteur: m } } = window;
      const res = [];
      const p = o.pre;
      // Dort par terre : ce que `gens` doit rendre dès que les règles donnent la pose.
      const lire = m.lireGens;
      const [g] = sim.gens(o.vierge);
      const dort = { ...g, x: p.x, y: p.y, lieu: 'dehors', dessin: { ...g.dessin, x: p.x, y: p.y, pose: 'dormir', phase: 0.2 } };
      m.lireGens = () => [dort];
      await o.voir(o.vierge, p, 130, 'dort-par-terre');
      res.push([m.foule.vus[0]?.hauts?.length === 3, 'par terre : couché, ombre rase']);
      // Ses outils disent leur matière.
      m.lireGens = () => ['bois', 'fer', 'acier'].map((q, i) => ({ ...g, id: `o${i}`, x: p.x - 2 + 2 * i, y: p.y, lieu: 'dehors', dessin: { ...g.dessin, pose: 'bucheronner', phase: 0.1, qualiteOutil: q } }));
      await o.voir(o.vierge, p, 100, 'outils');
      res.push([m.foule.vus.length === 3, 'trois haches : bois, fer, acier']);
      m.lireGens = () => [{ ...g, id: 'marchand', x: p.x - 1, y: p.y + 1.6, lieu: 'dehors', halteReduite: { ...p }, dessin: { ...g.dessin, pose: 'tenir_etal' } }];
      await o.voir(o.vierge, p, 70, 'halte-reduite');
      res.push([m.haltes[0]?.reduite && m.pilleurs(o.vierge).every((b) => !b.cle.includes('marchand')), 'halte réduite : la toile sans charrette ni âne']);
      m.lireGens = lire;
      return res;
    });
  },
};
for (const [nom, scene] of Object.entries(scenes)) {
  if (seules && !seules.includes(nom)) continue;
  const n = erreurs.length;
  try {
    for (const [bon, texte, detail] of await scene()) { dire(!!bon, `${nom} : ${texte}`); if (!bon && detail) console.log(detail.slice(0, 1500)); }
  } catch (e) { dire(false, `${nom} : ${String(e).slice(0, 500)}`); }
  dire(erreurs.length === n, `${nom} : ${erreurs.length - n} erreur(s) ${erreurs.slice(n, n + 2).join(' / ').slice(0, 300)}`);
}
await navigateur.close();
await serveur.close?.();
console.log(fautes ? `${fautes} faute(s)` : 'Tout est là.');
process.exit(fautes ? 1 : 0);
