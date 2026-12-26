import type { Vec } from '../rendu/contrat';
import { aire, boite, rectangle, tourner } from '../rendu/formes';

/** Géométrie pure du modèle : repères, polygones convexes, chevauchements, distances. */

export interface Repere {
  x: number;
  y: number;
  angle: number;
}

/** Du repère d'une maison vers le monde. */
export function versMonde(r: Repere, p: Vec): Vec {
  const q = tourner(p, r.angle);
  return { x: q.x + r.x, y: q.y + r.y };
}

/** Du monde vers le repère d'une maison. */
export function versLocal(r: Repere, p: Vec): Vec {
  const q = tourner({ x: p.x - r.x, y: p.y - r.y }, -r.angle);
  return { x: q.x + 0, y: q.y + 0 }; // + 0 : jamais de « -0 », que la sauvegarde ne garde pas
}

export const plus = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const moins = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const fois = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const scalaire = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y;
export const croix = (a: Vec, b: Vec): number => a.x * b.y - a.y * b.x;
export const distance = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);
export const milieu = (a: Vec, b: Vec): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const estPoint = (p: unknown): p is Vec => !!p && Number.isFinite((p as Vec).x) && Number.isFinite((p as Vec).y);

export function unitaire(a: Vec): Vec {
  const l = Math.hypot(a.x, a.y);
  return l > 0 ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 };
}

/** Ramène un angle dans ]-π, π]. */
export function normaliserAngle(a: number): number {
  const r = Math.atan2(Math.sin(a), Math.cos(a));
  return r === -Math.PI ? Math.PI : r;
}

/** Arête `i` d'un polygone, avec sa normale qui SORT du polygone. */
export function cote(poly: readonly Vec[], i: number, sens = aire(poly) < 0 ? -1 : 1): { a: Vec; b: Vec; u: Vec; n: Vec; l: number } {
  const a = poly[i]!;
  const b = poly[(i + 1) % poly.length]!;
  const u = unitaire(moins(b, a));
  return { a, b, u, n: { x: u.y * sens, y: -u.x * sens }, l: distance(a, b) };
}

/** Distance signée au bord d'un polygone convexe : négative dedans. (Dehors : distance aux droites, minorée.) */
export function enfoncement(poly: readonly Vec[], p: Vec): number {
  const sens = aire(poly) < 0 ? -1 : 1;
  let max = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const c = cote(poly, i, sens);
    max = Math.max(max, scalaire(moins(p, c.a), c.n));
  }
  return max;
}

export const contient = (poly: readonly Vec[], p: Vec, tolerance = 1e-9): boolean => enfoncement(poly, p) <= tolerance;

export function projeter(p: Vec, a: Vec, b: Vec): { point: Vec; t: number; d: number } {
  const ab = moins(b, a);
  const l2 = scalaire(ab, ab);
  const t = l2 > 0 ? Math.max(0, Math.min(1, scalaire(moins(p, a), ab) / l2)) : 0;
  const point = plus(a, fois(ab, t));
  return { point, t, d: distance(p, point) };
}

/** Distance d'un point à un polygone plein (0 dedans). */
export function distancePolygone(poly: readonly Vec[], p: Vec): number {
  if (contient(poly, p)) return 0;
  return Math.min(...poly.map((a, i) => projeter(p, a, poly[(i + 1) % poly.length]!).d));
}

/** Centre de gravité d'un ensemble de polygones : il ne dépend ni de l'ordre ni de l'orientation. */
export function centreDeGravite(polys: readonly (readonly Vec[])[]): Vec {
  let s = 0;
  let x = 0;
  let y = 0;
  for (const p of polys) {
    const o = p[0]!;
    const signe = aire(p) < 0 ? -1 : 1;
    for (let i = 1; i < p.length - 1; i++) {
      const w = (croix(moins(p[i]!, o), moins(p[i + 1]!, o)) / 2) * signe;
      s += w;
      x += (w * (o.x + p[i]!.x + p[i + 1]!.x)) / 3;
      y += (w * (o.y + p[i]!.y + p[i + 1]!.y)) / 3;
    }
  }
  return { x: x / s, y: y / s };
}

/**
 * De combien deux polygones convexes s'interpénètrent (axes séparateurs).
 * `profondeur` <= 0 : ils ne se chevauchent pas. `sortie` : plus petit déplacement qui sort `q` de `p`.
 */
export function penetration(p: readonly Vec[], q: readonly Vec[]): { profondeur: number; sortie: Vec } {
  const bp = boite(p);
  const bq = boite(q);
  const ecart = Math.max(bq.x0 - bp.x1, bp.x0 - bq.x1, bq.y0 - bp.y1, bp.y0 - bq.y1);
  if (ecart > 0) return { profondeur: -ecart, sortie: { x: 0, y: 0 } };
  let profondeur = Infinity;
  let sortie: Vec = { x: 0, y: 0 };
  for (const [de, autre, s] of [[p, q, 1], [q, p, -1]] as const) {
    const sens = aire(de) < 0 ? -1 : 1;
    for (let i = 0; i < de.length; i++) {
      const c = cote(de, i, sens);
      let min = Infinity;
      for (const v of autre) min = Math.min(min, scalaire(moins(v, c.a), c.n));
      if (-min < profondeur) {
        profondeur = -min;
        sortie = fois(c.n, -min * s);
      }
    }
  }
  return { profondeur, sortie };
}

/** Partie de `poly` située du côté intérieur de la droite (a, normale sortante n), reculée de `retrait`. */
function garder(poly: readonly Vec[], a: Vec, n: Vec, retrait: number): Vec[] {
  const res: Vec[] = [];
  const v = (p: Vec): number => scalaire(moins(p, a), n) + retrait;
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    const vp = v(p);
    const vq = v(q);
    if (vp <= 0) res.push(p);
    if (vp * vq < 0) res.push(plus(p, fois(moins(q, p), vp / (vp - vq))));
  });
  return res;
}

/** Zone commune à deux polygones convexes (vide si rien). */
export function intersection(p: readonly Vec[], q: readonly Vec[]): Vec[] {
  let res = [...q];
  for (let i = 0; i < p.length && res.length; i++) {
    const c = cote(p, i);
    res = garder(res, c.a, c.n, 0);
  }
  return res.length >= 3 ? res : [];
}

/** Morceau du segment [a, b] à l'intérieur du polygone convexe rétréci de `retrait`, ou null. */
export function segmentDans(poly: readonly Vec[], a: Vec, b: Vec, retrait = 0): [Vec, Vec] | null {
  let t0 = 0;
  let t1 = 1;
  const sens = aire(poly) < 0 ? -1 : 1;
  for (let i = 0; i < poly.length; i++) {
    const c = cote(poly, i, sens);
    const va = scalaire(moins(a, c.a), c.n) + retrait;
    const vb = scalaire(moins(b, c.a), c.n) + retrait;
    if (va >= 0 && vb >= 0) return null;
    if (va > 0) t0 = Math.max(t0, va / (va - vb));
    else if (vb > 0) t1 = Math.min(t1, va / (va - vb));
  }
  if (t1 - t0 < 1e-9) return null;
  const en = (t: number): Vec => plus(a, fois(moins(b, a), t));
  return [en(t0), en(t1)];
}

/** Plus petite largeur d'un polygone convexe. */
export function largeurMin(poly: readonly Vec[]): number {
  const sens = aire(poly) < 0 ? -1 : 1;
  return Math.min(...poly.map((_, i) => {
    const c = cote(poly, i, sens);
    return Math.max(...poly.map((p) => -scalaire(moins(p, c.a), c.n)));
  }));
}

/** Croisement de deux droites (point, direction), ou null si elles sont presque parallèles. */
export function croiser(p: Vec, u: Vec, q: Vec, v: Vec, sinMin = 0.2): Vec | null {
  const d = croix(u, v);
  if (Math.abs(d) < sinMin) return null;
  return plus(p, fois(u, croix(moins(q, p), v) / d));
}

export { aire, boite, rectangle, tourner };
