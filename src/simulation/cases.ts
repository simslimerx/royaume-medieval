import type { IdRessource } from '../donnees/ressources';
import type { Contenu } from './contrat';
import { entrees, quantite } from './monde';

/**
 * Les cases d'un rangement (`capacite.cases`) : chacune ne garde qu'une sorte. On n'enregistre que le CHOIX du joueur (`simulation.cases`) ; ce que contient
 * chaque case se déduit du contenu du rangement, qui reste un seul stock comme les autres. Rien ne peut donc se perdre ni se compter deux fois.
 */

/** Pour chaque case, la ressource choisie ; null : libre. */
export type ChoixCases = readonly (IdRessource | null)[];
export interface Case { choix: IdRessource | null; ressource: IdRessource | null; quantite: number }
const PETIT = 1e-6;
/** Combien de cases libres prend ce que ses propres cases ne tiennent pas. */
const debord = (q: number, siennes: number, par: number): number => Math.ceil(Math.max(0, q - siennes * par) / par - PETIT);
const combien = (choix: ChoixCases, r: IdRessource | null): number => choix.reduce((n, c) => n + (c === r ? 1 : 0), 0);

/** Range ce contenu : d'abord les cases faites pour cela, puis les libres, dans l'ordre où les choses sont arrivées. `reste` : ce qui n'y tient plus, après un changement de choix. */
export function repartirCases(contenu: Contenu, choix: ChoixCases, par: number): { cases: Case[]; reste: Contenu } {
  const cases = choix.map((c): Case => ({ choix: c, ressource: null, quantite: 0 }));
  const reste: Partial<Record<IdRessource, number>> = {};
  for (const [r, q] of entrees(contenu)) {
    let n = q;
    for (const mienne of [true, false]) for (const c of cases) {
      if (n <= PETIT) break;
      if (mienne ? c.choix !== r : c.choix !== null || c.ressource !== null) continue;
      const mis = Math.min(par, n);
      [c.ressource, c.quantite] = [r, mis];
      n -= mis;
    }
    if (n > PETIT) reste[r] = n;
  }
  return { cases, reste };
}
/** Ce que ces cases garderaient de cette ressource, toutes les libres pour elle ; 0 : elles n'en veulent pas. */
export const contenanceCases = (choix: ChoixCases, par: number, r: IdRessource): number => (combien(choix, r) + combien(choix, null)) * par;
/** La place qui reste pour cette ressource. */
export function placeCases(contenu: Contenu, choix: ChoixCases, par: number, r: IdRessource): number {
  let libres = combien(choix, null);
  for (const [x, q] of entrees(contenu)) if (x !== r) libres -= debord(q, combien(choix, x), par);
  return Math.max(0, (combien(choix, r) + Math.max(0, libres)) * par - quantite(contenu, r));
}

/** Relit une sauvegarde : ce qui est illisible est laissé. Plus rien de choisi : absent. */
export function relireCases(v: unknown, ressources: object): Readonly<Record<string, ChoixCases>> | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const l = Object.entries(v).flatMap(([id, x]): [string, ChoixCases][] => {
    if (!id || !Array.isArray(x) || x.length > 50) return [];
    const choix = x.map((r) => (typeof r === 'string' && Object.hasOwn(ressources, r) ? (r as IdRessource) : null));
    return choix.some((r) => r !== null) ? [[id, choix]] : [];
  });
  return l.length ? Object.fromEntries(l) : undefined;
}
