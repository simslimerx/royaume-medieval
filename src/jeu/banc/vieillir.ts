import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { DEBUTS_ETAT, MATIERE_DU_MUR } from '../../simulation/donnees/demeures';
import { tenirMaisons } from '../../simulation/maisons-temps';
import { fermer, ouvrir } from '../../simulation/monde';
import { accorder } from '../../simulation/temps';
import { ajouter, aNiveau, fini, logis, monter } from './etages';
import { type P, auJour, avecSim, batiTout, batirPiece, donner, engager } from './ferme';

/** Un village qui vieillit, pour la vue `vieillir` (`scripts/essai-jeu.mjs`) et les essais. Ce fichier n'est pas dans la page. */
const ok = (r: { ok: true; etat: EtatJeu } | { ok: false; raison: string }): EtatJeu => { if (!r.ok) throw new Error(`refusé : ${r.raison}`); return r.etat; };
/** Le sol qui va avec chaque mur : les quatre façons de s'user se voient. */
const SOLS: Readonly<Record<string, string>> = { torchis: 'terre_battue', bois: 'bois', colombages: 'bois', brique: 'brique', pierre: 'pierre', pierre_taille: 'pierre', marbre: 'marbre' };
const TOITS: Readonly<Record<string, string>> = { torchis: 'chaume', bois: 'bardeaux', colombages: 'tuiles', brique: 'tuiles', pierre: 'tuiles_brunes', pierre_taille: 'ardoise', marbre: 'tuiles_vernissees' };
export interface Rue { e: EtatJeu; /** Le milieu de chaque maison, par mur ; et `l`, `tour`. */ ou: Readonly<Record<string, P>>; ids: Readonly<Record<string, string>> }

let rue: Rue | null = null;
/** Une maison de chaque matière, meublée ; une en L, et une tour à étage et grenier. Toutes neuves. */
export function rueNeuve(): Rue {
  if (rue) return rue;
  const L = logis({ l: 5, h: 4, mur: 'torchis', lit: true });
  const { caravane: _c, ...sans } = L.e.simulation!;
  let e: EtatJeu = { ...L.e, simulation: sans, maisons: L.e.maisons.filter((h) => h.id === L.id), meubles: L.e.meubles.filter((f) => f.maisonId === L.id) };
  if (sans.attelage) { const { attelage: _a, ...nu } = e.simulation!; e = { ...e, simulation: nu }; }
  const [ou, ids]: [Record<string, P>, Record<string, string>] = [{}, {}];
  const O = { x: L.o.x - 22, y: L.o.y - 8 };
  const meubler = (o: P, l: number): void => { for (const [type, x, y] of [['lit_planches', 0.95, 1.5], ['table_bois', l - 1.6, 2.9], ['coffre', l - 1, 0.75]] as const) e = ok(M.poserMeuble(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 })); };
  const batir = (nom: string, o: P, l: number, h: number, mur: string): void => {
    e = batirPiece(e, o, { x: o.x + l, y: o.y + h });
    const id = M.pieceSous(e, { x: o.x + 1, y: o.y + 1 })!.maison.id;
    e = ok(M.changerToit(ok(M.changerMateriauMur(e, id, mur)), id, TOITS[mur]!));
    e = ok(M.changerSol(e, id, M.pieceSous(e, { x: o.x + 1, y: o.y + 1 })!.piece.id, SOLS[mur]!));
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + l / 2, y: o.y + h }, 1, 1, 'porte_planches'));
    e = ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: o.x + l / 2, y: o.y }, 1, 0.9, 'volet_bois'));
    [ou[nom], ids[nom]] = [{ x: o.x + l / 2, y: o.y + h / 2 }, id];
  };
  e = { ...e, maisons: [], meubles: [], exterieurs: [], traces: [] };
  Object.keys(MATIERE_DU_MUR).forEach((mur, i) => { const o = { x: O.x + (i % 4) * 11, y: O.y + Math.floor(i / 4) * 10 }; batir(mur, o, 5.5, 4.5, mur); meubler(o, 5.5); });
  const l = { x: O.x + 33, y: O.y + 10 };
  batir('l', l, 6, 4, 'pierre');
  batir('aile', { x: l.x, y: l.y + 4 }, 3, 4, 'pierre');
  const t = { x: O.x + 11, y: O.y + 21 };
  batir('tour', t, 6, 6, 'colombages');
  e = batiTout(e);
  let T = { e, id: ids['tour']!, o: t };
  T = monter(ajouter(ajouter(T, 1), M.GRENIER), { point: { x: t.x + 1, y: t.y + 1 } });
  T = fini({ ...T, e: aNiveau(T.e, 1, (v) => M.poserMeuble(v, { type: 'lit_planches', point: { x: t.x + 4.6, y: t.y + 1.8 }, angle: 0 })) });
  e = S.avancer(T.e, 1);
  e = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: O.x + 26, y: O.y + 24, chemin: [] } : p)) } };
  ou['l'] = { x: l.x + 3, y: l.y + 4 };
  ids['l'] = M.pieceSous(e, { x: l.x + 1, y: l.y + 1 })!.maison.id;
  return (rue = { e, ou, ids });
}
/** Toutes ces maisons à cet état : 0 neuves, 1 patinées, 2 usées, 3 délabrées. Leurs toits suivent. */
export function rueAgee(age: 0 | 1 | 2 | 3): EtatJeu {
  const { e } = rueNeuve();
  const jour = Math.floor(M.jourDe(e));
  const s = e.simulation!;
  return avecSim(e, {
    demeures: { ...s.demeures!, incidents: { depuis: jour, visites: {}, liste: [], debris: [] }, soins: e.maisons.map((h) => ({ id: h.id, usure: DEBUTS_ETAT[age]! + (age ? 0.1 : 0), soin: jour, attend: jour, pieces: h.pieces.map((p) => p.id) })) },
    ...(s.usure && { usure: { ...s.usure, toits: s.usure.toits.map((x) => ({ ...x, etat: [1, 0.7, 0.4, 0.15][age]!, trous: age === 3 ? 2 : 0 })) } }),
  });
}
/** Toutes tombées, depuis tant de jours. */
export function rueTombee(jours = 0): EtatJeu {
  const vieux = rueAgee(3);
  const s = vieux.simulation!.demeures!;
  const jour = Math.floor(M.jourDe(vieux)) + 1;
  const m = ouvrir(auJour(avecSim(vieux, { demeures: { ...s, soins: s.soins.map((x) => ({ ...x, usure: 1 - 1e-7 })) } }), jour, 0));
  tenirMaisons(m);
  accorder(m, true);
  const e = auJour(fermer(m), jour, 10);
  const d = e.simulation!.demeures!;
  return avecSim(e, { demeures: { ...d, ruines: d.ruines.map((r) => ({ ...r, jour: Math.max(0, r.jour - jours) })) } });
}
/** Comme `rueTombee`, mais plus tard : le calendrier avance vraiment de tant d'années, à la même saison. */
export const friche = (ans: number): EtatJeu => { const e = rueTombee(); return auJour(e, Math.floor(M.jourDe(e)) + ans * 48, 10); };
/** De quoi réparer, et deux ouvriers. */
export function avecGens(e: EtatJeu): EtatJeu {
  const p = e.simulation!.personnes[0]!;
  let r = engager(engager(e, 'paysan', { x: p.x + 2, y: p.y }, 'gens-a'), 'paysan', { x: p.x + 3, y: p.y }, 'gens-b');
  (['argile', 'paille', 'osier', 'bois', 'planches', 'pierre', 'chaux'] as const).forEach((x, i) => { r = donner(r, x, 120, { x: p.x - 4 + i * 1.5, y: p.y + 4 }); });
  return r;
}
/** Des souris et une fenêtre cassée dans la maison de torchis. */
export function avecEnnuis(): EtatJeu {
  const e = rueAgee(1);
  const { ids } = rueNeuve();
  const d = e.simulation!.demeures!;
  const jour = Math.floor(M.jourDe(e));
  return avecSim(e, { demeures: { ...d, incidents: { ...d.incidents!, liste: (['souris', 'vitre', 'fumee', 'neige'] as const).map((quoi, i) => ({ id: `incident-${i}`, quoi, maisonId: ids[i === 3 ? 'bois' : 'torchis']!, jour, fait: 0 })) } } });
}
