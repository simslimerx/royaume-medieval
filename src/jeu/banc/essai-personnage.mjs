/**
 * Le personnage du joueur, dans le vrai jeu (pays d'essai) : dehors, sous un arbre, dans une maison fermée puis ouverte, par un
 * portail, sur un pont, dans la neige, la nuit, à tous les zooms, au bord de la brume.
 *   node src/jeu/banc/essai-personnage.mjs [dossier d'une page déjà construite] [captures] [ralentissement, 1 par défaut]
 * Vérifie que sa place repeinte à chaque image se fond au pixel près dans les blocs, qu'aucun bloc n'est repeint à cause de lui, et
 * mesure la fluidité avec et sans lui.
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
  dossier = mkdtempSync(join(tmpdir(), 'essai-personnage-'));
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
const photo = async (nom) => { if (captures) await page.screenshot({ path: join(captures, `personnage-${nom}.png`) }); };
const heure = (h) => page.evaluate((h) => { window.jeu.session.partie.reglerHeure(h); }, h);

// Dehors, à l'arrêt.
await page.evaluate(async () => { const { session: s } = window.jeu; s.partie.reglerVitesse(0); s.partie.reglerHeure(10.5); const p = window.o.ici(); window.dehors = { x: p.x + 8, y: p.y }; window.o.vue(p.x, p.y, 46); await window.o.pret(); });
await photo('pres');
let r = await page.evaluate(() => window.o.couture());
dire(r.places === 1 && r.visible > 800 && r.faux < 20, `à l'arrêt : ${r.visible} pixels de lui, ${r.faux} pixels de couture autour de lui`);

// En marche, dans une vue fixe : fluidité avec et sans lui, et blocs repeints.
await page.evaluate(async () => { const p = window.o.ici(); window.o.vue(p.x, p.y, 17); await window.o.pret(); });
if (frein > 1) await (await contexte.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: frein });
const mesures = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const p = window.o.ici();
  s.partie.reglerVitesse(1);
  await window.o.attendre(1500);
  const sansLui = () => { m.passants = []; if (m.foule?.vus.length) m.foule.suivre([], m.zone, 1, 1, 0, 0, 0, m.soleil, () => true); };
  const res = {};
  const passes = [];
  const marcher = () => { const q = window.o.ici(); s.promeneur.aller({ x: p.x + (q.x > p.x ? -9 : 9), y: p.y + 1 }); };
  for (let n = 0; n < 2; n++) {
    m.suivreGens = sansLui;
    passes.push(['fixe, sans lui', await window.o.mesurer(4000)]);
    delete m.suivreGens;
    let prochain = 0;
    passes.push(['fixe, il marche', await window.o.mesurer(4000, (t) => { if (t >= prochain && !s.promeneur.but()) { marcher(); prochain = t + 0.2; } })]);
    const glisser = (t) => { s.camera.vue.cx = p.x + Math.sin(t * 1.6) * 6; s.camera.vue.cy = p.y + Math.sin(t * 1.1) * 8; };
    m.suivreGens = sansLui;
    passes.push(['glissement, sans lui', await window.o.mesurer(4000, glisser)]);
    delete m.suivreGens;
    prochain = 0;
    passes.push(['glissement, il marche', await window.o.mesurer(4000, (t) => { glisser(t); if (t >= prochain && !s.promeneur.but()) { marcher(); prochain = t + 0.2; } })]);
    window.o.vue(p.x, p.y, 17);
    await window.o.attendre(1200);
  }
  for (const [nom, v] of passes) { const q = (res[nom] ??= { n: 0, ips: 0, p95: 0, js: 0, dessinees: 0, blocs: 0 }); q.n++; for (const k of ['ips', 'p95', 'js', 'dessinees', 'blocs']) q[k] += v[k] / 2; }
  return res;
});
for (const [nom, v] of Object.entries(mesures)) console.log(`  ${nom} : ${v.ips.toFixed(1)} images/s, 95 % sous ${v.p95.toFixed(0)} ms, moteur ${v.js.toFixed(1)} ms, ${v.dessinees.toFixed(0)} dessinées/s, ${v.blocs.toFixed(1)} blocs/s`);
// Plus d'images dessinées, donc un peu plus de retouches de bêtes et d'ombres ; un bloc repeint pour lui à chaque image en ferait plus de trente.
dire(mesures['fixe, il marche'].blocs < mesures['fixe, sans lui'].blocs + 10, 'aucun bloc repeint à cause de lui');
if (frein > 1) await (await contexte.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 1 });
await photo('marche');
const partiel = await page.evaluate(async () => { const { session: s } = window.jeu; const p = window.o.ici(); window.o.vue(p.x, p.y, 17); await window.o.attendre(2500); s.promeneur.aller({ x: p.x > window.dehors.x - 8 ? p.x - 9 : p.x + 9, y: p.y }); return window.o.partiel(6000); });
dire(partiel.n > 5 && partiel.faux < 5, `recomposé autour de lui seulement : ${partiel.n} images, ${partiel.faux} pixels différents d'un écran entier`);

// Sur des blocs encore anciens (chemin rare, ici forcé) : jamais une texture lue et peinte à la fois.
const gl = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { peindreBloc, poserSurCopie } = m;
  let [copies, fautes] = [0, 0];
  m.peindreBloc = function (j, b, f, c) { return peindreBloc.call(m, j, b, f, f ? j.lire(b.i, b.j).s : c); };
  m.poserSurCopie = function (...a) { copies++; while (m.gl.getError()); const r = poserSurCopie.apply(m, a); if (m.gl.getError()) fautes++; return r; };
  const depart = window.o.ici();
  s.partie.reglerVitesse(1);
  for (const h of [12, 19, 22, 14.5]) {
    s.partie.reglerHeure(h);
    for (let k = 0; k < 2; k++) { const p = window.o.ici(); window.o.vue(p.x, p.y, 17 + 12 * k); s.promeneur.aller({ x: p.x + (k ? 6 : -6), y: p.y }); await window.o.attendre(1200); }
  }
  delete m.peindreBloc;
  delete m.poserSurCopie;
  window.o.poser(depart.x, depart.y);
  return { copies, fautes };
});
dire(gl.copies > 20 && gl.fautes === 0, `posé sur des blocs anciens : ${gl.copies} fois, ${gl.fautes} refus de la carte graphique`);

// Sous un arbre, puis derrière un toit.
const cache = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  s.partie.reglerVitesse(0);
  const p = window.o.ici();
  const arbres = [...m.monde.foret.blocs.values()].flatMap((b) => b.liste).filter((a) => a.echelle > 0.9 && !/rocher|buisson|fougere|champignon|roseau/.test(a.type));
  const a = arbres.sort((u, v) => Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(v.x - p.x, v.y - p.y))[0];
  window.o.poser(a.x + 0.9, a.y - 0.5);
  window.o.vue(a.x, a.y, 30);
  await window.o.pret();
  const rouge = window.o.rouge(a.x + 0.9, a.y - 0.5, 34);
  return { ...(await window.o.couture()), type: a.type, rouge };
});
await photo('sous-arbre');
dire(cache.faux < 20 && cache.visible > 400 && cache.rouge > 4, `sous un arbre (${cache.type}) : il se devine, ${cache.visible} pixels de lui, ${cache.faux} de couture`);

// Dans une maison, toit fermé puis ouvert.
await page.exposeFunction('photographier', photo);
const maison = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  const h = e.maisons.find((q) => q.pieces.length === 1) ?? e.maisons[0];
  const c = h.pieces[0].contour;
  const [cx, cy] = ['x', 'y'].map((k) => c.reduce((q, p) => q + p[k], 0) / c.length);
  const [co, si] = [Math.cos(h.angle), Math.sin(h.angle)];
  const [x, y] = [h.x + cx * co - cy * si, h.y + cx * si + cy * co];
  window.o.poser(x, y);
  window.o.vue(x, y, 38);
  await window.o.pret();
  const ferme = m.foule.vus.length;
  const fanion = m.fanion === h.id;
  await window.photographier('maison-fermee');
  if (!s.toits.has(h.id)) s.basculerToitDe(h.id);
  await window.o.pret();
  await window.o.attendre(800);
  return { ferme, fanion: fanion && m.fanion === null, ouvert: await window.o.couture() };
});
await photo('maison-ouverte');
dire(maison.fanion, `fanion sur le toit fermé, parti quand il s'ouvre`);
dire(maison.ferme === 0 && maison.ouvert.places === 1 && maison.ouvert.visible > 500 && maison.ouvert.faux < 20, `dans une maison : ${maison.ferme ? 'visible' : 'caché'} sous le toit fermé, ${maison.ouvert.visible} pixels de lui toit ouvert, ${maison.ouvert.faux} de couture`);

// Un portail toujours fermé : il s'ouvre devant lui, et se referme.
const portail = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { x, y } = window.dehors;
  window.o.poser(x - 5, y);
  const q = s.partie.etat;
  // Comme une partie d'avant les chantiers : la clôture est déjà bâtie.
  s.partie.vivre({ ...q, simulation: { ...q.simulation, chantiers: [], faits: undefined, batis: undefined }, traces: [...q.traces, { id: 'essai-cloture', type: 'cloture_piquets', modele: 0, graine: 4, ferme: false, trace: [{ x, y: y - 9 }, { x, y: y + 9 }], portails: [{ id: 'essai-portail', ou: 9, largeur: 1.6, modele: 0, habitude: 'ferme' }] }] });
  window.o.vue(x, y, 38);
  await window.o.pret();
  const etat = () => m.scene.acteurs.find((a) => a.pose.id.endsWith('/gessai-portail'))?.pose.sujet.etat.ouverture;
  const avant = etat();
  s.partie.reglerVitesse(1);
  s.promeneur.aller({ x: x + 5, y });
  const vus = new Set();
  let pendant = 0;
  let photoFaite = false;
  for (const t = performance.now(); performance.now() - t < 14000;) {
    await window.o.image();
    const o = etat();
    vus.add(o);
    pendant = Math.max(pendant, o ?? 0);
    if (!photoFaite && o === 1) { photoFaite = true; s.partie.reglerVitesse(0); break; }
  }
  return { avant, pendant, positions: vus.size };
}).catch((e) => ({ erreur: String(e) }));
if (portail.erreur) dire(false, portail.erreur);
await photo('portail');
const apres = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  s.partie.reglerVitesse(1);
  for (const t = performance.now(); performance.now() - t < 14000 && s.promeneur.but();) await window.o.image();
  await window.o.attendre(1500);
  return { ouverture: m.scene.acteurs.find((a) => a.pose.id.endsWith('/gessai-portail'))?.pose.sujet.etat.ouverture, x: window.o.ici().x - window.dehors.x, portes: Object.keys(s.partie.etat.portes ?? {}) };
});
dire(portail.avant === 0 && portail.pendant === 1 && portail.positions > 3 && apres.ouverture === 0 && apres.x > 3 && !apres.portes.includes('essai-portail'), `portail : ${portail.avant} avant, ${portail.pendant} pendant (${portail.positions} positions), ${apres.ouverture} après ; l'état du portail n'a pas changé`);

// Sur le pont.
const pont = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  s.partie.reglerVitesse(0);
  const p = s.partie.etat.ponts?.[0];
  if (!p) return null;
  const [x, y] = [(p.a.x + p.b.x) / 2, (p.a.y + p.b.y) / 2];
  window.o.poser(x, y);
  window.o.vue(x, y, 32);
  await window.o.pret();
  return window.o.couture();
});
await photo('pont');
dire(!!pont && pont.visible > 500 && pont.faux < 20, `sur le pont : ${pont?.visible} pixels de lui, ${pont?.faux} de couture`);

// Il traverse une rivière à gué, en été.
const gue = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const p = window.o.ici();
  const g = [...m.chantier.gues].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  if (!g) return null;
  const e = s.partie.etat;
  const d = e.carte.decouvert;
  // Tout est découvert, le temps de cette photo.
  s.partie.remplacer({ ...e, carte: { ...e.carte, decouvert: { ...d, lignes: d.lignes.map(() => [0, d.largeur]) } }, horloge: { ...e.horloge, jour: 19, heure: 11, vitesse: 1 } });
  const l = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y);
  const [ux, uy] = [(g.b.x - g.a.x) / l, (g.b.y - g.a.y) / l];
  window.o.poser(g.a.x - ux, g.a.y - uy);
  window.o.vue(g.x, g.y, 30);
  await window.o.pret(20000);
  s.promeneur.aller({ x: g.b.x + ux, y: g.b.y + uy });
  await window.o.attendre(400);
  // Un passage à sec, même plus loin, a sa préférence : on lui montre la traversée.
  const q0 = s.partie.etat;
  s.partie.vivre({ ...q0, simulation: { ...q0.simulation, personnes: q0.simulation.personnes.map((h, i) => (i ? h : { ...h, x: g.a.x, y: g.a.y, chemin: [{ x: g.b.x, y: g.b.y }] })) } });
  let pres = Infinity;
  for (const t = performance.now(); performance.now() - t < 9000;) {
    await window.o.image();
    const q = window.o.ici();
    const r = Math.hypot(q.x - g.x, q.y - g.y);
    pres = Math.min(pres, r);
    if (r < 0.7) { s.partie.reglerVitesse(0); break; }
  }
  await window.o.pret();
  window.avantGue = e;
  return { pres, ...(await window.o.couture()) };
});
await photo('gue');
dire(!!gue && gue.pres < 0.8 && gue.visible > 400 && gue.faux < 20, gue ? `à gué : à ${gue.pres.toFixed(1)} m du milieu, ${gue.visible} pixels de lui, ${gue.faux} de couture` : 'aucun gué trouvé');
await page.evaluate(async () => { const { session: s } = window.jeu; s.partie.remplacer({ ...window.avantGue, horloge: { ...window.avantGue.horloge, vitesse: 0 } }); await window.o.attendre(500); });

// La nuit.
await heure(22.5);
r = await page.evaluate(async () => { const { x, y } = window.dehors; window.o.poser(x - 3, y); window.o.vue(x - 3, y, 34); await window.o.pret(); return window.o.couture(); });
await photo('nuit');
dire(r.visible > 500 && r.faux < 20, `la nuit : ${r.visible} pixels de lui et de sa lueur, ${r.faux} de couture`);

// L'heure saute de 18 h 48 à 21 h, sans que rien ne bouge : les grandes ombres du soir ne traînent pas.
const saut = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  s.partie.reglerHeure(18.8);
  await window.o.pret();
  await window.o.attendre(1500);
  const avant = Math.hypot(m.soleil.dx, m.soleil.dy) * m.soleil.force;
  s.partie.reglerHeure(21);
  const t = performance.now();
  await window.o.attendre(120);
  while (performance.now() - t < 9000 && (m.sautSoleil || Math.hypot(m.soleil.dx - m.astre.dx, m.soleil.dy - m.astre.dy) > 0.05 || Math.abs(m.soleil.force - m.astre.force) > 0.02)) await window.o.image();
  return { avant, ms: performance.now() - t };
});
dire(saut.avant > 0.05 && saut.ms < 2500, `saut d'heure du soir, immobile : ombres à l'heure en ${(saut.ms / 1000).toFixed(1)} s`);

// La glace d'une rivière est blanche quand elle porte, mince et sombre avant et après, à une heure près.
const glace = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const g = m.chantier.gues[0];
  const e = s.partie.etat;
  const d = e.carte.decouvert;
  const res = {};
  window.o.vue(g.x, g.y, 24);
  for (const [nom, jour, heure] of [['mince', 41, 13], ['encore-mince', 41, 20], ['porte', 41, 23], ['blanche', 44, 12], ['porte-encore', 47, 1], ['mince-de-nouveau', 47, 4], ['mince-au-jour', 47, 13]]) {
    s.partie.remplacer({ ...e, carte: { ...e.carte, decouvert: { ...d, lignes: d.lignes.map(() => [0, d.largeur]) } }, horloge: { ...e.horloge, jour, heure, vitesse: 0 } });
    await window.o.pret(25000);
    const { a, b, part } = m.monde.saisons;
    const { climat } = part > 0.5 ? m.monde.voisine : m.monde.etape;
    res[nom] = { gel: climat.gel, part, a, b };
    await window.photographier(`glace-${nom}`);
  }
  s.partie.remplacer({ ...e, horloge: { ...e.horloge, vitesse: 0 } });
  await window.o.attendre(500);
  return res;
});
dire(['porte', 'blanche', 'porte-encore'].every((k) => glace[k].gel >= 0.95) && ['mince', 'encore-mince', 'mince-de-nouveau', 'mince-au-jour'].every((k) => glace[k].gel < 0.9), `glace : ${Object.entries(glace).map(([k, v]) => `${k} ${v.gel.toFixed(2)}`).join(', ')}`);

// Dans la neige, avec ses pas.
const neige = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  s.partie.remplacer({ ...e, horloge: { ...e.horloge, jour: 43, heure: 11, vitesse: 1 } });
  const { x, y } = window.dehors;
  window.o.poser(x - 9, y + 4);
  window.o.vue(x - 1, y + 3, 30);
  await window.o.pret(20000);
  s.promeneur.aller({ x: x - 2, y: y - 2 });
  for (const t = performance.now(); performance.now() - t < 9000 && s.promeneur.but();) await window.o.image();
  s.promeneur.aller({ x: x - 2, y: y + 7 });
  const v = await window.o.mesurer(3000);
  for (const t = performance.now(); performance.now() - t < 9000 && s.promeneur.but();) await window.o.image();
  s.partie.reglerVitesse(0);
  await window.o.pret();
  return { tuiles: m.empreintes?.poses.length ?? 0, pistes: s.partie.etat.simulation.pistes?.length ?? 0, ...(await window.o.couture()), v };
});
await photo('neige');
dire(neige.tuiles > 0 && neige.pistes > 0 && neige.faux < 20, `dans la neige : ${neige.pistes} piste(s) sur ${neige.tuiles} tuiles, ${neige.faux} de couture ; en marche ${neige.v.ips.toFixed(0)} images/s, ${neige.v.blocs.toFixed(1)} blocs/s`);

// De loin, puis de très loin.
for (const [nom, e] of [['moyen-20', 20], ['moyen-14', 14], ['moyen-11', 11], ['loin', 8], ['loin-5', 5], ['tres-loin', 2.4]]) {
  const rouge = await page.evaluate(async (e) => { const p = window.o.ici(); window.o.vue(p.x, p.y, e); await window.o.pret(); return window.o.rouge(p.x, p.y); }, e);
  await photo(nom);
  dire(rouge > 12, `à ${e} pixels par mètre : ${rouge.toFixed(0)} px de rouge`);
}

// Dans la brume : elle se lève devant lui, sans à-coup, et sans repeindre tout l'écran.
const brume = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  // Le village d'essai est presque tout découvert : on remet la brume à l'ouest de son bois.
  const { x: vx, y: vy } = window.dehors;
  const but = { x: vx - 30, y: vy + 4, q: -1 };
  const bord = Math.floor((but.x - 14) / 8);
  const d = e.carte.decouvert;
  const lignes = d.lignes.map((l) => { const r = []; for (let i = 0; i < l.length; i += 2) if (l[i + 1] > bord) r.push(Math.max(bord, l[i]), l[i + 1]); return r; });
  s.partie.remplacer({ ...e, carte: { ...e.carte, decouvert: { ...d, lignes } }, horloge: { ...e.horloge, jour: 5, heure: 11, vitesse: 0 } });
  window.o.poser(but.x, but.y);
  window.o.vue(but.x + 10 * but.q, but.y, 17);
  await window.o.pret(20000);
  s.partie.reglerVitesse(1);
  let [avant, masque, changements, blocs] = [0, s.partie.etat.carte.decouvert, 0, 0];
  const calme = [];
  const levee = [];
  const { rendre, peindreBloc } = m;
  m.peindreBloc = function (...a) { const v = peindreBloc.apply(this, a); if (!a[2]) blocs += v; return v; };
  let fin = 0;
  let pire = 0;
  let [images, unis] = [0, 0];
  const attentes = [];
  let attente = 0;
  m.rendre = (...a) => {
    blocs = 0;
    const t = performance.now();
    rendre.apply(m, a);
    if (a[0].carte.decouvert !== masque) { masque = a[0].carte.decouvert; changements++; fin = t + 500; }
    if (avant) (t < fin ? levee : calme).push(performance.now() - t);
    if (t < fin) pire = Math.max(pire, blocs);
    const b = m.monde.brume;
    if (b && b.suivante?.depuis !== attente) { if (attente) attentes.push(t - attente); attente = b.suivante?.depuis ?? 0; }
    avant = t;
    if (images++ % 12 === 0) { const u = window.o.unis(); if (u > unis) { unis = u; window.vide = m.canvas.toDataURL('image/jpeg', 0.7); } }
  };
  for (let n = 0; n < 4; n++) {
    const p = window.o.ici();
    s.promeneur.aller({ x: p.x + 14 * but.q, y: p.y });
    for (const t = performance.now(); performance.now() - t < 8000 && (s.promeneur.but() || performance.now() - t < 600);) { await window.o.image(); const i = window.o.ici(); s.camera.vue.cx = i.x + 8 * but.q; s.camera.vue.cy = i.y; }
  }
  m.rendre = rendre;
  delete m.peindreBloc;
  const p95 = (l) => { l.sort((a, b) => a - b); return l[Math.floor(l.length * 0.95)] ?? 0; };
  return { changements, calme: p95(calme), levee: p95(levee), pire, unis, attente: Math.max(0, ...attentes), max: Math.max(0, ...levee) };
});
await photo('brume');
if (captures) { const v = await page.evaluate(() => window.vide); if (v) writeFileSync(join(captures, 'personnage-brume-vide.jpg'), Buffer.from(v.split(',')[1], 'base64')); }
dire(!!brume && brume.changements > 1 && brume.levee < 3 * brume.calme + 4 && brume.pire < 24 && brume.unis === 0, brume ? `dans la brume : levée ${brume.changements} fois ; moteur ${brume.levee.toFixed(1)} ms (95 %, au pire ${brume.max.toFixed(0)}) contre ${brume.calme.toFixed(1)} le reste du temps, ${brume.pire.toFixed(1)} blocs au pire, ${brume.unis} carrés vides, paysage attendu ${(brume.attente / 1000).toFixed(1)} s au plus` : 'aucun bord de brume trouvé');

await navigateur.close();
await serveur.close();
for (const e of new Set(erreurs)) console.error(e.slice(0, 600));
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} fautes, ${erreurs.length} erreurs.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
