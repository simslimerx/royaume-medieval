import type { Lumiere, Vec } from '../../rendu/contrat';
import { lireCouleur } from '../../rendu/palette';
import { PALEUR_LUEUR, estDedans } from '../../rendu/pipeline';

/** Traduit les lumières de la scène en triangles, avec les mêmes règles que `rendreScene`. */

export interface LumierePosee {
  l: Lumiere;
  rayon: number;
  force: number;
}

export interface Plume {
  ajouter(...v: number[]): void;
}

/** Du monde (m) vers le repère de la carte graphique (-1..1, y vers le haut). */
export interface Repere {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Pixels de la surface visée par mètre. */
  px: number;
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

/**
 * Pose une ou deux lampes (rayon, force). La découpe est un polygone convexe : chaque triangle, du centre
 * vers un côté, porte la distance à ce côté, ce qui adoucit le bord sans autre calcul.
 */
export function poserLampe(f: Plume, r: Repere, l: Lumiere, rA: number, fA: number, rB: number, fB: number): void {
  if (fA <= 0.004 && fB <= 0.004) return;
  const [cr, cv, cb] = versRvb(l.couleur);
  const portee = Math.max(rA, rB);
  const p = (x: number, y: number, bord: number): void => f.ajouter(x * r.ax + r.bx, y * r.ay + r.by, bord, x - l.x, y - l.y, rA, fA, rB, fB, cr, cv, cb);
  const carre = (): void => {
    const [x0, y0, x1, y1] = [l.x - portee, l.y - portee, l.x + portee, l.y + portee];
    p(x0, y0, 99); p(x1, y0, 99); p(x1, y1, 99);
    p(x0, y0, 99); p(x1, y1, 99); p(x0, y1, 99);
  };
  const d = l.decoupe;
  if (!d) return carre();
  const n = d.length;
  if (portee > 0 && distanceAuBord(d, l) > portee) return carre();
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
    // Un demi-pixel de plus, pour que le bord adouci soit centré sur le vrai bord.
    const k = 0.5 / r.px / h;
    p(gx, gy, h * r.px);
    p(a.x + (a.x - gx) * k, a.y + (a.y - gy) * k, -0.5);
    p(b.x + (b.x - gx) * k, b.y + (b.y - gy) * k, -0.5);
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

export function ecrireLumieres(lumieres: readonly LumierePosee[], r: Repere, carte: Plume, plus: Plume, moins: Plume): void {
  for (const { l, rayon, force } of lumieres) {
    const plein = l.decoupe ? (l.remplit ?? 0) : 0;
    const dedans = estDedans(l);
    if (plein) {
      poserLampe(carte, r, l, 0, Math.min(1, force * plein), 0, 0);
      const f = Math.min(1, force * plein * 1.2);
      poserLampe(moins, r, l, 0, f, 0, f);
    }
    if (rayon <= 0) continue;
    poserLampe(carte, r, l, rayon, Math.min(2, force), 0, 0);
    if (!dedans) poserLampe(plus, r, l, rayon * 1.15, Math.min(1, force * 1.6) * PALEUR_LUEUR, 0, 0);
    const f = Math.min(2, force * 1.5);
    // Dehors, seul le feu lui-même garde ses couleurs avant la teinte de la nuit.
    poserLampe(moins, r, l, dedans ? rayon : rayon * 0.1, dedans || l.scintille ? f : 0, rayon, f);
  }
}

/** Halos ajoutés par-dessus tout : un voile chaud dans l'air, puis un cœur brillant. */
export function ecrireHalos(lumieres: readonly LumierePosee[], r: Repere, halo: Plume): void {
  for (const { l, rayon, force } of lumieres) if (rayon > 0) poserLampe(halo, r, l, rayon * 0.6, force * 0.1, Math.min(rayon * 0.18, 0.55), force * 0.42);
}
