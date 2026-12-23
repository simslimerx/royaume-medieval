import { type ExterieurPose as DefPose, ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose, Terrain, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { polygoneRegulier } from '../rendu/formes';
import { contoursMonde } from './etat';
import { aire, boite, cote, croix, distance, distancePolygone, enfoncement, intersection, largeurMin, moins, penetration, plus, rectangle, scalaire, segmentDans } from './geometrie';
import { type PlanMaison, TOLERANCE, estConvexe } from './plan';
import type { Faute } from './resultat';

/** Limites de construction. Elles ne bloquent que ce qui serait impossible ou visiblement absurde. */

/** Largeur minimale d'une pièce, dans tous les sens (m). */
export const LARGEUR_MIN = 1;
/** Surface minimale d'une pièce (m²). */
export const SURFACE_MIN = 2;
/** Longueur minimale d'une arête (m) : un pan coupé peut être plus court que la pièce n'est large. */
export const ARETE_MIN = 0.4;
/** Angle intérieur minimal d'un coin (radians). */
export const ANGLE_MIN = Math.PI / 6;
/** Une clôture peut entrer d'autant dans une maison (l'épaisseur du mur, à peu près). */
const JEU_TRACE = 0.3;
/** Un meuble peut mordre d'autant sur l'axe d'un mur. */
const JEU_MEUBLE = 0.05;
const EPS = 1e-6;

export const RAISONS = {
  terrain: 'La pièce sort du terrain.',
  convexe: 'Une pièce doit garder ses coins vers l’extérieur.',
  petite: 'Une pièce doit faire au moins 1 m de large et 2 m².',
  arete: 'Ce mur serait trop court.',
  aigu: 'Ce coin serait trop pointu.',
  voisine: 'Cette pièce chevaucherait la pièce voisine.',
  maison: 'Cette maison chevaucherait la maison voisine.',
  arbre: 'Un arbre ou un objet se trouve à cet endroit.',
  trace: 'Une clôture passe à cet endroit.',
} as const;

export const dansTerrain = (t: Terrain, p: Vec, marge = 0): boolean =>
  p.x >= marge - EPS && p.y >= marge - EPS && p.x <= t.largeur - marge + EPS && p.y <= t.hauteur - marge + EPS;

export const borner = (t: Terrain, p: Vec, marge = 0): Vec => ({
  x: Math.max(marge, Math.min(t.largeur - marge, p.x)),
  y: Math.max(marge, Math.min(t.hauteur - marge, p.y)),
});

/** Décalage qui ramène des points dans le terrain (nul s'ils y sont). */
export function ramener(t: Terrain, points: readonly Vec[]): Vec {
  const b = boite(points);
  const axe = (min: number, max: number, taille: number): number => (min < 0 ? -min : max > taille ? Math.max(-min, taille - max) : 0);
  return { x: axe(b.x0, b.x1, t.largeur), y: axe(b.y0, b.y1, t.hauteur) };
}

/** Vérifie la forme d'une pièce (contour dans n'importe quel repère ; la zone est rendue dans le même). */
export function fauteDeForme(contour: readonly Vec[]): Faute | null {
  const n = contour.length;
  const zone = [...contour];
  if (n < 3 || !estConvexe(contour)) return { raison: RAISONS.convexe, zone };
  const s = Math.sign(aire(contour));
  let tour = 0;
  let pointu: Vec | null = null;
  for (let i = 0; i < n; i++) {
    const u = moins(contour[(i + 1) % n]!, contour[i]!);
    const v = moins(contour[(i + 2) % n]!, contour[(i + 1) % n]!);
    const virage = Math.atan2(croix(u, v) * s, scalaire(u, v));
    tour += virage;
    if (virage > Math.PI - ANGLE_MIN + EPS) pointu = contour[(i + 1) % n]!;
  }
  // Un contour qui fait deux tours sur lui-même (étoile) n'a que des virages du même côté, mais n'est pas une pièce.
  if (Math.abs(tour - 2 * Math.PI) > 0.01) return { raison: RAISONS.convexe, zone };
  if (Math.abs(aire(contour)) < SURFACE_MIN - EPS || largeurMin(contour) < LARGEUR_MIN - EPS) return { raison: RAISONS.petite, zone };
  if (pointu) return { raison: RAISONS.aigu, zone: [pointu] };
  for (let i = 0; i < n; i++) {
    const c = cote(contour, i);
    if (c.l < ARETE_MIN - EPS) return { raison: RAISONS.arete, zone: [c.a, c.b] };
  }
  return null;
}

/** Rayon de ce qui gêne vraiment au pied d'un objet d'extérieur. */
export function rayonPied(e: Pick<ExterieurPose, 'type' | 'echelle'>): number {
  const f = ficheExterieur(e.type) as DefPose;
  return (f.rayonPied ?? f.rayon * 0.6) * (e.echelle ?? 1);
}
export const rayonTotal = (e: Pick<ExterieurPose, 'type' | 'echelle'>): number => (ficheExterieur(e.type) as DefPose).rayon * (e.echelle ?? 1);

/** Rejet rapide : le point ou la ligne est-il loin de la boîte du contour ? */
const loin = (contour: readonly Vec[], points: readonly Vec[], marge: number): boolean => {
  const a = boite(contour);
  const b = boite(points);
  return Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1) > marge;
};

const touchePied = (contour: readonly Vec[], e: ExterieurPose): boolean => {
  const r = rayonPied(e) - TOLERANCE;
  return !loin(contour, [e], r) && distancePolygone(contour, e) < r;
};

/** Segments d'un tracé, y compris celui qui le ferme. */
export function segmentsTrace(t: Pick<TracePose, 'trace' | 'ferme'>): [Vec, Vec][] {
  const res = t.trace.slice(1).map((p, i): [Vec, Vec] => [t.trace[i]!, p]);
  if (t.ferme && t.trace.length > 2) res.push([t.trace[t.trace.length - 1]!, t.trace[0]!]);
  return res;
}

function traverse(contour: readonly Vec[], t: Pick<TracePose, 'trace' | 'ferme'>): [Vec, Vec] | null {
  if (loin(contour, t.trace, 0)) return null;
  for (const [a, b] of segmentsTrace(t)) {
    const s = segmentDans(contour, a, b, JEU_TRACE);
    if (s) return s;
  }
  return null;
}

/**
 * Vérifie les pièces `touchees` (identifiants) d'un ensemble de maisons : terrain, forme, chevauchements, arbres, clôtures.
 * Les autres pièces ne servent que d'obstacles : un défaut ancien ailleurs ne bloque jamais un geste.
 * `tolerance` : chevauchement accepté (m).
 */
export function verifierPieces(etat: EtatJeu, maisons: readonly PlanMaison[], touchees: ReadonlySet<string>, tolerance = TOLERANCE): Faute | null {
  const toutes = maisons.flatMap((m) => contoursMonde(m).map((contour, i) => ({ contour, id: m.pieces[i]!.id, maison: m.id })));
  const actives = toutes.filter((p) => touchees.has(p.id));
  for (const { contour } of actives) {
    const dehors = contour.filter((p) => !dansTerrain(etat.terrain, p));
    if (dehors.length) return { raison: RAISONS.terrain, zone: contour };
    const f = fauteDeForme(contour);
    if (f) return f;
  }
  for (const p of actives) {
    for (const q of toutes) {
      if (q.id === p.id || (touchees.has(q.id) && q.id < p.id)) continue;
      if (penetration(p.contour, q.contour).profondeur > tolerance) {
        return { raison: q.maison === p.maison || actives.length === 1 ? RAISONS.voisine : RAISONS.maison, zone: intersection(p.contour, q.contour) };
      }
    }
    for (const e of etat.exterieurs) {
      if (touchePied(p.contour, e)) return { raison: RAISONS.arbre, zone: polygoneRegulier(e.x, e.y, rayonPied(e), 12) };
    }
    for (const t of etat.traces) {
      const s = traverse(p.contour, t);
      if (s) return { raison: RAISONS.trace, zone: s };
    }
  }
  return null;
}

/** Un objet d'extérieur reste sur le terrain et ne pousse pas dans une maison. */
export function fauteExterieur(etat: EtatJeu, e: ExterieurPose): Faute | null {
  const r = rayonPied(e);
  const zone = polygoneRegulier(e.x, e.y, r, 12);
  if (!dansTerrain(etat.terrain, e, r)) return { raison: 'Cet objet sort du terrain.', zone };
  for (const m of etat.maisons) for (const c of contoursMonde(m)) if (touchePied(c, e)) return { raison: 'Il y a une maison à cet endroit.', zone };
  return null;
}

/** Position valable la plus proche pour un objet d'extérieur, ou null. */
export function calerExterieur(etat: EtatJeu, e: ExterieurPose): Vec | null {
  const r = rayonPied(e);
  let p = borner(etat.terrain, e, r);
  for (let k = 0; k < 8; k++) {
    if (!fauteExterieur(etat, { ...e, ...p })) return p;
    for (const c of etat.maisons.flatMap((m) => contoursMonde(m))) {
      if (!touchePied(c, { ...e, ...p })) continue;
      const d = enfoncement(c, p);
      const face = c.map((_, i) => cote(c, i)).find((f) => Math.abs(scalaire(moins(p, f.a), f.n) - d) < 1e-9)!;
      p = borner(etat.terrain, plus(p, { x: face.n.x * (r - d), y: face.n.y * (r - d) }), r);
    }
  }
  return null;
}

export function fauteTrace(etat: EtatJeu, t: Pick<TracePose, 'trace' | 'ferme'>): Faute | null {
  const dehors = t.trace.filter((p) => !dansTerrain(etat.terrain, p));
  if (dehors.length) return { raison: 'Le tracé sort du terrain.', zone: dehors };
  for (const m of etat.maisons) {
    for (const c of contoursMonde(m)) {
      const s = traverse(c, t);
      if (s) return { raison: 'Le tracé traverse une maison.', zone: s };
    }
  }
  return null;
}

/** Emprise d'un meuble réduite du jeu accepté. */
const noyau = (c: Vec, angle: number, l: number, h: number): Vec[] => rectangle(c.x, c.y, Math.max(0.02, l - 2 * JEU_MEUBLE), Math.max(0.02, h - 2 * JEU_MEUBLE), angle);

/** Vrai si le meuble tient dans la pièce sans traverser un mur. */
export const tientDans = (contour: readonly Vec[], c: Vec, angle: number, l: number, h: number): boolean => noyau(c, angle, l, h).every((p) => enfoncement(contour, p) <= EPS);

/** Pousse un meuble vers l'intérieur d'une pièce convexe ; null s'il n'y tient pas. */
export function calerDansPiece(contour: readonly Vec[], centre: Vec, angle: number, l: number, h: number): Vec | null {
  let c = centre;
  const cotes = contour.map((_, i) => cote(contour, i));
  for (let k = 0; k < 40; k++) {
    let bouge = false;
    for (const f of cotes) {
      const d = Math.max(...noyau(c, angle, l, h).map((p) => scalaire(moins(p, f.a), f.n)));
      if (d <= EPS / 2) continue;
      c = { x: c.x - f.n.x * d, y: c.y - f.n.y * d };
      bouge = true;
    }
    if (!bouge) return c;
  }
  return tientDans(contour, c, angle, l, h) ? c : null;
}

/** Position valable la plus proche pour un meuble (monde), dans la pièce sous son centre ou dehors ; null s'il ne tient pas. */
export function calerMeuble(etat: EtatJeu, centre: Vec, angle: number, l: number, h: number): Vec | null {
  const contours = etat.maisons.flatMap((m) => contoursMonde(m));
  const piece = contours.find((c) => enfoncement(c, centre) <= 0);
  if (piece) return calerDansPiece(piece, centre, angle, l, h);
  const depart = plus(centre, ramener(etat.terrain, rectangle(centre.x, centre.y, l, h, angle)));
  let c = depart;
  for (let k = 0; k < 12; k++) {
    c = plus(c, ramener(etat.terrain, rectangle(c.x, c.y, l, h, angle)));
    let bouge = false;
    for (const p of contours) {
      const { profondeur, sortie } = penetration(p, noyau(c, angle, l, h));
      if (profondeur <= EPS) continue;
      c = plus(c, { x: sortie.x * (1 + 1e-6), y: sortie.y * (1 + 1e-6) });
      bouge = true;
    }
    if (!bouge) return rectangle(c.x, c.y, l, h, angle).every((p) => dansTerrain(etat.terrain, p)) && distance(c, depart) < Math.max(l, h) + 1 ? c : null;
  }
  return null;
}
