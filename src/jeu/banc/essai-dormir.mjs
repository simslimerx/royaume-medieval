/**
 * Dormir au lit et sous la hutte, herbes fauchées, ombres après un saut d'heure, et le mode de secours (sans WebGL 2) avec un
 * chantier, un champ et un dormeur.
 *   node src/jeu/banc/essai-dormir.mjs [dossier d'une page déjà construite] [captures]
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
  dossier = mkdtempSync(join(tmpdir(), 'essai-dormir-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const racine = resolve(import.meta.dirname, '../../..');
const d = mkdtempSync(join(tmpdir(), 'essai-sim-'));
writeFileSync(join(d, 'entree.ts'), `import { brancherCarte, sauvagesDuBloc } from '${racine}/src/modele'; import { climatPour, generateur } from '${racine}/src/carte'; import * as sim from '${racine}/src/simulation'; import * as dessin from '${racine}/src/rendu/chantiers'; brancherCarte(generateur, climatPour); Object.assign(window, { sim, dessin, sauvagesDuBloc });`);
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
      /** Un lit de ce genre dans la première maison, et des gens dedans. */
      coucher: (type, n, angle = 0.35) => {
        const e = s.partie.etat;
        const h = e.maisons[0];
        const c = h.pieces[0].contour;
        const [x, y] = ['x', 'y'].map((k) => c.reduce((t, p) => t + p[k], 0) / c.length);
        const lit = { id: 'essai-lit', type, modele: 0, graine: 5, maisonId: h.id, x, y, angle };
        const [p] = e.simulation.personnes;
        const [k, si] = [Math.cos(h.angle), Math.sin(h.angle)];
        const ou = { x: h.x + x * k - y * si, y: h.y + x * si + y * k };
        const dort = { genre: 'dormir', etape: 'faire', meubleId: 'essai-lit', fin: 1e9 };
        const gens = Array.from({ length: n }, (_, i) => ({ ...p, ...(i && { id: `voisin${i}`, statut: 'libre', vocation: 'paysan' }), ...ou, activite: dort, chemin: [], porte: {}, passage: undefined }));
        s.partie.vivre({ ...e, meubles: [...e.meubles.filter((q) => q.maisonId !== h.id), lit], simulation: { ...e.simulation, personnes: gens } });
        if (!s.toits.has(h.id)) s.basculerToitDe(h.id);
        return ou;
      },
    };
    s.partie.reglerVitesse(0);
    s.partie.reglerHeure(11);
    const r = window.sim.commencer(s.partie.etat);
    if (!r.ok) throw new Error(r.raison);
    s.partie.vivre({ ...r.etat, horloge: { ...r.etat.horloge, vitesse: 0 } });
  });
  return page;
}
const photo = async (page, nom) => { if (captures) await page.screenshot({ path: join(captures, `dormir-${nom}.png`) }); };

const page = await ouvrir(false);
for (const [type, n] of [['paillasse', 1], ['lit_bois', 1], ['baldaquin', 2]]) {
  const r = await page.evaluate(async ([type, n]) => {
    const p = window.o.coucher(type, n);
    window.o.vue(p.x, p.y, 90);
    await window.o.pret();
    return window.jeu.moteur.foule.vus.map((v) => ({ couche: v.couche, ecart: Math.hypot(v.x - p.x, v.y - p.y) }));
  }, [type, n]);
  dire(r.length === n && r.every((v) => v.couche && v.ecart < 0.01), `${type} : ${r.length} dormeur(s) dans le lit`);
  await photo(page, type);
}
const hutte = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  const p = window.o.ou();
  const [q] = e.simulation.personnes;
  const la = { x: e.maisons[0].x + 14, y: e.maisons[0].y + 14 };
  s.partie.vivre({ ...e, exterieurs: [...e.exterieurs, { id: 'objet-essai', type: 'hutte_branches', modele: 0, graine: 3, ...la, angle: 0.5, echelle: 1 }], simulation: { ...e.simulation, personnes: [{ ...q, x: la.x + 2, y: la.y + 2, activite: { genre: 'dormir', etape: 'faire', meubleId: 'objet-essai', fin: 1e9 }, chemin: [] }] } });
  window.o.vue(la.x, la.y, 70);
  await window.o.pret();
  return { p, vus: m.foule.vus.map((v) => ({ couvert: v.couvert, d: Math.hypot(v.x - la.x, v.y - la.y) })) };
});
dire(hutte.vus.length === 1 && hutte.vus[0].couvert === 1 && hutte.vus[0].d < 0.3, 'sous la hutte : il se devine à travers les branches');
await photo(page, 'hutte');

// Des touffes, avant, fauchées en entier, puis à demi.
const touffes = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  const p = e.maisons[0];
  const toutes = [...m.monde.foret.blocs.values()].flatMap((b) => b.liste).filter((q) => q.sorte === 'buisson' && /fougere|herbes|roseaux/.test(q.type)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  if (!toutes.length) return null;
  // Une touffe à découvert, avec le plus de voisines.
  const arbres = [...m.monde.foret.blocs.values()].flatMap((b) => b.liste).filter((q) => q.sorte === 'arbre');
  const autour = (q) => toutes.filter((r) => Math.hypot(q.x - r.x, q.y - r.y) < 5).length;
  const la = toutes.filter((q) => !arbres.some((r) => Math.hypot(q.x - r.x, q.y - r.y) < 5)).sort((a, b) => autour(b) - autour(a))[0] ?? toutes[0];
  window.touffes = toutes.filter((q) => Math.hypot(q.x - la.x, q.y - la.y) < 8);
  window.o.vue(la.x, la.y, 60);
  await window.o.pret();
  return { n: window.touffes.length, type: la.type };
});
dire(!!touffes, touffes ? `touffes : ${touffes.n} (${touffes.type})` : 'aucune touffe trouvée');
if (touffes) {
  await photo(page, 'touffes-avant');
  for (const [nom, pris] of [['fauchees', 10], ['repoussent', 5], ['revenues', 0]]) {
    const r = await page.evaluate(async (pris) => {
      const { moteur: m } = window.jeu;
      window.o.sim((q) => ({ ramasses: pris ? window.touffes.map((t, i) => ({ id: `endroit-${i}`, ressource: 'paille', sauvageId: t.id, x: t.x, y: t.y, pris, depuis: q.pas })) : [] }));
      await window.o.pret();
      return m.scene.acteurs.filter((a) => a.pose.id.startsWith('r:fauche')).map((a) => a.pose.sujet.fauchee);
    }, pris);
    dire(pris ? r.length > 0 : !r.length, `${nom} : ${r.length} touffes basses`);
    await photo(page, `touffes-${nom}`);
  }
}

// L'heure saute : au bout de combien de temps les ombres sont-elles celles de la nouvelle heure ?
for (const echelle of [17, 40]) {
  const sauts = await page.evaluate(async (echelle) => {
    const { session: s, moteur: m } = window.jeu;
    const h = s.partie.etat.maisons[0];
    window.o.vue(h.x, h.y, echelle);
    await window.o.pret();
    const res = [];
    for (const heure of [17.5, 9, 18.5, 13]) {
      await window.o.pret();
      const t = performance.now();
      s.partie.reglerHeure(heure);
      do await new Promise(requestAnimationFrame); while (performance.now() - t < 9000 && (m.envDessine?.heure !== heure || m.sautSoleil));
      res.push(Math.round(performance.now() - t));
    }
    return res;
  }, echelle);
  dire(Math.max(...sauts) < 2000, `saut d'heure, ${echelle} px/m : ombres justes après ${sauts.join(', ')} ms`);
}
await page.context().close();

// Sans WebGL 2.
const b = await ouvrir(true);
const r = await b.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const mode = m.diagnostic().mode;
  const p = window.o.coucher('lit_bois', 1);
  window.o.vue(p.x, p.y, 60);
  await window.o.pret();
  return { mode, n: s.partie.etat.maisons.length };
});
dire(r.mode === 'secours', `mode ${r.mode}`);
await photo(b, 'secours-lit');
const s2 = await b.evaluate(async () => {
  const { session: s } = window.jeu;
  const e = s.partie.etat;
  const h = e.maisons[1];
  let texte = JSON.stringify(h);
  for (const id of new Set([...texte.matchAll(/"(?:id|a|b|murId|pieceId|salle|salleId)":"([^"]+)"/g)].map((q) => q[1]))) texte = texte.replaceAll(`"${id}"`, `"${id}-neuf"`);
  const neuve = { ...JSON.parse(texte), id: 'essai-neuve', x: h.x + 14, y: h.y };
  let etat = window.sim.avancer({ ...e, maisons: [...e.maisons, neuve] }, 0.2);
  window.neuve = neuve;
  window.etat = { ...etat, horloge: { ...etat.horloge, vitesse: 0 } };
  window.o.vue(neuve.x, neuve.y, 26);
  return { chantier: etat.simulation.chantiers.some((q) => q.id === 'essai-neuve') };
});
dire(s2.chantier, 'secours : un chantier ouvert');
const vu = await b.evaluate(async () => {
  const { session: s } = window.jeu;
  const h = window.neuve;
  let e = window.etat;
  // Tout est sur place, et l'on ne fait que bâtir : on s'arrête aux murs, ou à ce que l'hiver permet.
  e = { ...e, simulation: { ...e.simulation, stocks: [...e.simulation.stocks, { id: 'sol-mat', genre: 'sol', x: h.x + 5, y: h.y + 4, contenu: { bois: 300, paille: 200, planches: 200, pierre: 120, argile: 120, legumes: 200 } }], importances: { batir: 3, apporter_materiaux: 3 } } };
  let q = null;
  for (let i = 0, t = performance.now(); i < 400 && performance.now() - t < 60000 && (q?.numero ?? 0) < 4; i++) q = window.sim.etapeMaison((e = window.sim.avancer(e, 3)), h.id);
  s.partie.vivre({ ...e, horloge: { ...window.etat.horloge, heure: 11 } });
  await window.o.pret();
  return q?.numero;
});
dire(vu >= 3, `secours : maison menée à l'étape ${vu}`);
await photo(b, 'secours-murs');
// Le joueur a faim : un signe sur lui dehors ; dans une maison fermée, un fanion au faîte et le signe au-dessus.
const marques = await b.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = s.partie.etat;
  const h = e.maisons[0];
  const c = h.pieces[0].contour;
  const [x, y] = ['x', 'y'].map((k) => c.reduce((t, p) => t + p[k], 0) / c.length);
  const [k, si] = [Math.cos(h.angle), Math.sin(h.angle)];
  const [dedans, dehors] = [{ x: h.x + x * k - y * si, y: h.y + x * si + y * k }, { x: h.x, y: h.y + 12 }];
  const [p] = e.simulation.personnes;
  const compter = () => { const d = m.ctx.getImageData(0, 0, m.canvas.width, m.canvas.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0xc8) + Math.abs(d[i + 1] - 0x32) + Math.abs(d[i + 2] - 0x2a) < 6) n++; return n; };
  if (s.toits.has(h.id)) s.basculerToitDe(h.id);
  const mettre = async (ou) => { s.partie.vivre({ ...e, simulation: { ...e.simulation, personnes: [{ ...p, ...ou, besoins: { ...p.besoins, faim: 1 }, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] }] } }); window.o.vue(h.x, h.y, 26); await window.o.pret(); for (let i = 0; i < 100 && (m.vueLointaine || !m.signes.size); i++) await window.o.attendre(100); return compter(); };
  const un = await mettre(dehors);
  const deux = await mettre(dedans);
  return { un, deux, signes: [...m.signes.keys()].join() };
});
dire(marques.deux > marques.un + 60 && marques.signes === 'faimtrue', `secours : signe ${marques.signes}, fanion ${marques.deux - marques.un} pixels`);
await photo(b, 'secours-fanion');
const champs = await b.evaluate(async () => {
  const { session: s } = window.jeu;
  const e = s.partie.etat;
  const cases = (x0, y0) => Array.from({ length: 42 }, (_, i) => ({ x: x0 + (i % 6), y: y0 + Math.floor(i / 6) }));
  const [x, y] = [Math.floor(window.neuve.x) - 7, Math.floor(window.neuve.y) - 8];
  const base = { fait: 0, soin: 1, croissance: 0, herbes: 0, x: x + 3, y: y + 3, surface: 42, sol: 1, graines: 2 };
  const champ = (id, culture, dx, dy, plus) => ({ ...base, id, culture, cases: cases(x + dx, y + dy), x: x + dx + 3, y: y + dy + 3.5, ...plus });
  s.partie.vivre({ ...e, maisons: e.maisons.filter((m) => m.id !== 'essai-neuve'), simulation: { ...e.simulation, chantiers: [], parcelles: [champ('c1', 'ble', 0, 0, { phase: 'friche' }), champ('c2', 'ble', 8, 0, { phase: 'bechee' }), champ('c3', 'legumes', 0, 9, { phase: 'pousse', croissance: 0.6 }), champ('c4', 'ble', 8, 9, { phase: 'mure' })] } });
  await window.o.pret();
  return window.sim.champs(s.partie.etat).length;
});
dire(champs >= 4, `secours : ${champs} champs`);
await photo(b, 'secours-champs');
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? 'Essai raté.' : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
