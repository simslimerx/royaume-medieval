import type { Vec } from '../rendu/contrat';
import { croix, moins, projeter, versMonde } from './geometrie';
import { type PlanMaison, type SegmentMur, TOLERANCE, estEnMurs, segmentsMur } from './plan';

/** Les murs dans le monde, et comment ils se touchent. */
export type Trait = readonly [Vec, Vec];

/** Une maison qu'on pousse garde les mêmes murs : on ne les relit pas à chaque position essayée. */
const segments = new WeakMap<object, { m: PlanMaison; s: SegmentMur[] }>();
function segmentsDe(m: PlanMaison): SegmentMur[] {
  const cle = m.salles ?? m.pieces;
  const vu = segments.get(cle);
  if (vu && vu.m.coins === m.coins && vu.m.murs === m.murs) return vu.s;
  const s = segmentsMur(m);
  segments.set(cle, { m, s });
  return s;
}

const memoire = new WeakMap<PlanMaison, { tous: Trait[]; libres: Trait[] }>();
function traitsDe(m: PlanMaison): { tous: Trait[]; libres: Trait[] } {
  let r = memoire.get(m);
  if (!r) {
    const s = segmentsDe(m).map((x) => ({ x, t: [versMonde(m, x.a), versMonde(m, x.b)] as Trait }));
    memoire.set(m, (r = { tous: s.map(({ t }) => t), libres: s.filter(({ x }) => x.type === 'libre').map(({ t }) => t) }));
  }
  return r;
}
/** Tous les murs d'une maison ou d'une enceinte. */
export const mursMonde = (m: PlanMaison): readonly Trait[] => traitsDe(m).tous;
/** Ceux qui ne bordent aucune pièce : les pièces ne suffisent pas à dire qu'il y a quelque chose là. */
export const mursLibres = (m: PlanMaison): readonly Trait[] => (estEnMurs(m) ? traitsDe(m).libres : []);

/** Les deux segments se traversent franchement. */
export const croise = (a: Vec, b: Vec, c: Vec, d: Vec): boolean => {
  const cote = (p: Vec, q: Vec, v: Vec): number => croix(moins(q, p), moins(v, p));
  return cote(a, b, c) * cote(a, b, d) < 0 && cote(c, d, a) * cote(c, d, b) < 0;
};
const bouts = (a: Vec, b: Vec, c: Vec, d: Vec): number => Math.min(projeter(a, c, d).d, projeter(b, c, d).d, projeter(c, a, b).d, projeter(d, a, b).d);
/** Ils se touchent ou se traversent, à la tolérance de soudure près. */
export const seTouchent = (a: Vec, b: Vec, c: Vec, d: Vec): boolean => croise(a, b, c, d) || bouts(a, b, c, d) <= TOLERANCE;
/** Ils se traversent, et ce n'est pas un simple contact au bout de l'un d'eux. */
export const seCoupent = (a: Vec, b: Vec, c: Vec, d: Vec): boolean => croise(a, b, c, d) && bouts(a, b, c, d) > TOLERANCE;
