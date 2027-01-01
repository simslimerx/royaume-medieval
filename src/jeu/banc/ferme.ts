import { toutCommun } from './commun';
import type { EtatJeu } from '../contrat';
import { peupler } from '../interface/morceaux';
import * as M from '../../modele';
import * as S from '../../simulation';
import type { IdRessource } from '../../donnees/ressources';
import type { IdMetier } from '../../donnees/metiers';
import { nouvellePersonne } from '../../simulation/gens';
import { numeros } from '../../modele/etat';
import { versLocal, versMonde } from '../../modele/geometrie';
import { numeroteur } from '../../modele/murs';
import type { PlanMaison } from '../../modele/plan';
import { versMurs } from '../../modele/pont';
import { installerBati } from '../../modele/retouches';
import { toutEstFait } from '../../simulation/chantiers';
import { fermer, ouvrir } from '../../simulation/monde';
import { accorder } from '../../simulation/temps';

/**
 * Une ferme toute bâtie, pour les essais des troupeaux (`tests/`, `scripts/essai-jeu.mjs`, `scripts/mesure-troupeaux.mjs`) : un enclos, une étable qui le touche, une meule, et
 * des gens à la solde du joueur. Le jeu lui-même ne s'en sert pas : ce fichier n'est pas dans la page.
 */
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
/** Finit d'un coup tout ce qui est posé. */
export { pret as batiTout };
function pret(e: EtatJeu): EtatJeu {
  const m = ouvrir(e);
  toutEstFait(m);
  accorder(m);
  return fermer(m);
}
/** Une pièce de planches et de chaume, d'un coin à l'autre. */
export function batirPiece(etat: EtatJeu, a: P, b: P): EtatJeu {
  const n = numeros(etat);
  const [id, pieceId] = [n.id('maison'), n.id('piece')];
  const d = versLocal({ ...a, angle: 0 }, b);
  const plan: PlanMaison = { id, ...versMonde({ ...a, angle: 0 }, { x: 0, y: 0 }), angle: 0, toit: 'chaume', graine: n.graine(id), ouvertures: [], pieces: [{ id: pieceId, sol: 'terre_battue', mur: 'bois', contour: [{ x: 0, y: 0 }, { x: d.x, y: 0 }, { x: d.x, y: d.y }, { x: 0, y: d.y }] }] };
  return ok(installerBati(etat, versMurs(plan, numeroteur(n))!, n, null)).etat;
}
export type P = { x: number; y: number };
export const avecSim = (e: EtatJeu, s: Partial<S.Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
export const el = (e: EtatJeu): S.EtatElevage => e.simulation!.elevage!;
export const enclos = (e: EtatJeu, i = 0): S.Enclos => el(e).enclos[i]!;
export const regler = (e: EtatJeu, o: Partial<S.Enclos>, i = 0): EtatJeu => avecSim(e, { elevage: { ...el(e), enclos: el(e).enclos.map((x, k) => (k === i ? { ...x, ...o } : x)) } });
export const vue = (e: EtatJeu, i = 0): S.VueEnclos => S.lireElevage(e)!.enclos[i]!;
export const auJour = (e: EtatJeu, jour: number, heure = 7): EtatJeu => ({ ...avecSim(e, { pas: jour * 1440 + heure * 60 }), horloge: { ...e.horloge, jour, heure } });
export const alerte = (e: EtatJeu, id: string): S.Alerte | undefined => S.alertes(e).find((a) => a.id.startsWith(`${id}:`));
export const troupe = (espece: S.EspeceElevage, adultes: number, o: Partial<S.Troupe> = {}): S.Troupe => ({ espece, adultes, faim: 0, etat: 1, ...o });
/** Posé là, et inscrit dans les comptes. */
export function donner(e: EtatJeu, r: IdRessource, q: number, p: P): EtatJeu {
  const s = e.simulation!;
  return avecSim(e, { stocks: [...s.stocks, { id: `essai-${r}-${s.stocks.length}-${s.pas}`, genre: 'sol', x: p.x, y: p.y, contenu: { [r]: q } }], bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, [r]: (s.bilan.recolte[r] ?? 0) + q } } });
}
/** Remplit une réserve posée, comptes compris. */
export function remplir(e: EtatJeu, type: string, r: IdRessource, q: number): EtatJeu {
  const s = e.simulation!;
  const id = [...e.exterieurs, ...e.meubles].find((x) => x.type === type)!.id;
  return avecSim(e, { stocks: s.stocks.map((x) => (x.objetId === id ? { ...x, contenu: { ...x.contenu, [r]: (x.contenu[r] ?? 0) + q } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, [r]: (s.bilan.recolte[r] ?? 0) + q } } });
}
export function engager(e: EtatJeu, metier: IdMetier, p: P, id = `ouvrier-${metier}`): EtatJeu {
  const q = { ...nouvellePersonne({ id, nom: 'Aubin', statut: 'solde', vocation: metier, metiers: { [metier]: 1 }, x: p.x, y: p.y }), contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 0 } };
  return avecSim(e, { personnes: [...e.simulation!.personnes, q], fabrication: { ...e.simulation!.fabrication, oui: [...(e.simulation!.fabrication?.oui ?? []), id] } });
}
/** Du bois près du feu et du pain sous le toit : l'essai ne porte que sur les bêtes. */
export const nourrir = (f: Ferme, e: EtatJeu, pain = 400): EtatJeu => donner(donner(e, 'pain', pain, { x: f.o.x + f.l + 9.5, y: f.o.y + 4.6 }), 'bois', 120, { x: f.o.x + f.l + 10.5, y: f.o.y + 4.6 });
/** Plus une botte nulle part, ni foin ni paille : tout est vendu, comptes compris. */
export function sansFourrage(e: EtatJeu): EtatJeu {
  const s = e.simulation!;
  const n = (r: 'paille' | 'fourrage'): number => s.stocks.reduce((k, x) => k + (x.contenu[r] ?? 0), 0);
  const { vendu } = s.bilan;
  return avecSim(e, { stocks: s.stocks.map((x) => { const { paille: _p, fourrage: _f, ...contenu } = x.contenu; return { ...x, contenu }; }), bilan: { ...s.bilan, vendu: { ...vendu, ...Object.fromEntries((['paille', 'fourrage'] as const).filter((r) => n(r) > 0).map((r) => [r, (vendu[r] ?? 0) + n(r)])) } } });
}
export interface Ferme { e: EtatJeu; o: P; milieu: P; l: number; h: number }
const bases = new Map<string, EtatJeu>();
/** Un enclos de `l` sur `h` m ; au-dessus, une étable de `etable` m sur 4, dont la porte donne dans l'enclos ; une meule de foin contre la clôture. */
export function ferme({ l = 20, h = 20, etable = 7, meule = true, taille = 'petite' as 'petite' | 'moyenne', graine = 1 } = {}): Ferme {
  const cle = `${taille}/${graine}`;
  let e = bases.get(cle);
  if (!e) bases.set(cle, (e = peupler(M.nouvellePartieCarte({ taille, graine }))));
  const d = M.carteDe(e)!.depart;
  const o = { x: Math.floor(d.x) + 8, y: Math.floor(d.y) + 12 };
  const cases: M.Case[] = [];
  for (let y = o.y - 8; y <= o.y + h + 12; y++) for (let x = o.x - 8; x <= o.x + l + 18; x++) if (!M.estAMoi(e, x, y)) cases.push({ x, y });
  if (cases.length) e = { ...toutCommun(ok(M.agrandirTerrain(e, cases)).etat) };
  // Le bois d'abord : rien ne gêne plus ni la clôture, ni les murs.
  const zone = { x0: o.x - 6, y0: o.y - 8, x1: o.x + l + 14, y1: o.y + h + 6 };
  for (const { bx, by } of M.blocsVisibles(e, zone)) for (const s of M.sauvagesDuBloc(e, bx, by)) if (s.x > zone.x0 && s.x < zone.x1 && s.y > zone.y0 && s.y < zone.y1) { const r = M.enleverSauvage(e, s.id); if (r.ok) e = r.etat; }
  if (etable) {
    const a = { x: o.x + 1, y: o.y - 5 };
    e = batirPiece(e, a, { x: a.x + etable, y: a.y + 4 });
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: a.x + etable / 2, y: a.y + 4 }, 1, 1.5, 'porte_planches')).etat;
    e = ok(M.poserMeuble(e, { type: 'ratelier_foin', point: { x: a.x + 1.4, y: a.y + 0.5 }, angle: 0 })).etat;
  }
  // La clôture part d'un coin de l'étable et revient à l'autre : son mur ferme l'enclos, et sa porte y donne.
  const tour = [{ x: o.x + l, y: o.y - 1 }, { x: o.x + l, y: o.y + h }, { x: o.x, y: o.y + h }, { x: o.x, y: o.y - 1 }];
  const points = etable ? [{ x: o.x + 1 + etable, y: o.y - 1 }, ...tour, { x: o.x + 1, y: o.y - 1 }] : [...tour, tour[0]!];
  e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points })).etat;
  e = ok(M.poserPortail(e, { traceId: e.traces.at(-1)!.id, ou: { x: o.x + l / 2, y: o.y + h } })).etat;
  // Le logis de ceux qui y travaillent, avec un feu et deux lits : personne n'a froid pendant l'essai.
  const c = { x: o.x + l + 7, y: o.y + 1 };
  e = batirPiece(e, c, { x: c.x + 5, y: c.y + 5 });
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: c.x + 2.5, y: c.y + 5 }, 1)).etat;
  e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: c.x + 2.5, y: c.y + 0.9 }, angle: 0 })).etat;
  for (const x of [0.8, 4.2]) e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: c.x + x, y: c.y + 1.6 }, angle: 0 })).etat;
  if (meule) e = ok(M.poserExterieur(e, { type: 'meule_foin', point: { x: o.x + l + 3, y: o.y + 4 } })).etat;
  if (meule) e = ok(M.poserExterieur(e, { type: 'meule_foin', point: { x: o.x + l + 3, y: o.y + 8 } })).etat;
  e = pret(e);
  const milieu = { x: o.x + l / 2, y: o.y + h / 2 };
  return { e: ok(S.creerEnclos(e, milieu)).etat, o, milieu, l, h };
}
/** Un second enclos, nu, dont le coin est en `o` : le terrain et le portail avec. */
export function autreEnclos(e: EtatJeu, o: P, l: number, h: number): EtatJeu {
  const cases: M.Case[] = [];
  for (let y = o.y - 2; y <= o.y + h + 2; y++) for (let x = o.x - 2; x <= o.x + l + 2; x++) if (!M.estAMoi(e, x, y)) cases.push({ x, y });
  if (cases.length) e = toutCommun(ok(M.agrandirTerrain(e, cases)).etat);
  e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [o, { x: o.x + l, y: o.y }, { x: o.x + l, y: o.y + h }, { x: o.x, y: o.y + h }, o] })).etat;
  e = pret(ok(M.poserPortail(e, { traceId: e.traces.at(-1)!.id, ou: { x: o.x + l / 2, y: o.y + h } })).etat);
  return ok(S.creerEnclos(e, { x: o.x + l / 2, y: o.y + h / 2 })).etat;
}
