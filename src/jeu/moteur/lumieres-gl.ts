import type { Lumiere, Vec } from '../../rendu/contrat';
import { lireCouleur } from '../../rendu/palette';
import { estDedans } from '../../rendu/pipeline';

/**
 * Traduit les lumières de la scène en triangles, avec les mêmes règles que `rendreScene`.
 *
 * Les sommets sont dans le monde et ne sont écrits qu'une fois par scène : portée, force et scintillement sont
 * calculés par la carte graphique (`VS_LUMIERE` dans `gl.ts`). À chaque image, le processeur n'envoie que le
 * vacillement de chaque flamme. Trente lampadaires ne lui coûtent donc guère plus que trois.
 */

export interface LumierePosee {
  l: Lumiere;
  /** Part qui passe (fondu d'un toit), 0..1. */
  part: number;
}

export interface Plume {
  ajouter(...v: number[]): void;
}

const couleurs = new Map<string, readonly [number, number, number]>();
export function versRvb(c: string): readonly [number, number, number] {
  let v = couleurs.get(c);
  if (!v) {
    const [r, g, b] = lireCouleur(c);
    couleurs.set(c, (v = [r / 255, g / 255, b / 255]));
  }
  return v;
}

/** Vacillements envoyés à la carte graphique : au-delà, les flammes en partagent un. */
export const FLAMMES_MAX = 128;

/**
 * Écrit une lumière, sous deux formes entre lesquelles la carte choisit selon la portée du moment :
 *   - un carré autour du centre, quand la lampe tient dans sa découpe (ou n'en a pas) ;
 *   - sinon la découpe, convexe, en triangles du centre vers chaque côté : la distance au côté adoucit le bord.
 */
export function ecrireLumiere(f: Plume, { l, part }: LumierePosee, flamme: number): void {
  const [cr, cv, cb] = versRvb(l.couleur);
  const d = l.decoupe;
  const remplit = d ? (l.remplit ?? 0) : 0;
  const marge = d ? distanceAuBord(d, l) : 1e6;
  const p = (x: number, y: number, sx: number, sy: number, bord: number, forme: number): void =>
    f.ajouter(x, y, sx, sy, bord, forme, l.x, l.y, l.rayon, l.intensite, remplit, estDedans(l) ? 1 : 0, l.scintille ? flamme % FLAMMES_MAX : -1, marge, cr, cv, cb, part);
  if (l.rayon > 0 && !remplit) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) p(x, y, 0, 0, 0, 0);
  if (!d) return;
  const n = d.length;
  let gx = 0;
  let gy = 0;
  for (const q of d) {
    gx += q.x / n;
    gy += q.y / n;
  }
  for (let i = 0; i < n; i++) {
    const a = d[i]!;
    const b = d[(i + 1) % n]!;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L < 1e-6) continue;
    const h = Math.abs((b.x - a.x) * (gy - a.y) - (b.y - a.y) * (gx - a.x)) / L;
    if (h < 1e-6) continue;
    // Le bord est poussé d'un demi-pixel, pour que l'adouci soit centré sur le vrai bord.
    p(gx, gy, 0, 0, h, 1);
    p(a.x, a.y, (a.x - gx) / h, (a.y - gy) / h, 0, 1);
    p(b.x, b.y, (b.x - gx) / h, (b.y - gy) / h, 0, 1);
  }
}

/** Distance signée d'un point au bord d'un polygone convexe : positive à l'intérieur. */
export function distanceAuBord(poly: readonly Vec[], p: Vec): number {
  let aire = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    aire += a.x * b.y - b.x * a.y;
  }
  const s = Math.sign(aire);
  let min = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    if (L > 1e-6) min = Math.min(min, (((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / L) * s);
  }
  return min;
}

/** Zone que la lumière peut toucher, vacillement et lueur pâlie compris. */
export function porteeDe(l: Lumiere): { x0: number; y0: number; x1: number; y1: number } {
  const r = l.rayon * 1.26;
  const b = { x0: l.x - r, y0: l.y - r, x1: l.x + r, y1: l.y + r };
  const d = l.decoupe;
  if (!d) return b;
  const c = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const q of d) {
    c.x0 = Math.min(c.x0, q.x);
    c.y0 = Math.min(c.y0, q.y);
    c.x1 = Math.max(c.x1, q.x);
    c.y1 = Math.max(c.y1, q.y);
  }
  if (l.remplit) return c;
  return { x0: Math.max(b.x0, c.x0), y0: Math.max(b.y0, c.y0), x1: Math.min(b.x1, c.x1), y1: Math.min(b.y1, c.y1) };
}
