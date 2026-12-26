/**
 * Récolter et stocker, dans le vrai jeu (pays d'essai) : un arbre entaillé, couché, débité, sa souche et son tas ; la charge que
 * l'on porte ; des réserves qui se remplissent ; l'hiver ; la nuit.
 *   node src/jeu/banc/essai-recolte.mjs [dossier d'une page déjà construite] [captures] [ralentissement, 1 par défaut]
 * Vérifie que rien ne disparaît d'une étape à l'autre, qu'on ne repeint que la place de ce qui change, et mesure la fluidité.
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
  dossier = mkdtempSync(join(tmpdir(), 'essai-recolte-'));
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
const photo = async (nom) => { if (captures) await page.screenshot({ path: join(captures, `recolte-${nom}.png`) }); };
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

// Un arbre, du premier coup de hache à la souche.
const arbre = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  s.partie.reglerVitesse(0);
  s.partie.reglerHeure(10.5);
  const p = window.o.ici();
  window.o.vue(p.x, p.y, 17);
  await window.o.pret();
  const l = window.o.arbres();
  window.arbre = l[0];
  window.autres = l.slice(1, 3);
  const a = l[0];
  window.o.poser(a.x - 1.1, a.y + 0.5);
  window.o.vue(a.x + 1, a.y, 36);
  await window.o.pret();
  return { type: a.type, n: l.length };
});
console.log(`arbre : ${arbre.type}, parmi ${arbre.n}`);
await photo('0-debout');
for (const [nom, fait] of [['designe', 0], ['entaille-1', 0.1], ['entaille-2', 0.4], ['couche', 0.52], ['ebranche', 0.68], ['debite', 0.9]]) {
  const r = await page.evaluate(async (fait) => { const r = await window.o.guetter(window.arbre, 1600, () => window.o.tache(window.arbre, fait)); await window.o.pret(); return r; }, fait);
  await photo(`1-${nom}`);
  dire(!r.vides && !r.doubles && r.surface < 60, `${nom} : ${r.scenes} scènes, ${r.vides} sans l'arbre, ${r.doubles} en double ; ${r.blocs} blocs retouchés (${r.surface} en surface) ; image la plus longue ${r.pire} ms, médiane ${r.median}`);
}
const fin = await page.evaluate(async () => { const r = await window.o.guetter(window.arbre, 1600, () => window.o.finir(window.arbre)); await window.o.pret(); return r; });
await photo('2-souche-et-tas');
dire(!fin.vides && !fin.doubles, `fini : ${fin.scenes} scènes, ${fin.vides} sans rien à sa place ; ${fin.blocs} blocs retouchés (${fin.surface}) ; image la plus longue ${fin.pire} ms`);

// De haut (forêt en atlas), puis hors de l'écran : au retour, aucun bloc périmé.
const haut = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const [b] = window.autres;
  window.o.vue(b.x, b.y, 11);
  await window.o.pret();
  const r = await window.o.guetter(b, 1600, () => window.o.tache(b, 0.6));
  await window.o.pret();
  s.camera.vue.cx = b.x + 45;
  await window.o.pret();
  window.o.finir(b);
  await window.o.pret();
  s.camera.vue.cx = b.x;
  await window.o.pret();
  const { rendre } = m;
  m.rendre = (e, c, a) => rendre.call(m, e, c, a, 1.3);
  // Les bêtes vivent sans attendre l'heure : figées, tout le reste doit être égal.
  m.monde.animaux.avancer = () => [];
  m.options.finesseAuto = false;
  await window.o.attendre(600);
  const a = window.o.lire();
  for (const q of m.jeu.blocs.values()) q.sale = { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 };
  m.aRefaire = true;
  await window.o.attendre(3000);
  const z = window.o.lire();
  m.rendre = rendre;
  delete m.monde.animaux.avancer;
  m.options.finesseAuto = true;
  let faux = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - z[i]) + Math.abs(a[i + 1] - z[i + 1]) + Math.abs(a[i + 2] - z[i + 2]) > 60) faux++;
  return { ...r, faux };
});
await photo('3-de-haut');
dire(!haut.vides && !haut.doubles && haut.faux < 60, `de haut : ${haut.vides} trous, ${haut.blocs} blocs retouchés, image la plus longue ${haut.pire} ms ; après un aller-retour, ${haut.faux} pixels périmés`);

await page.exposeFunction('photographier', photo);
// Pour de vrai : il abat le troisième arbre.
const vrai = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  const [, c] = window.autres;
  window.o.poser(c.x - 1.2, c.y + 0.4);
  window.o.vue(c.x, c.y, 24);
  await window.o.pret();
  s.partie.reglerVitesse(1);
  // Le temps que tout ce qui se prépare d'avance soit fini.
  await window.o.attendre(9000);
  const repos = await window.o.mesurer(4000);
  // Sans champ ni chantier : semer et monter une maison passent avant un arbre.
  window.o.vivre((e) => ({ ...e, exterieurs: e.exterieurs.filter((x) => x.type !== 'potager') }));
  window.o.sim((q) => ({ parcelles: [], chantiers: [], stocks: q.stocks.filter((x) => !x.id.startsWith('tas-')), personnes: q.personnes.map((h, i) => (i ? h : { ...h, porte: {}, activite: { genre: 'oisif', etape: 'faire', fin: 0 }, ordres: [{ id: 'essai-ordre', donnePar: h.id, transmis: true, genre: 'travailler', cle: 't:vrai' }] })), taches: [{ id: 'vrai', genre: 'abattre', priorite: 3, sauvageId: c.id, x: c.x, y: c.y, rayon: 0.4, heures: 2.4, fait: 0.05, produit: { bois: 4 } }] }));
  await window.o.attendre(2500);
  const poses = new Set();
  const travail = await window.o.mesurer(12000, () => poses.add(s.partie.etat.simulation.personnes[0].activite.genre));
  await window.photographier('4-au-travail');
  const glisse = await window.o.mesurer(5000, (t) => { s.camera.vue.cx = c.x + Math.sin(t * 1.6) * 5; s.camera.vue.cy = c.y + Math.sin(t * 1.1) * 6; });
  window.o.vue(c.x, c.y, 24);
  const fini = () => !s.partie.etat.simulation.taches.some((x) => x.id === 'vrai');
  // Les mesures sont faites : le reste de l'ouvrage à toute allure, il peut être interrompu par un besoin.
  s.partie.reglerVitesse(3);
  for (const t = performance.now(); performance.now() - t < 120000 && !fini();) await window.o.attendre(100);
  s.partie.reglerVitesse(1);
  return { repos, travail, glisse, poses: [...poses], fini: fini(), ou: fini() ? '' : JSON.stringify([s.partie.etat.horloge, s.partie.etat.simulation.taches.find((x) => x.id === 'vrai'), s.partie.etat.simulation.personnes[0]]) };
});
for (const [nom, v] of [['au repos', vrai.repos], ['pendant l’abattage, vue fixe', vrai.travail], ['pendant l’abattage, glissement', vrai.glisse]]) console.log(`  ${nom} : ${v.ips.toFixed(1)} images/s, 95 % sous ${v.p95.toFixed(0)} ms, moteur ${v.js.toFixed(1)} ms, ${v.dessinees.toFixed(0)} dessinées/s, ${v.blocs.toFixed(1)} blocs/s`);
dire(vrai.fini && vrai.poses.includes('travailler'), `il abat pour de vrai : ${vrai.poses.join(', ')} ; ${vrai.fini ? 'arbre débité' : 'pas fini'}`);
await photo('4-pour-de-vrai');

// Ce qu'on peut ramasser : branches, pierres et baies, là puis parties ; et ce que cela coûte dans un bois.
const bois = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  const d = e.carte.decouvert;
  s.partie.remplacer({ ...e, carte: { ...e.carte, decouvert: { ...d, lignes: d.lignes.map(() => [0, d.largeur]) } }, horloge: { ...e.horloge, jour: 14, heure: 11, vitesse: 0 } });
  window.o.vue(m.monde.cote / 2, m.monde.cote / 2, 12);
  await window.o.pret(25000);
  // Le coin le plus boisé des environs, avec un rocher ou un buisson.
  const tous = [...m.monde.foret.blocs.values()].flatMap((b) => b.liste);
  const note = (a) => tous.filter((q) => Math.abs(q.x - a.x) < 6 && Math.abs(q.y - a.y) < 11).length;
  const c = tous.filter((a) => a.sorte !== 'arbre').map((a) => ({ a, n: note(a) })).sort((p, q) => q.n - p.n)[0].a;
  window.o.vue(c.x, c.y, 34);
  await window.o.pret(25000);
  const compter = () => m.scene.acteurs.filter((a) => a.pose.id.startsWith('x:')).length;
  const mesurer = async () => {
    const { monter } = m;
    const temps = [];
    m.monter = function (...a) { const t = performance.now(); monter.apply(m, a); temps.push(performance.now() - t); };
    const v = await window.o.mesurer(4000, (t) => { s.camera.vue.cx = c.x + Math.sin(t * 1.6) * 6; s.camera.vue.cy = c.y + Math.sin(t * 1.1) * 8; });
    m.monter = monter;
    window.o.vue(c.x, c.y, 34);
    await window.o.pret(25000);
    temps.sort((a, b) => a - b);
    return { ips: v.ips, js: v.js, monter: temps[Math.floor(temps.length / 2)] ?? 0 };
  };
  const res = { sans: [], avec: [], nombre: compter(), arbres: tous.length };
  for (let i = 0; i < 3; i++) {
    window.o.sim(() => ({ seulement: 'deplacements' }));
    m.aRefaire = true;
    await window.o.pret(25000);
    res.sans.push(await mesurer());
    window.o.sim(() => ({ seulement: 'recolte' }));
    m.aRefaire = true;
    await window.o.pret(25000);
    res.avec.push(await mesurer());
  }
  window.coin = c;
  return res;
});
await photo('9-a-ramasser');
const moy = (l, k) => l.reduce((s, v) => s + v[k], 0) / l.length;
for (const k of ['sans', 'avec']) console.log(`  bois, glissement ${k} branches et pierres : ${moy(bois[k], 'ips').toFixed(1)} images/s, moteur ${moy(bois[k], 'js').toFixed(1)} ms, scène montée en ${moy(bois[k], 'monter').toFixed(1)} ms`);
dire(bois.nombre > 10 && moy(bois.avec, 'ips') > 0.85 * moy(bois.sans, 'ips'), `${bois.nombre} endroits où ramasser autour de l'écran`);
const pris = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const c = window.coin;
  const sorte = { arbre: 'bois', rocher: 'pierre', buisson: 'fruits' };
  const pres = [...m.monde.foret.blocs.values()].flatMap((b) => b.liste).filter((q) => Math.abs(q.x - c.x) < 5 && Math.abs(q.y - c.y) < 9);
  const pieces = () => m.scene.acteurs.filter((a) => pres.some((q) => a.pose.id === `x:${q.id}`)).reduce((n, a) => n + a.pose.sujet.part, 0);
  const avant = pieces();
  const mettre = (part) => window.o.sim((q) => ({ ramasses: pres.map((a, i) => ({ id: `r${i}`, ressource: sorte[a.sorte], sauvageId: a.id, x: a.x, y: a.y + 1, pris: part, depuis: q.pas })) }));
  mettre(2);
  await window.o.pret();
  const entame = pieces();
  await window.photographier('9-a-moitie');
  mettre(4);
  await window.o.pret();
  const vide = pieces();
  await window.photographier('9-ramasse');
  window.o.sim((q) => ({ ramasses: q.ramasses.map((r) => ({ ...r, depuis: q.pas - 9 * 1440 })) }));
  await window.o.pret();
  return { avant, entame, vide, apres: pieces() };
});
dire(pris.avant > pris.entame && pris.entame > pris.vide && pris.vide === 0 && pris.apres === pris.avant, `à ramasser : ${pris.avant} pièces, ${pris.entame} après un passage, ${pris.vide} une fois vide, ${pris.apres} quelques jours plus tard`);

// La charge dans les bras.
await heure(11);
for (const [nom, porte] of [['bois', { bois: 6 }], ['pierre', { pierre: 4 }], ['panier', { fruits: 5 }]]) {
  await page.evaluate(async (porte) => {
    const { session: s } = window.jeu;
    const p = window.o.ici();
    s.partie.reglerVitesse(1);
    window.o.sim((q) => ({ taches: [], personnes: q.personnes.map((h, i) => (i ? h : { ...h, porte })) }));
    s.promeneur.aller({ x: p.x + 7, y: p.y + 1 });
    await window.o.attendre(900);
    s.partie.reglerVitesse(0);
    window.o.sim((q) => ({ personnes: q.personnes.map((h, i) => (i ? h : { ...h, porte })) }));
    const i = window.o.ici();
    window.o.vue(i.x, i.y, 60);
    await window.o.pret();
  }, porte);
  await photo(`5-porte-${nom}`);
}

// Des réserves qui se remplissent.
const la = await page.evaluate(async () => {
  const { x, y } = window.o.ici();
  window.o.sim((q) => ({ personnes: q.personnes.map((h, i) => (i ? h : { ...h, porte: {} })) }));
  // Comme une partie d'avant les chantiers : ce qui est posé est déjà bâti.
  window.o.vivre((e) => ({ ...e, simulation: { ...e.simulation, chantiers: [], faits: undefined, batis: undefined }, exterieurs: [...e.exterieurs, ...['bucher', 'tas_pierres', 'tas_sable', 'meule_foin'].map((type, k) => ({ id: `essai-${type}`, type, modele: 0, graine: 5, x: x + 9.5 + (k % 2) * 3.4, y: y - 2 + Math.floor(k / 2) * 3.4, angle: 0, echelle: 1 }))] }));
  window.o.vue(x + 11, y, 40);
  await window.o.pret();
  return { x, y };
});
const cles = new Set();
for (const n of [0, 5, 20, 40]) {
  const r = await page.evaluate(async ([n, p]) => {
    const { moteur: m } = window.jeu;
    const contenus = { bucher: { bois: n }, tas_pierres: { pierre: n }, tas_sable: { sable: n }, meule_foin: { fourrage: n } };
    const r = await window.o.guetter({ id: '', x: p.x, y: p.y }, 1200, () => window.o.sim((q) => ({ stocks: [...q.stocks.filter((x) => !x.id.startsWith('k:essai')), ...Object.entries(contenus).map(([t, contenu]) => ({ id: `k:essai-${t}`, genre: 'reserve', objetId: `essai-${t}`, ...p, contenu }))] })));
    await window.o.pret();
    return { ...r, cle: m.scene.acteurs.find((a) => a.pose.id === 'e:essai-bucher')?.f.cle };
  }, [n, la]);
  cles.add(r.cle);
  await photo(`6-reserves-${n}`);
  dire(!!r.cle && r.surface < 30, `réserves à ${n} : ${r.blocs} blocs retouchés (${r.surface}), image la plus longue ${r.pire} ms`);
}
dire(cles.size === 4, `${cles.size} dessins de bûcher différents`);

// La nuit : son rectangle recomposé seul vaut l'écran entier, lueur et flammes comprises.
await heure(22.5);
const nuit = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  const p = window.o.ici();
  // Reposé : à cette heure-ci, il irait dormir au lieu de marcher.
  window.o.sim((q) => ({ personnes: q.personnes.map((h, i) => (i ? h : { ...h, besoins: { faim: 0, froid: 0, sommeil: 0, repos: 0 }, ordres: [], activite: { genre: 'oisif', etape: 'faire', fin: 0 }, chemin: [] })) }));
  window.o.vue(p.x, p.y, 24);
  await window.o.pret();
  s.partie.reglerVitesse(1);
  // Le temps que les préparatifs du soir soient finis.
  await window.o.attendre(7000);
  const marcher = () => { const q = window.o.ici(); s.promeneur.aller({ x: p.x + (q.x > p.x ? -7 : 7), y: p.y + 1 }); };
  marcher();
  const coin = await window.o.partiel(5000);
  let prochain = 0;
  const v = await window.o.mesurer(5000, (t) => { if (t >= prochain && !s.promeneur.but()) { marcher(); prochain = t + 0.2; } });
  return { coin, v };
});
await photo('7-nuit');
dire(nuit.coin.n > 5 && nuit.coin.faux < 5, `la nuit, recomposé autour de lui : ${nuit.coin.n} images, ${nuit.coin.faux} pixels différents ; ${nuit.v.ips.toFixed(1)} images/s en marchant`);

// Terre nue, et ce qui attend à terre.
await page.evaluate(async () => {
  const { session: s } = window.jeu;
  s.partie.reglerVitesse(0);
  s.partie.reglerHeure(11);
  const p = window.o.ici();
  window.o.sim((q) => ({
    marques: [...q.marques, ...[0, 6, 14].map((j, i) => ({ id: `terre-${i}`, genre: 'terre_nue', x: p.x - 2.5 + i * 2.2, y: p.y - 2.4, rayon: 0.5 + 0.3 * i, depuis: q.pas - j * 1440 / 4 }))],
    stocks: [...q.stocks, ...['fruits', 'legumes', 'ble', 'paille', 'pierre', 'outils'].map((r, i) => ({ id: `sol-essai-${i}`, genre: 'sol', x: p.x - 3 + (i % 3) * 2.6, y: p.y + 1.6 + Math.floor(i / 3) * 2.2, contenu: { [r]: 3 + i * 4 } }))],
  }));
  window.o.vue(p.x, p.y, 46);
  await window.o.pret();
});
await photo('7-a-terre');

// L'hiver : un arbre couché, puis la souche et le tas.
await page.evaluate(async () => {
  const { session: s } = window.jeu;
  const e = s.partie.etat;
  s.partie.remplacer({ ...e, horloge: { ...e.horloge, jour: 43, heure: 11, vitesse: 0 } });
  const p = window.o.ici();
  window.o.vue(p.x, p.y, 17);
  await window.o.pret(25000);
  const [a] = window.o.arbres();
  window.o.tache(a, 0.6);
  window.o.vue(a.x + 1, a.y, 34);
  await window.o.pret(25000);
});
await photo('8-hiver-couche');
await page.evaluate(async () => { window.o.vue(window.arbre.x + 0.8, window.arbre.y, 60); await window.o.pret(20000); });
await photo('8-hiver-souche');

await navigateur.close();
await serveur.close();
for (const e of new Set(erreurs)) console.error(e.slice(0, 600));
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} fautes, ${erreurs.length} erreurs.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
