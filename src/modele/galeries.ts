import type { Vec } from '../rendu/contrat';
import { boite, contient } from './geometrie';
import { hallesDe } from './halles';
import { type PlanMaison, type PlanMurs, estEnMurs } from './plan';
import { caseEn, centreCase, cleCase, lieuEn } from './sols-dedans';

/** Les galeries à poteaux d'un niveau, et les cases (0,50 m, repère de la maison) du plancher qui peut les couvrir. */

/** Les cases d'un lieu (ses morceaux convexes) qui ne sont pas dans une pièce de l'étage. */
export function casesDans(formes: readonly (readonly Vec[])[], haut: PlanMaison): number[] {
  const res = new Set<number>();
  for (const f of formes) {
    const b = boite(f);
    const [p, q] = [caseEn({ x: b.x0, y: b.y0 }), caseEn({ x: b.x1, y: b.y1 })];
    for (let y = p.y; y <= q.y; y++) for (let x = p.x; x <= q.x; x++) { const c = centreCase(x, y); if (contient(f, c, 0.02) && !lieuEn(haut, c)) res.add(cleCase(x, y)); }
  }
  return [...res];
}
/** Par salle, ses morceaux convexes. */
export function galeries(p: PlanMaison): Map<string, Vec[][]> {
  const res = new Map<string, Vec[][]>();
  if (!estEnMurs(p)) return res;
  const halles = hallesDe(p as PlanMurs);
  for (const q of p.pieces) { const s = q.salle ?? q.id; if (halles.has(s)) res.set(s, [...(res.get(s) ?? []), q.contour]); }
  return res;
}
/** Ce plancher couvre-t-il toute la galerie, à une case de bord près ? Le balcon en a alors exactement la forme. */
export const couvre = (formes: readonly (readonly Vec[])[], haut: PlanMaison, la: ReadonlyMap<number, string>): boolean => {
  const c = casesDans(formes, haut);
  return c.length > 0 && c.filter((k) => la.has(k)).length >= c.length * 0.95;
};
