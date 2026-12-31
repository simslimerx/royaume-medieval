/**
 * Prépare le village de la maquette, par les commandes du jeu : le même des deux côtés.
 *   node maquettes-toucher/source/preparer.mjs     -> maquettes-toucher/source/village.json { partie, lieux }
 * `lieux` : où se trouve chaque sorte de chose, en mètres, pour la page et pour l'inventaire.
 */
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { constantes } from '../../scripts/constantes.mjs';

const v = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true }, define: constantes({}) });
const lire = (x) => v.ssrLoadModule(x);
const [V, D, F, S, M, N, C, G, O] = await Promise.all(['/src/jeu/banc/village.ts', '/src/jeu/banc/domaine.ts', '/src/jeu/banc/ferme.ts', '/src/simulation/index.ts', '/src/modele/index.ts', '/src/modele/monde.ts', '/src/carte/index.ts', '/src/simulation/gens.ts', '/src/jeu/interface/magasin.ts'].map(lire));
M.brancherCarte(C.generateur, C.climatPour);
const ok = (quoi, r) => { if (!r.ok) throw new Error(`${quoi} : ${r.raison}`); return r.etat; };

// Une famille chez elle, le marchand à son étal, l'âne à son piquet.
let e = D.jusqua(V.unVillage(1), (x) => x.simulation.personnes.some((p) => p.etal?.etape === 'tenir'), 24 * 60);
const L = {};
const poser = (type, x, y, plus = {}) => { e = ok(type, M.poserExterieur(e, { type, point: { x, y }, ...plus })); return e.exterieurs.at(-1).id; };
const cases = (x0, y0, x1, y1) => { const l = []; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) l.push({ x, y }); return l; };

// Deux bandes rendues au pays : un arbre et un rocher sauvages se retrouvent juste hors de sa terre.
e = ok('rendre en haut', M.rendreTerrain(e, cases(80, 78, 123, 82)));
e = ok('rendre en bas', M.rendreTerrain(e, cases(80, 117, 123, 121)));

// L'enclos et ses moutons.
const clos = [{ x: 97, y: 102 }, { x: 106, y: 102 }, { x: 106, y: 109 }, { x: 97, y: 109 }];
e = ok('clôture', M.creerTraceObjet(e, { type: 'cloture_piquets', points: [...clos, clos[0]] }));
e = ok('portail', M.poserPortail(e, { traceId: e.traces.at(-1).id, ou: { x: 101.5, y: 109 } }));
poser('pommier', 95.3, 87);
poser('four_potier', 108.6, 94);
poser('banc_jardin', 105.8, 86);
poser('babillard', 103, 87.5);
poser('etal', 113.5, 94);
e = F.batiTout(e);
e = ok('enclos', S.creerEnclos(e, { x: 101, y: 105 }));
e = F.regler(e, { troupes: [F.troupe('mouton', 5)] });
// Un chemin, puis un champ.
const trait = [{ x: 94.5, y: 99 }, { x: 107, y: 99 }];
e = ok('chemin', M.peindreSol(e, M.casesPinceauSol(e, trait, 2), 'terre_battue', { trait, largeur: 2 }));
e = ok('champ', S.creerChamp(e, cases(109, 102, 112, 106), 'ble'));
// Ce qui n'est pas bâti : une hutte.
poser('hutte_branches', 110, 98.5);

const sim = (x) => { e = F.avecSim(e, x(e.simulation)); };
const pas = e.simulation.pas;
const quelquun = (id, nom, vocation, x, y, plus) => ({ ...G.nouvellePersonne({ id, nom, statut: plus.contrat ? 'solde' : 'libre', vocation, metiers: { [vocation]: 1 }, x, y }), ...plus });
const contrat = { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: pas };
sim((s) => ({
  personnes: [...s.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: 98.5, y: 95.5, chemin: [], ordres: [], activite: { genre: 'oisif', etape: 'faire' } } : p)),
    quelquun('ouvrier-aubin', 'Aubin', 'menuisier', 95.6, 95.6, { contrat }), quelquun('ouvrier-colin', 'Colin', 'paysan', 97, 99, { contrat }),
    quelquun('journalier-800', 'Mahé', 'macon', 94.5, 103.5, { venue: { etape: 'attendre', sortie: { x: 60, y: 100 }, depuis: pas, attente: { x: 94.5, y: 103.5 } } }),
    quelquun('messager-801', 'Le messager', 'copiste', 94.5, 107, { visite: { lettreId: 'lettre-0', etape: 'repartir', sortie: { x: 60, y: 107 }, depuis: pas } })],
  peche: { ...s.peche, collets: [{ id: 'collet-1', x: 106.6, y: 91.2, depuis: pas, usure: 0 }] },
  familles: { ...s.familles, familles: s.familles.familles, prochaine: 9e6 },
}));
e = F.donner(e, 'bois', 20, { x: 95.5, y: 90.8 });
e = { ...e, horloge: { ...e.horloge, vitesse: 0 } };

const g = S.gens(e);
const ou = (id) => { const p = g.find((x) => x.id === id); return { x: p.x, y: p.y }; };
const ext = (type) => { const p = e.exterieurs.find((x) => x.type === type); return { x: p.x, y: p.y }; };
const sauvages = N.sauvagesPres(e, { x0: 78, y0: 76, x1: 126, y1: 124 });
const sauvage = (sorte, dedans) => { const loin = (x) => Math.min(...e.maisons.map((m) => Math.hypot(m.x + 2.5 - x.x, m.y + 2.5 - x.y))) > 5; const s = sauvages.find((x) => x.sorte === sorte && loin(x) && M.estAMoi(e, x.x, x.y) === dedans); return s && { x: s.x, y: s.y }; };
const voisin = g.filter((x) => x.famille && x.lieu === 'dehors');
const maison = e.maisons.find((m) => !e.simulation.familles.familles.some((f) => f.maison?.id === m.id));
const ane = e.simulation.attelage.betes[0];
Object.assign(L, {
  moi: ou(S.ID_JOUEUR), ouvrier: ou('ouvrier-aubin'), 'ouvrier-chemin': ou('ouvrier-colin'), voisin: voisin.map((x) => ({ x: x.x, y: x.y, nom: x.nom })), marchand: ou(g.find((x) => x.etal).id), journalier: ou('journalier-800'), messager: ou('messager-801'),
  ane: { x: ane.x, y: ane.y }, enclos: { x: 101.5, y: 105.5 }, 'arbre-dehors': sauvage('arbre', false), 'arbre-chez-soi': sauvage('arbre', true), 'rocher-dehors': sauvage('rocher', false), 'rocher-chez-soi': sauvage('rocher', true), 'buisson-dehors': sauvage('buisson', false),
  pommier: ext('pommier'), champ: { x: 111, y: 104.5 }, banc: ext('banc_jardin'), babillard: ext('babillard'), etal: ext('etal'), atelier: ext('four_potier'), puits: ext('puits'), chantier: ext('hutte_branches'), cloture: { x: 97, y: 106.5 }, chemin: { x: 104, y: 99 },
  tas: { x: 95.5, y: 90.8 }, collet: { x: 106.6, y: 91.2 }, herbe: { x: 95.2, y: 93.2 }, maison: { x: 86.5, y: 88.6 }, meuble: M.poseMonde(e, e.meubles.find((m) => m.maisonId === maison.id && m.type === 'foyer')), mur: { x: 84, y: 87.5 }, charrette: ext('charrette'),
});
const p = new O.Partie(e);
p.nom = 'Clairval';
writeFileSync(new URL('village.json', import.meta.url), JSON.stringify({ partie: p.instantane(), lieux: L }));
console.log(JSON.stringify(L, null, 1), p.instantane().length, e.horloge, e.maisons.map((m) => [m.id, m.x, m.y]), S.alertes(e).map((a) => a.id));
await v.close();
process.exit(0);
