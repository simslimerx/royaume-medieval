import { expect } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type OptionsGeste, type ResultatDetaille, avancerChaine, contoursMonde, deplacerCoin, deplacerPan, etatInitial, normaleMur, nouvelleChaine, poseMonde, tailleMeuble, tousLesIds } from '../../src/modele';
import { cote, contient, penetration, projeter, scalaire, segmentDans, tourner, versLocal, versMonde } from '../../src/modele/geometrie';
import { numeros } from '../../src/modele/etat';
import { mursMonde } from '../../src/modele/murs-monde';
import { numeroteur } from '../../src/modele/murs';
import { versMurs } from '../../src/modele/pont';
import { installerBati } from '../../src/modele/retouches';
import { refuser } from '../../src/modele/resultat';
import { type PlanMaison, estConvexe, segmentsMur } from '../../src/modele/plan';
import { empriseObjet, noyau, tailleObjet, verifierPieces } from '../../src/modele/regles';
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

/** Une pièce rectangulaire d'un coin à l'autre (« maison-1 » et « piece-2 » dans une partie neuve), réunie aux maisons qu'elle touche. Côtés : haut, droite, bas, gauche. */
export function tracerPiece(etat: EtatJeu, a: Vec, b: Vec, { sol = 'terre_battue', mur = 'bois', toit = 'chaume', angle = 0 }: { sol?: string; mur?: string; toit?: string; angle?: number } = {}): ResultatDetaille {
  const n = numeros(etat);
  const [id, pieceId] = [n.id('maison'), n.id('piece')];
  const d = versLocal({ ...a, angle }, b);
  const [x0, y0, l, h] = [Math.min(0, d.x), Math.min(0, d.y), Math.abs(d.x), Math.abs(d.y)];
  const plan: PlanMaison = { id, ...versMonde({ ...a, angle }, p(x0, y0)), angle, toit, graine: n.graine(id), ouvertures: [], pieces: [{ id: pieceId, sol, mur, contour: [p(0, 0), p(l, 0), p(l, h), p(0, h)] }] };
  const faute = verifierPieces(etat, [...etat.maisons, plan], new Set([pieceId]));
  if (faute) return refuser(faute);
  const r = installerBati(etat, versMurs(plan, numeroteur(n))!, n, null);
  const m = r.ok ? r.etat.maisons.find((x) => x.pieces.some((q) => q.id === pieceId)) : undefined;
  return r.ok && m ? { ...r, cible: { genre: 'piece', maisonId: m.id, pieceId } } : r;
}
/** Tire le coin le plus proche de `de` (monde) jusqu'à `vers`. */
export function tirerCoin(etat: EtatJeu, maisonId: string, de: Vec, vers: Vec, options: OptionsGeste = {}): ResultatDetaille {
  const m = etat.maisons.find((x) => x.id === maisonId)!;
  const loin = (c: Vec): number => { const w = versMonde(m, c); return Math.hypot(w.x - de.x, w.y - de.y); };
  return deplacerCoin(etat, maisonId, m.coins!.reduce((x, y) => (loin(y) < loin(x) ? y : x)).id, vers, options);
}
/** Tire le mur d'un côté d'une pièce, vers le dehors si `d` est positif. */
export function tirerCote(etat: EtatJeu, maisonId: string, pieceId: string, index: number, d: number, options: OptionsGeste = {}): ResultatDetaille {
  const m = etat.maisons.find((x) => x.id === maisonId)!;
  const f = cote(m.pieces.find((q) => q.id === pieceId)!.contour, index);
  const murId = segmentsMur(m).find((s) => [s.a, s.b].every((q) => projeter(q, f.a, f.b).d <= 0.05))?.murId;
  // La découpe d'une pièce en L n'est pas un mur.
  if (!murId) return { ok: false, raison: 'Il n’y a pas de mur ici.' };
  return deplacerPan(etat, maisonId, murId, d * Math.sign(scalaire(normaleMur(etat, maisonId, murId)!, tourner(f.n, m.angle))), options);
}

/** Enchaîne des rectangles [x0, y0, x1, y1] ; renvoie l'état et la dernière pièce. */
export function avecPieces(...rects: [number, number, number, number][]): EtatJeu {
  return rects.reduce((e, [a, b, c, d]) => ok(tracerPiece(e, p(a, b), p(c, d))).etat, etatInitial());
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
    for (const o of m.ouvertures) if (o.pieceId) expect(m.pieces.find((q) => q.id === o.pieceId)?.contour[o.cote], `ouverture ${contexte}`).toBeDefined();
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
for (const [u, v] of e.maisons.flatMap(mursMonde)) expect(segmentDans(noyau({ x, y }, angle, t.l, t.h), u, v, 0.02), `meuble en travers d’un mur ${contexte}`).toBeNull();
    if (m.maisonId === null) continue;
    const h = e.maisons.find((x) => x.id === m.maisonId);
    expect(h, `meuble rattaché ${contexte}`).toBeDefined();
    expect(h!.pieces.some((q) => contient(q.contour, m, 1e-6)), `meuble dans sa maison ${contexte}`).toBe(true);
  }
}

/** Un chemin peint de point en point, comme au doigt : ponts et portails compris. */
export function chemin(e: EtatJeu, points: readonly Vec[], sol = 'paves', largeur = 3): EtatJeu {
  let r = avancerChaine(e, nouvelleChaine({ genre: 'sol', sol, largeur }), points[0]!);
  for (const q of points.slice(1)) if (r.ok) r = avancerChaine(r.etat, r.chaine, q);
  if (!r.ok) throw new Error(r.raison);
  return r.etat;
}
