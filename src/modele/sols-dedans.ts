import { COTE_DALLE, type Masque } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { decouper } from './faces';
import { aire, contient, distance, intersection, versLocal, versMonde } from './geometrie';
import { type PlanMaison, SANS_SOL, type SolPeint, estEnMurs } from './plan';
import { contourSalle } from './segments-graphe';

/**
 * Sol peint dedans : des morceaux d'un autre sol, par-dessus celui de la pièce. Il appartient à la maison et vit dans son repère :
 * il bouge, tourne, se copie et se garde en plan avec elle. Une case suit la pièce où tombe son centre, donc une cloison qu'on ajoute
 * ou qu'on retire ne la dérange pas.
 */

const K = COTE_DALLE;
/** Cases d'une maison en cours de changement : numéro de case, et son sol. */
export type Carreaux = Map<number, string>;
const D = 1 << 14;
export const cleCase = (x: number, y: number): number => (x + D / 2) * D + y + D / 2;
export const caseDe = (cle: number): { x: number; y: number } => ({ x: Math.floor(cle / D) - D / 2, y: (cle % D) - D / 2 });
export const centreCase = (x: number, y: number): Vec => ({ x: (x + 0.5) * K, y: (y + 0.5) * K });
export const caseEn = (p: Vec): { x: number; y: number } => ({ x: Math.floor(p.x / K), y: Math.floor(p.y / K) });
const carreau = (x: number, y: number): Vec[] => [{ x: x * K, y: y * K }, { x: (x + 1) * K, y: y * K }, { x: (x + 1) * K, y: (y + 1) * K }, { x: x * K, y: (y + 1) * K }];

export function lireCarreaux(dalles: readonly SolPeint[] | undefined): Carreaux {
  const res: Carreaux = new Map();
  for (const d of dalles ?? []) d.cases.lignes.forEach((l, j) => { for (let i = 0; i < l.length; i += 2) for (let x = l[i]!; x < l[i + 1]!; x++) res.set(cleCase(d.x + x, d.y + j), d.sol); });
  return res;
}
/** Toujours la même écriture pour les mêmes cases : un masque serré par sol, dans l'ordre des noms. */
export function ecrireCarreaux(carreaux: ReadonlyMap<number, string>): SolPeint[] {
  const parSol = new Map<string, { x: number; y: number }[]>();
  for (const [k, sol] of carreaux) {
    const l = parSol.get(sol);
    if (l) l.push(caseDe(k));
    else parSol.set(sol, [caseDe(k)]);
  }
  return [...parSol].sort(([a], [b]) => (a < b ? -1 : 1)).map(([sol, cases]): SolPeint => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of cases) [x0, y0, x1, y1] = [Math.min(x0, c.x), Math.min(y0, c.y), Math.max(x1, c.x + 1), Math.max(y1, c.y + 1)];
    const lignes = Array.from({ length: y1 - y0 }, (): number[] => []);
    for (const c of cases.sort((a, b) => a.y - b.y || a.x - b.x)) {
      const l = lignes[c.y - y0]!;
      if (l[l.length - 1] === c.x - x0) l[l.length - 1]!++;
      else l.push(c.x - x0, c.x - x0 + 1);
    }
    return { sol, x: x0, y: y0, cases: { largeur: x1 - x0, hauteur: y1 - y0, lignes } satisfies Masque };
  });
}
/** La maison avec ces cases ; elle-même si rien ne change. */
export function avecCarreaux<T extends PlanMaison>(m: T, carreaux: ReadonlyMap<number, string>): T {
  const avant = lireCarreaux(m.dalles);
  if (avant.size === carreaux.size && [...avant].every(([k, sol]) => carreaux.get(k) === sol)) return m;
  const { dalles: _dalles, ...reste } = m;
  return (carreaux.size ? { ...reste, dalles: ecrireCarreaux(carreaux) } : reste) as T;
}

/** Endroit d'une maison qui a un sol : une pièce, ou une pièce rouverte dont le sol attend (`ouverte`). */
export interface LieuSol {
  /** Salle, ou pièce d'une vieille maison. */
  id: string;
  /** Sol de base. */
  sol: string;
  /** Morceaux convexes, dans le repère de la maison. */
  formes: readonly (readonly Vec[])[];
  ouverte?: true;
}
const lieux = new WeakMap<PlanMaison, LieuSol[]>();
export function lieuxSol(m: PlanMaison): LieuSol[] {
  let r = lieux.get(m);
  if (!r) {
    const parSalle = new Map<string, LieuSol & { formes: (readonly Vec[])[] }>();
    for (const p of m.pieces) {
      if (p.sol === SANS_SOL) continue;
      const id = p.salle ?? p.id;
      const l = parSalle.get(id);
      if (l) l.formes.push(p.contour);
      else parSalle.set(id, { id, sol: p.sol, formes: [p.contour] });
    }
    r = [...parSalle.values(), ...(m.souvenirs ?? []).filter((s) => s.sol !== SANS_SOL).map((s): LieuSol => ({ id: s.id, sol: s.sol, formes: decouper(s.contour), ouverte: true }))];
    lieux.set(m, r);
  }
  return r;
}
export const dansLieu = (l: LieuSol, p: Vec): boolean => l.formes.some((f) => contient(f, p));
/** Le premier endroit qui contient ce point (repère de la maison). */
export const lieuEn = (m: PlanMaison, p: Vec): LieuSol | undefined => lieuxSol(m).find((l) => dansLieu(l, p));

/** La maison sans ce qui est peint dans cette pièce ; elle-même s'il n'y a rien. */
export const sansPeinture = <T extends PlanMaison>(m: T, lieuId: string): T =>
  (m.dalles ? avecCarreaux(m, new Map([...lireCarreaux(m.dalles)].filter(([k]) => { const c = caseDe(k); return lieuEn(m, centreCase(c.x, c.y))?.id !== lieuId; }))) : m);

/** Partage les cases d'une maison entre ce qu'elle est devenue ; `reste` : celles qui ne sont plus dans aucune pièce. */
export function partager<T extends PlanMaison>(maisons: readonly T[], carreaux: Carreaux): { maisons: T[]; reste: Carreaux } {
  const reste = new Map(carreaux);
  const res = maisons.map((m) => {
    const siens: Carreaux = new Map();
    for (const [k, sol] of reste) {
      const c = caseDe(k);
      if (lieuEn(m, centreCase(c.x, c.y))) siens.set(k, sol);
    }
    for (const k of siens.keys()) reste.delete(k);
    return avecCarreaux(m, siens);
  });
  return { maisons: res, reste };
}

export type Repere = Pick<PlanMaison, 'x' | 'y' | 'angle'>;
/** Le repère de la grille du dehors (`etat.dallages`). */
export const MONDE: Repere = { x: 0, y: 0, angle: 0 };
/** Les cases de `de` redites dans une autre grille : chaque case prend le sol qui se trouve sous son centre. */
export function transposer(carreaux: Carreaux, de: Repere, vers: Repere): Carreaux {
  const res: Carreaux = new Map();
  for (const k of carreaux.keys()) {
    const c = caseDe(k);
    const p = versMonde(de, centreCase(c.x, c.y));
    const ici = caseEn(versLocal(vers, p));
    for (let y = ici.y - 1; y <= ici.y + 1; y++) for (let x = ici.x - 1; x <= ici.x + 1; x++) {
      const cle = cleCase(x, y);
      if (res.has(cle)) continue;
      const q = centreCase(x, y);
      const o = caseEn(versLocal(de, versMonde(vers, q)));
      const sol = carreaux.get(cleCase(o.x, o.y));
      if (sol !== undefined) res.set(cle, sol);
    }
  }
  return res;
}

/** Ce que montre une pièce : à dessiner dans l'ordre, le tout découpé par `contour`. */
export interface SolDeSalle {
  salleId: string;
  /** Pièce rouverte : son sol attend, grisé. */
  ouverte?: true;
  /** Dans le repère de la maison ; pas forcément convexe. */
  contour: readonly Vec[];
  /** Sol de base, sous toute la pièce. */
  fond: string;
  /** Un masque par sol peint. Les cases vont jusque sous les murs : le contour les coupe. */
  peints: readonly SolPeint[];
  /** Ce qui se voit de chaque sol (m²), le fond compris. */
  surfaces: Readonly<Record<string, number>>;
}
type PlanSols = Pick<PlanMaison, 'pieces' | 'coins' | 'murs' | 'salles' | 'souvenirs' | 'dalles'>;
const lus = new WeakMap<object, { m: PlanSols; r: readonly SolDeSalle[] }>();
/** Le sol de chaque pièce, morceaux peints compris. Même référence tant que rien n'a changé, même si la maison bouge. */
export function solsDedans(m: PlanSols): readonly SolDeSalle[] {
  const cle = m.dalles ?? m.pieces;
  const vu = lus.get(cle);
  if (vu && vu.m.pieces === m.pieces && vu.m.salles === m.salles && vu.m.coins === m.coins && vu.m.souvenirs === m.souvenirs && vu.m.dalles === m.dalles) return vu.r;
  const plan = m as PlanMaison;
  const carreaux = lireCarreaux(m.dalles);
  const proprietaires = new Map<number, LieuSol | undefined>();
  const chezQui = (x: number, y: number): LieuSol | undefined => {
    const k = cleCase(x, y);
    if (!proprietaires.has(k)) proprietaires.set(k, lieuEn(plan, centreCase(x, y)));
    return proprietaires.get(k);
  };
  const r = lieuxSol(plan).map((l): SolDeSalle => {
    const salle = estEnMurs(plan) && plan.salles.find((s) => s.id === l.id && !s.cour);
    const contour = l.ouverte ? m.souvenirs!.find((s) => s.id === l.id)!.contour : salle ? contourSalle(plan, salle).map(({ x, y }) => ({ x, y })) : l.formes[0]!;
    const surfaces: Record<string, number> = {};
    const siens: Carreaux = new Map();
    const chez = (x: number, y: number): boolean => chezQui(x, y) === l;
    const vues = new Set<number>();
    for (const k of carreaux.keys()) {
      const o = caseDe(k);
      for (let y = o.y - 1; y <= o.y + 1; y++) for (let x = o.x - 1; x <= o.x + 1; x++) {
        const cle2 = cleCase(x, y);
        if (vues.has(cle2)) continue;
        vues.add(cle2);
        let sol = carreaux.get(cle2);
        if (!chez(x, y)) {
          // Une case à cheval sur le mur : la pièce y continue le sol de sa case la plus proche.
          sol = undefined;
          const morceaux = l.formes.map((f) => intersection(f, carreau(x, y))).filter((f) => f.length && Math.abs(aire(f)) > 1e-6);
          if (!morceaux.length) continue;
          const [p] = morceaux[0]!;
          const g = morceaux[0]!.reduce((s, q) => ({ x: s.x + (q.x - p!.x) / morceaux[0]!.length, y: s.y + (q.y - p!.y) / morceaux[0]!.length }), { ...p! });
          let d = Infinity;
          for (let v = y - 1; v <= y + 1; v++) for (let u = x - 1; u <= x + 1; u++) {
            const e = distance(centreCase(u, v), g);
            if (e < d - 1e-9 && chez(u, v)) [d, sol] = [e, carreaux.get(cleCase(u, v))];
          }
        }
        if (sol === undefined) continue;
        siens.set(cle2, sol);
        surfaces[sol] = (surfaces[sol] ?? 0) + l.formes.reduce((s, f) => s + Math.abs(aire(intersection(f, carreau(x, y)))), 0);
      }
    }
    const total = l.formes.reduce((s, f) => s + Math.abs(aire(f)), 0);
    const reste = total - Object.values(surfaces).reduce((s, v) => s + v, 0);
    if (reste > 1e-6) surfaces[l.sol] = (surfaces[l.sol] ?? 0) + reste;
    return { salleId: l.id, ...(l.ouverte && { ouverte: true }), contour, fond: l.sol, peints: ecrireCarreaux(siens), surfaces };
  });
  lus.set(cle, { m, r });
  return r;
}
/** Surface (m²) de ce sol dans la maison. */
export const surfaceSol = (m: PlanMaison, sol: string): number => solsDedans(m).reduce((s, l) => s + (l.surfaces[sol] ?? 0), 0);
