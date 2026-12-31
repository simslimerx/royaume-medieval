import type { IdMetier } from '../../donnees/metiers';
import type { IdRessource } from '../../donnees/ressources';
import type { EtatJeu } from '../contrat';
import { peupler } from '../interface/morceaux';
import * as M from '../../modele';
import * as S from '../../simulation';
import { nouvellePersonne } from '../../simulation/gens';
import { type P, avecSim, batiTout, donner } from './ferme';

/**
 * Un domaine à ranger, pour les essais des entrepôts et des transporteurs (`tests/`, `scripts/essai-jeu.mjs`) : une halle avec deux bûchers, un tas de pierres et une
 * caisse, un grenier seul dehors, et du terrain dégagé autour. Le jeu lui-même ne s'en sert pas : ce fichier n'est pas dans la page.
 */
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
export interface Domaine { e: EtatJeu; o: P; halle: string; grenier: string; buchers: readonly string[]; caisse: string }
let base: Domaine | null = null;
/** Coin haut gauche du terrain dégagé : `o`. La halle va de (4, 4) à (14, 11) ; le grenier est en (22, 7). */
export function domaine(): Domaine {
  if (base) return base;
  let e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }));
  const d = M.carteDe(e)!.depart;
  const o = { x: Math.floor(d.x) - 4, y: Math.floor(d.y) - 2 };
  const [l, h] = [56, 44];
  const cases: M.Case[] = [];
  for (let y = o.y - 2; y <= o.y + h; y++) for (let x = o.x - 2; x <= o.x + l; x++) if (!M.estAMoi(e, x, y)) cases.push({ x, y });
  const a = M.agrandirTerrain(e, cases);
  if (a.ok) e = a.etat;
  const zone = { x0: o.x - 2, y0: o.y - 2, x1: o.x + l, y1: o.y + h };
  // Comme si l'on avait déjà tout coupé et arraché.
  const partis = M.blocsVisibles(e, zone).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.x > zone.x0 && s.x < zone.x1 && s.y > zone.y0 && s.y < zone.y1);
  e = { ...e, carte: { ...e.carte!, sauvages: [...e.carte!.sauvages, ...partis.map((s) => ({ id: s.id }))] } };
  const p = (x: number, y: number): P => ({ x: o.x + x, y: o.y + y });
  const coins = [p(4, 4), p(14, 4), p(14, 11), p(4, 11), p(4, 4)];
  for (let i = 1; i < coins.length; i++) e = ok(M.poserMur(e, coins[i - 1]!, coins[i]!, { genre: 'poteaux' })).etat;
  const halle = M.pieceSous(e, p(9, 8))!.maison.id;
  const poser = (type: string, x: number, y: number): string => { const avant = new Set(e.exterieurs.map((q) => q.id)); e = ok(M.poserExterieur(e, { type, point: p(x, y) })).etat; return e.exterieurs.find((q) => !avant.has(q.id))!.id; };
  const buchers = [poser('bucher', 6.5, 6), poser('bucher', 11.5, 6)];
  poser('tas_pierres', 6.5, 9.3);
  const grenier = poser('grenier_pilotis', 22, 7);
  e = ok(M.poserMeuble(e, { type: 'caisse', point: p(12, 9.3) })).etat;
  const caisse = e.meubles.at(-1)!.id;
  // Tout ce terrain est commun, comme dans une ancienne partie que l'on ouvre.
  const { terres: _terres, ...sim } = e.simulation!;
  e = ok(S.activerTerres({ ...e, simulation: { ...sim, pas: Math.max(1, sim.pas) } as never })).etat;
  base = { e: batiTout(e), o, halle, grenier, buchers, caisse };
  return base;
}
const NOMS = ['Colin', 'Aubin', 'Perrin', 'Josse', 'Guillot', 'Martin', 'Robin', 'Simon', 'Thibaut', 'Gautier'];
/** Quelqu'un à la solde du joueur, sans besoin de dormir ailleurs que là. */
// « Collecter tout seul » est ôté : l'essai porte sur ce que l'on transporte ou fabrique, pas sur ce qu'on ramasse dehors.
export function engagerA(e: EtatJeu, vocation: IdMetier, p: P, i = 0): EtatJeu {
  const q = { ...nouvellePersonne({ id: `ouvrier-${i}`, nom: NOMS[i % NOMS.length]!, statut: 'solde', vocation, metiers: { [vocation]: 1 }, x: p.x, y: p.y }), contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 0 } };
  return avecSim(e, { personnes: [...e.simulation!.personnes, q], collecte: { non: [...(e.simulation!.collecte?.non ?? []), q.id] } });
}
/** « Produire tout seul », pour tous ses gens : l'essai porte sur ce qu'ils fabriquent, pas sur qui le leur a demandé. */
export const quiProduisent = (e: EtatJeu): EtatJeu => avecSim(e, { fabrication: { ...e.simulation!.fabrication, oui: e.simulation!.personnes.filter((q) => q.statut === 'solde').map((q) => q.id) } });
/** De quoi vivre sans rien demander : l'essai ne porte que sur ce que l'on porte. Le joueur attend, l'âne reste à son piquet. */
export const sansSouci = (e: EtatJeu, ane = false): EtatJeu => {
  const r = S.reglerTriche(e, { allumee: true, sansBesoins: true, gensSansBesoins: true });
  const s = r.ok ? r.etat : e;
  return avecSim(s, { personnes: s.simulation!.personnes.map((q) => (q.statut === 'joueur' ? { ...q, autonome: false } : q)), ...(s.simulation!.attelage && { attelage: { ...s.simulation!.attelage, seul: ane } }) });
};
/** Rien par terre, et des comptes à jour : tout ce que l'on avait apporté est vendu. */
export function vider(e: EtatJeu): EtatJeu {
  const s = e.simulation!;
  const vendu: Partial<Record<IdRessource, number>> = { ...s.bilan.vendu };
  for (const x of s.stocks) for (const [r, q] of Object.entries(x.contenu) as [IdRessource, number][]) vendu[r] = (vendu[r] ?? 0) + q;
  return avecSim(e, { stocks: s.stocks.filter((x) => x.genre !== 'sol').map((x) => ({ ...x, contenu: {} })), bilan: { ...s.bilan, vendu } });
}
/** Garnit cette réserve, comptes compris. */
export function garnir(e: EtatJeu, objetId: string, r: IdRessource, q: number): EtatJeu {
  const s = e.simulation!;
  return avecSim(e, { stocks: s.stocks.map((x) => (x.objetId === objetId ? { ...x, contenu: { ...x.contenu, [r]: (x.contenu[r] ?? 0) + q } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, [r]: (s.bilan.recolte[r] ?? 0) + q } } });
}
/** Des tas de cette ressource, une charge et demie chacun, en rangées à partir d'ici. */
export function epandre(e: EtatJeu, r: IdRessource, q: number, p: P, parTas = 12): EtatJeu {
  let res = e;
  for (let i = 0, reste = q; reste > 0; i++, reste -= parTas) res = donner(res, r, Math.min(parTas, reste), { x: p.x + (i % 6) * 2.2, y: p.y + Math.floor(i / 6) * 2.2 });
  return res;
}
