import { sorteRiche } from '../../donnees/richesses-meubles';
import { MEUBLES } from '../../donnees/meubles';
import { partRepandue } from '../../rendu/lumieres';
import { batis } from '../../modele/etat';
import { meublesEnBas } from '../../modele/etages-maison';
import type { PlanMaison } from '../../modele/plan';
import type { Lumiere, Vec } from '../../rendu/contrat';
import { envPourHeure } from '../../rendu/env';
import { tourner } from '../../rendu/formes';
import { creerMeuble } from '../../rendu/meubles';
import type { EtatJeu, MeublePose } from '../contrat';

/** Où se trouve chaque meuble, et combien chaque pièce reçoit de lumière. Géométrie pure. */

export interface PlaceMeuble {
  meuble: MeublePose;
  maison: PlanMaison | null;
  pieceId: string | null;
  /** Position et angle dans le monde. */
  x: number;
  y: number;
  angle: number;
  /** Objet mural sans mur : par terre, éteint. */
  decroche?: boolean;
}

export interface Repartition {
  places: PlaceMeuble[];
  /** Par maison, la puissance lumineuse (somme de rayon² × intensité) de chaque pièce, dans l'ordre de ses pièces. */
  puissances: Map<string, number[]>;
}

/** Point dans un polygone convexe ou non (règle pair-impair). */
export function contient(poly: readonly Vec[], p: Vec): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
}

export function versMonde(m: { x: number; y: number; angle: number }, p: Vec): Vec {
  const q = tourner(p, m.angle);
  return { x: m.x + q.x, y: m.y + q.y };
}

/** Feux maçonnés dont le conduit sort du toit, et fume. */
export const A_CONDUIT: ReadonlySet<string> = new Set(['atre_pierre', 'cheminee_calcaire']);

const ENV = envPourHeure(0);
const puissances = new WeakMap<MeublePose, number>();

/** Somme de rayon² × intensité des lumières d'un meuble : c'est elle qui fait la clarté d'une pièce (voir `clarte`). */
export function puissanceDe(m: MeublePose): number {
  if (!MEUBLES[m.type]?.lumiere) return 0;
  let p = puissances.get(m);
  if (p === undefined) {
    const lumieres: Lumiere[] = creerMeuble(m.type, 0, 0, 0, { graine: m.graine, modele: m.modele }).flatMap((o) => o.lumieres?.(ENV) ?? []);
    p = lumieres.reduce((s, l) => s + l.rayon ** 2 * l.intensite * partRepandue(l), 0);
    puissances.set(m, p);
  }
  return p;
}

/** Un paravent arrête la lumière : il en reste peu de répandue dans toute la pièce, sinon son ombre ne se verrait pas. */
const DERRIERE_UN_PARAVENT = 0.15;
export function repartir(etat: Pick<EtatJeu, 'maisons' | 'enceintes' | 'meubles'>, decroches: ReadonlySet<string> = new Set(), eteints: ReadonlySet<string> = new Set()): Repartition {
  // Les meubles d'une maison rouverte restent à leur place, dans le repère de son enceinte.
  const maisons = new Map(batis(etat).map((m) => [m.id, m]));
  const lumiere = new Map(batis(etat).map((m) => [m.id, m.pieces.map(() => 0)]));
  const coupees = new Map<number[], Set<number>>();
  const places = meublesEnBas(etat.meubles).map((meuble): PlaceMeuble => {
    const decroche = decroches.has(meuble.id) ? { decroche: true } : {};
    const maison = (meuble.maisonId !== null && maisons.get(meuble.maisonId)) || null;
    if (!maison) return { meuble, maison: null, pieceId: null, x: meuble.x, y: meuble.y, angle: meuble.angle, ...decroche };
    const i = maison.pieces.findIndex((p) => contient(p.contour, meuble));
    if (i >= 0 && !decroche.decroche && !eteints.has(meuble.id)) lumiere.get(maison.id)![i]! += puissanceDe(meuble);
    if (i >= 0 && sorteRiche(meuble.type)?.famille === 'paravent') { const l = lumiere.get(maison.id)!; coupees.set(l, (coupees.get(l) ?? new Set()).add(i)); }
    return { meuble, maison, pieceId: maison.pieces[i]?.id ?? null, ...versMonde(maison, meuble), angle: maison.angle + meuble.angle, ...decroche };
  });
  for (const [l, pieces] of coupees) for (const i of pieces) l[i]! *= DERRIERE_UN_PARAVENT;
  return { places, puissances: lumiere };
}

/** Enveloppe convexe (marche d'Andrew). */
export function enveloppe(points: readonly Vec[]): Vec[] {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const demi = (liste: Vec[]): Vec[] => {
    const r: Vec[] = [];
    for (const q of liste) {
      while (r.length > 1) {
        const a = r[r.length - 2]!;
        const b = r[r.length - 1]!;
        if ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) > 0) break;
        r.pop();
      }
      r.push(q);
    }
    r.pop();
    return r;
  };
  return [...demi(p), ...demi(p.reverse())];
}
