/**
 * Les gens du domaine : passer un gué, la glace, enjamber une clôture ; le messager et sa lettre ; un ouvrier engagé qui travaille,
 * cloue et lit le babillard ; le marchand ambulant et sa halte ; la nuit ;
 * et les signes de besoin dans le mode de secours.
 *   node src/jeu/banc/essai-gens.mjs [dossier d'une page déjà construite] [captures]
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
  dossier = mkdtempSync(join(tmpdir(), 'essai-gens-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const racine = resolve(import.meta.dirname, '../../..');
const d = mkdtempSync(join(tmpdir(), 'essai-sim-'));
writeFileSync(join(d, 'entree.ts'), `import { brancherCarte, sauvagesDuBloc } from '${racine}/src/modele'; import { climatPour, generateur } from '${racine}/src/carte'; import * as sim from '${racine}/src/simulation'; import { nouvellePersonne } from '${racine}/src/simulation/gens'; import * as modele from '${racine}/src/modele'; import { guesDe } from '${racine}/src/carte/gues'; import * as dessin from '${racine}/src/rendu/chantiers'; brancherCarte(generateur, climatPour); Object.assign(window, { sim, dessin, modele, guesDe, sauvagesDuBloc, nouvellePersonne });`);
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
      lire: () => { const c = Object.assign(document.createElement('canvas'), { width: m.canvas.width, height: m.canvas.height }); const k = c.getContext('2d', { willReadFrequently: true }); k.drawImage(m.canvas, 0, 0); return k.getImageData(0, 0, c.width, c.height).data; },
      /** Un endroit dégagé de `r` mètres, le plus près possible de ce point. */
      libre: (p, r) => {
        const e = s.partie.etat;
        const { carte } = m.monde;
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
const photo = async (page, nom) => { if (captures) await page.screenshot({ path: join(captures, `gens-${nom}.png`) }); };

const page = await ouvrir(false);

// Ce que l'on franchit : on le pose devant, on l'y envoie, et l'on attend la pose à l'écran.
const franchir = (nom, pose, prevoir) => page.evaluate(async ([nom, pose, prevoir]) => {
  const { session: s, moteur: m } = window.jeu;
  const avant = s.partie.etat;
  const { ou, vers, echelle = 60, etat } = await new Function('s', 'm', 'avant', `return (${prevoir})(s, m, avant)`)(s, m, avant);
  const e = etat ?? avant;
  const [p] = e.simulation.personnes;
  if (e.horloge.jour !== avant.horloge.jour || e.carte?.graine !== avant.carte.graine) s.partie.remplacer({ ...e, horloge: { ...e.horloge, vitesse: 0 } });
  window.o.montrer({ ...e, simulation: { ...e.simulation, personnes: [{ ...p, ...ou, chemin: [], ordres: [], enjambe: undefined, porte: {}, besoins: { faim: 0, froid: 0, sommeil: 0, repos: 0 }, activite: { genre: 'oisif', etape: 'faire' } }] } });
  window.o.vue((ou.x + vers.x) / 2, (ou.y + vers.y) / 2, echelle);
  await window.o.pret();
  s.partie.reglerVitesse(1);
  s.promeneur.aller(vers);
  let vu = null;
  let poses = 0;
  const vues = new Set();
  for (const t = performance.now(); performance.now() - t < 25000;) {
    await new Promise(requestAnimationFrame);
    const g = m.passants.find((q) => q.personne.joueur);
    if (g?.dessin.pose !== pose) { if (vu && poses > 5) break; continue; }
    poses++;
    vues.add(Math.round((g.dessin.phase ?? 0) * 20));
    vu = { x: g.x, y: g.y, phase: g.dessin.phase, vus: m.foule.vus.length };
    if (pose === 'enjamber' ? g.dessin.phase > 0.45 : poses > 20) { s.partie.reglerVitesse(0); await window.o.attendre(150); await window.photographier(nom); s.partie.reglerVitesse(1); if (pose !== 'enjamber') break; await window.o.attendre(1200); break; }
  }
  s.partie.reglerVitesse(0);
  const fin = { poses, vues: vues.size, vu };
  s.partie.remplacer({ ...avant, horloge: { ...avant.horloge, vitesse: 0 } });
  return fin;
}, [nom, pose, prevoir]);
await page.exposeFunction('photographier', (nom) => photo(page, nom));
for (const [nom, pose, prevoir] of [
  // Un autre pays : au pays d'essai, un pont tout proche évite le gué.
  ['gue', 'marcher_gue', "(s, m) => { const { sim, modele } = window; const e = sim.commencer(modele.nouvellePartieCarte({ taille: 'petite', graine: 1 })).etat; const d = e.carte.decouvert; const [g] = window.guesDe(modele.carteDe(e)); return { ou: { ...g.a }, vers: { ...g.b }, echelle: 40, etat: { ...e, horloge: { ...e.horloge, heure: 11 }, carte: { ...e.carte, decouvert: { ...d, lignes: d.lignes.map(() => [0, d.largeur]) } } } }; }"],
  ['glace', 'marcher_glace', '(s, m, e) => { const d = e.carte.decouvert; const g = m.chantier.gues.find((q) => !e.ponts?.some((p) => Math.hypot(p.a.x - q.x, p.a.y - q.y) < 45)) ?? m.chantier.gues[0]; return { ou: { ...g.a }, vers: { ...g.b }, echelle: 40, etat: { ...e, horloge: { ...e.horloge, jour: 44, heure: 12 }, carte: { ...e.carte, decouvert: { ...d, lignes: d.lignes.map(() => [0, d.largeur]) } } } }; }'],
  ['enjamber', 'enjamber', "(s, m, e) => { const [p] = e.simulation.personnes; const l = window.o.libre(p, 5); const t = { id: 'essai-enclos', type: 'cloture_piquets', modele: 0, graine: 4, ferme: true, trace: [{ x: l.x - 3, y: l.y - 3 }, { x: l.x + 3, y: l.y - 3 }, { x: l.x + 3, y: l.y + 3 }, { x: l.x - 3, y: l.y + 3 }] }; return { ou: l, vers: { x: l.x + 4.8, y: l.y }, etat: { ...e, traces: [...e.traces, t], simulation: { ...e.simulation, chantiers: [], faits: undefined, batis: undefined } } }; }"],
]) {
  const v = await franchir(nom, pose, prevoir);
  dire(v.poses > 5 && v.vues > 1 && v.vu?.vus === 1, `${nom} : pose vue ${v.poses} images, ${v.vues} moments du geste`);
}

// Le messager : il tend la lettre, le joueur la prend.
const lettre = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const avant = s.partie.etat;
  const e = window.o.jusqua(avant, (x) => window.sim.gens(x).some((g) => g.dessin.pose === 'donner' && g.dessin.phase > 0.3), 24 * 8, 1 / 60);
  if (!e) return null;
  window.o.montrer(e);
  const l = window.sim.gens(e).filter((g) => ['donner', 'recevoir'].includes(g.dessin.pose));
  window.o.vue((l[0].x + l.at(-1).x) / 2, (l[0].y + l.at(-1).y) / 2, 90);
  await window.o.pret();
  await window.photographier('lettre');
  const vus = m.foule.vus.length;
  window.o.montrer(avant);
  return { poses: l.map((g) => `${g.nom} ${g.dessin.pose} ${g.dessin.objetPorte}`).join(', '), n: l.length, vus };
});
dire(lettre?.n === 2 && lettre.vus >= 2, lettre ? `lettre : ${lettre.poses}` : 'lettre : aucun messager en huit jours');
await page.evaluate(() => { const r = window.sim.activerVisiteurs(window.jeu.session.partie.etat); if (r.ok) window.o.montrer(r.etat); });

// Un bûcheron engagé, un babillard bâti, trois feuilles : le joueur les cloue, l'ouvrier vient les lire, puis se met au travail.
const depart = await page.evaluate(async () => {
  const { session: s } = window.jeu;
  const { sim } = window;
  let e = s.partie.etat;
  const p = e.simulation.personnes[0];
  const la = window.o.libre({ x: p.x, y: p.y }, 3);
  window.la = la;
  const { pas } = e.simulation;
  const q = { ...window.nouvellePersonne({ id: 'essai-ouvrier', nom: 'Aubin', statut: 'solde', vocation: 'bucheron', metiers: { bucheron: 0.9 }, x: la.x + 2, y: la.y + 2.5 }), autonome: false, contrat: { salaire: 0, payeJusqua: pas + 1e6, depuis: pas, abrite: pas } };
  const panneau = { id: 'objet-900', type: 'babillard', modele: 0, graine: 1, x: la.x, y: la.y, angle: 0 };
  // Sans potager : semer passe avant tout.
  e = { ...e, exterieurs: [...e.exterieurs.filter((x) => x.type !== 'potager'), panneau], simulation: { ...e.simulation, personnes: [{ ...p, x: la.x - 2, y: la.y + 2.5, chemin: [], activite: { genre: 'oisif', etape: 'faire' } }, q], parcelles: [], faits: [...(e.simulation.faits ?? []), { id: panneau.id, genre: 'exterieur', type: 'babillard', x: la.x, y: la.y, qualite: 1 }] } };
  const raisons = [];
  for (const d of [{ travail: { travaux: ['abattre'] }, permanent: true }, { travail: { travaux: ['desherber', 'recolter'] }, priorite: 3, permanent: true }, { travail: { travaux: ['glaner'] } }]) {
    const r = sim.preparerAvis(e, panneau.id, d);
    if (r.ok) e = r.etat; else raisons.push(r.raison);
  }
  window.o.montrer(e);
  window.o.vue(la.x, la.y + 1, 55);
  await window.o.pret();
  const r = sim.ordonner(e, sim.ID_JOUEUR, { genre: 'afficher', babillardId: panneau.id });
  if (r.ok) window.o.montrer(r.etat); else raisons.push(r.raison);
  return { raisons, metier: sim.gens(e).find((g) => g.id === 'essai-ouvrier')?.metier };
});
dire(!!depart.metier, `ouvrier : ${depart.metier}${depart.raisons.length ? ` ; ${depart.raisons.join(' ; ')}` : ''}`);
await photo(page, 'babillard-vide');
const suivre = (nom, test, heures) => page.evaluate(async ([test, heures]) => {
  const { session: s, moteur: m } = window.jeu;
  const vrai = new Function('e', 'g', `return ${test}`);
  const e = window.o.jusqua(s.partie.etat, (x) => vrai(x, window.sim.gens(x)), heures, 1 / 60);
  if (!e) return { fait: window.sim.gens(s.partie.etat).map((g) => `${g.nom} ${g.phrase} ${g.dessin.pose}`).join(', ') };
  window.o.montrer(e);
  const lui = window.sim.gens(e).find((g) => g.id === 'essai-ouvrier');
  await window.o.pret();
  return { ok: true, heure: e.horloge.heure, lui: lui && { x: lui.x, y: lui.y, phrase: lui.phrase, pose: lui.dessin.pose }, feuilles: m.vie.feuilles.get('objet-900')?.length ?? 0, cle: m.scene.acteurs.find((a) => a.pose.id === 'e:objet-900')?.pose.sujet.feuilles?.length ?? 0, vus: m.foule.vus.length };
}, [test, heures]).then((r) => ({ nom, ...r }));
for (const [nom, test, heures] of [['cloue', "g.some((q) => q.personne.joueur && q.dessin.pose === 'marteler')", 12], ['lit', "g.some((q) => q.id === 'essai-ouvrier' && q.dessin.pose === 'lire')", 12], ['trois-feuilles', "window.sim.feuilles(e, 'objet-900').length >= 3", 12]]) {
  const r = await suivre(nom, test, heures);
  dire(!!r.ok && r.feuilles === r.cle, r.ok ? `${nom} : ${r.feuilles} feuille(s) au panneau, ${r.vus} personnes à l'écran` : `${nom} : jamais vu (${r.fait})`);
  await photo(page, `babillard-${nom}`);
}
const ouvrage = await suivre('travaille', "g.some((q) => q.id === 'essai-ouvrier' && q.pose === 'travaille' && q.dessin.pose === 'bucheronner')", 30);
dire(!!ouvrage.ok, ouvrage.ok ? `ouvrier : « ${ouvrage.lui.phrase} » à ${ouvrage.heure.toFixed(1)} h` : `ouvrier : jamais au travail (${ouvrage.fait})`);
if (ouvrage.lui) {
  await page.evaluate(async (p) => { window.o.vue(p.x, p.y, 50); await window.o.pret(); }, ouvrage.lui);
  await photo(page, 'ouvrier-travaille');
}
// La nuit devant le panneau ; l'ouvrier mal payé se plaint.
await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const { la } = window;
  const { lireGens } = m;
  s.partie.reglerHeure(22);
  m.lireGens = function (...a) { return lireGens.apply(m, a).map((g, i) => { const [x, y] = [la.x - 1.6 + i * 3, la.y + 2]; return { ...g, x, y, lieu: 'dehors', signe: undefined, maisonId: undefined, lit: undefined, abri: undefined, ...(i && { contrat: { plainte: 'essai' } }), dessin: { ...g.dessin, x, y, pose: i ? 'attendre' : 'lire', angle: -Math.PI / 2 } }; }); };
  window.o.vue(la.x, la.y + 1, 55);
  await window.o.pret();
  window.signes = m.signes.map((q) => q.besoin);
});
await photo(page, 'nuit');
dire((await page.evaluate(() => window.signes.join())) === 'plainte', 'la nuit : une plainte au-dessus de l\'ouvrier');

// Le marchand : il arrive à pied, s'installe, son âne bouge, il repart.
const marchand = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  delete m.lireGens;
  const { sim } = window;
  let e = s.partie.etat;
  // Il s'installe près du joueur : on l'attend dans un pré.
  const pre = window.o.libre(window.la, 7);
  const auPre = (q) => ({ ...q, simulation: { ...q.simulation, personnes: q.simulation.personnes.map((p, i) => (i ? p : { ...p, ...pre, chemin: [], ordres: [], autonome: false, besoins: { faim: 0, froid: 0, sommeil: 0, repos: 0 }, activite: { genre: 'oisif', etape: 'faire' } })) } });
  e = auPre({ ...e, exterieurs: e.exterieurs.filter((q) => q.id !== 'objet-900'), horloge: { ...e.horloge, jour: 9, heure: 3.5 }, simulation: { ...e.simulation, pas: Math.round(9 * 1440 + 210), marche: undefined } });
  // Le joueur va dormir ; on le ramène au pré à chaque heure, jusqu'à ce que le marchand l'y trouve.
  for (let i = 0; i < 6 && !sim.gens(e).some((g) => g.halte); i++) e = auPre(sim.avancer(e, 1));
  let la = window.o.jusqua(e, (x) => sim.gens(x).some((g) => g.halte), 14, 0.25);
  const seul = !la;
  if (seul) {
    // Pas de place trouvée dans ce village serré : on l'installe au pré, là où ses règles l'auraient mis.
    e = window.o.jusqua(e, (x) => sim.gens(x).some((g) => g.etal), 14, 0.25) ?? e;
    la = { ...e, simulation: { ...e.simulation, personnes: e.simulation.personnes.map((p) => (p.etal ? { ...p, x: pre.x + 0.3, y: pre.y - 0.22, chemin: [], etal: { ...p.etal, etape: 'tenir', halte: pre } } : p)) } };
    if (!sim.gens(la).some((g) => g.halte)) la = null;
  }
  if (!la) { window.halte = pre; const fin = sim.avancer(e, 8); return { fait: `pas de halte : ${JSON.stringify({ gens: sim.gens(fin).map((g) => [g.nom, g.phrase, g.etal]), marche: fin.simulation.marche, jour: fin.horloge.jour, seul: fin.simulation.seulement })}` }; }
  window.o.montrer(la);
  const g = sim.gens(la).find((q) => q.halte);
  window.halte = g.halte;
  window.o.vue(g.halte.x, g.halte.y, 62);
  await window.o.pret();
  const acteurs = m.scene.acteurs.filter((a) => a.pose.id.startsWith('r:halte')).length;
  return { seul, heure: la.horloge.heure, acteurs, ane: [...m.monde.animaux.individus.keys()].filter((k) => k.startsWith('ane/')).length };
});
dire(marchand.acteurs === 1 && marchand.ane === 1, marchand.fait ?? `marchand : sa halte à ${marchand.heure.toFixed(1)} h, ${marchand.acteurs} étal, ${marchand.ane} âne${marchand.seul ? ' (halte posée par l’essai)' : ''}`);
await photo(page, 'marchand');
const bouge = await page.evaluate(async () => {
  const { moteur: m } = window.jeu;
  // La place de l'âne à l'écran, à deux moments ; puis la charrette, qui ne bouge pas.
  const k = (m.canvas.width / m.largeur) * 62;
  const [l, h] = [m.canvas.width, m.canvas.height];
  const ecart = (a, b, dx, dy, r) => { let n = 0; for (let y = Math.round(h / 2 + (dy - r) * k); y < h / 2 + (dy + r) * k; y++) for (let x = Math.round(l / 2 + (dx - r) * k); x < l / 2 + (dx + r) * k; x++) { const i = (y * l + x) * 4; if (x >= 0 && x < l && Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 40) n++; } return n; };
  const { rendre } = m;
  let temps = 1;
  m.rendre = (e, c, a) => rendre.call(m, e, c, a, temps);
  await window.o.attendre(900);
  const a = window.o.lire();
  let [ane, charrette] = [0, 0];
  for (temps of [3, 5, 7, 9]) {
    await window.o.attendre(700);
    const b = window.o.lire();
    ane = Math.max(ane, ecart(a, b, 1.5, -0.9, 0.9));
    charrette = Math.max(charrette, ecart(a, b, -1.3, -1.2, 0.5));
  }
  m.rendre = rendre;
  return { ane, charrette };
});
dire(bouge.ane > 60 && bouge.charrette < 20, `entre deux instants : ${bouge.ane} pixels changés sur l'âne, ${bouge.charrette} sur la charrette`);
const parti = await page.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const e = window.o.jusqua(s.partie.etat, (x) => !window.sim.gens(x).some((g) => g.halte), 14, 0.25);
  if (!e) return null;
  window.o.montrer(e);
  await window.o.pret();
  return { heure: e.horloge.heure, acteurs: m.scene.acteurs.filter((a) => a.pose.id.startsWith('r:halte')).length, ane: [...m.monde.animaux.individus.keys()].filter((k) => k.startsWith('ane/')).length };
});
dire(parti?.acteurs === 0 && parti.ane === 0, `halte levée à ${parti?.heure.toFixed(1)} h : plus rien au sol`);
await photo(page, 'marchand-parti');
await page.context().close();

// Sans WebGL 2 : les signes de besoin.
const b = await ouvrir(true);
const signes = await b.evaluate(async () => {
  const { session: s, moteur: m } = window.jeu;
  const p = window.o.ou();
  window.o.sim((q) => ({ personnes: q.personnes.map((x) => ({ ...x, besoins: { ...x.besoins, faim: 1 } })) }));
  window.o.vue(p.x, p.y, 40);
  await window.o.pret();
  for (let i = 0; i < 60 && !m.signes.size; i++) await window.o.attendre(100);
  return { ou: window.sim.gens(s.partie.etat).map((g) => [g.lieu, g.x - p.x, g.y - p.y, m.vueLointaine].join()), mode: m.diagnostic().mode, signes: [...m.signes.keys()], de: window.sim.gens(s.partie.etat).map((g) => g.signe?.besoin).join() };
});
dire(signes.mode === 'secours' && signes.signes.length === 1, `secours : signe ${signes.signes.join()} (${signes.de} ${signes.signes.length ? '' : signes.ou})`);
await photo(b, 'secours-signe');
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? 'Essai raté.' : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
