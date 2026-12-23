import { expect } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type ResultatDetaille, contoursMonde, creerPiece, etatInitial, poseMonde, tailleMeuble, tousLesIds } from '../../src/modele';
import { contient, penetration } from '../../src/modele/geometrie';
import { type PlanMaison, estConvexe, segmentsMur } from '../../src/modele/plan';
import { empriseObjet, enTravers, tailleObjet } from '../../src/modele/regles';
import type { Vec } from '../../src/rendu/contrat';

export const p = (x: number, y: number): Vec => ({ x, y });

export function ok(r: ResultatDetaille): Extract<ResultatDetaille, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${r.raison}`);
  return r;
}
export function refus(r: ResultatDetaille): Extract<ResultatDetaille, { ok: false }> {
  if (r.ok) throw new Error('aurait dû être refusé');
  // Une phrase simple, une seule.
  expect(r.raison).toMatch(/^[A-ZÀ-Ü].*\.$/);
  return r;
}

/** Enchaîne des rectangles [x0, y0, x1, y1] ; renvoie l'état et la dernière pièce. */
export function avecPieces(...rects: [number, number, number, number][]): EtatJeu {
  return rects.reduce((e, [a, b, c, d]) => ok(creerPiece(e, p(a, b), p(c, d))).etat, etatInitial());
}
export const maison = (e: EtatJeu, i = 0): PlanMaison => e.maisons[i]!;
export const cloisons = (m: PlanMaison): number => segmentsMur(m).filter((s) => s.type === 'cloison').reduce((t, s) => t + Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y), 0);
export const monde = (e: EtatJeu, i = 0, j = 0): Vec[] => contoursMonde(e.maisons[i]!)[j]!;

export function geler<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o).forEach(geler);
  }
  return o;
}

export function verifierInvariants(e: EtatJeu, contexte = ''): void {
  const ids = tousLesIds(e);
  expect(new Set(ids).size, `ids uniques ${contexte}`).toBe(ids.length);
  const toutes = e.maisons.flatMap((m) => {
    expect(m.pieces.length, contexte).toBeGreaterThan(0);
    return contoursMonde(m);
  });
  for (const m of e.maisons) {
    for (const q of m.pieces) expect(estConvexe(q.contour), `convexe ${contexte}`).toBe(true);
    for (const o of m.ouvertures) expect(m.pieces.find((q) => q.id === o.pieceId)?.contour[o.cote], `ouverture ${contexte}`).toBeDefined();
  }
  toutes.forEach((c, i) => {
    for (const v of c) expect(Math.min(v.x, v.y, e.terrain.largeur - v.x, e.terrain.hauteur - v.y), `terrain ${contexte}`).toBeGreaterThan(-1e-5);
    for (const d of toutes.slice(i + 1)) expect(penetration(c, d).profondeur, `chevauchement ${contexte}`).toBeLessThanOrEqual(0.05 + 1e-6);
  });
  const objets = e.exterieurs.map((x) => ({ x, c: empriseObjet(x), t: tailleObjet(x) })).filter((o) => o.c);
  for (const [i, o] of objets.entries()) {
    for (const v of o.c!) expect(Math.min(v.x, v.y, e.terrain.largeur - v.x, e.terrain.hauteur - v.y), `objet sur le terrain ${contexte}`).toBeGreaterThan(-0.351);
    for (const c of toutes) expect(penetration(c, o.c!).profondeur, `${o.x.type} dans une maison ${contexte}`).toBeLessThanOrEqual(0.351);
    for (const q of objets.slice(i + 1)) {
      if (Math.min(Math.max(o.t!.l, o.t!.h), Math.max(q.t!.l, q.t!.h)) >= 2) expect(penetration(o.c!, q.c!).profondeur, `${o.x.type} sur ${q.x.type} ${contexte}`).toBeLessThanOrEqual(0.351);
    }
  }
  for (const m of e.meubles) {
    const { x, y, angle } = poseMonde(e, m);
    const t = tailleMeuble(m);
    expect(enTravers(toutes, { x, y }, angle, t.l, t.h), `meuble en travers d’un mur ${contexte}`).toBe(false);
    if (m.maisonId === null) continue;
    const h = e.maisons.find((x) => x.id === m.maisonId);
    expect(h, `meuble rattaché ${contexte}`).toBeDefined();
    expect(h!.pieces.some((q) => contient(q.contour, m, 1e-6)), `meuble dans sa maison ${contexte}`).toBe(true);
  }
}
