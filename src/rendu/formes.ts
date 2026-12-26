import { hacher, bruit1 } from './alea';
import type { Vec } from './contrat';

/** Géométrie pure : renvoie des listes de points, ne dessine rien. */

export interface Boite {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Rectangle centré en (cx, cy), tourné de `angle`. */
export function rectangle(cx: number, cy: number, l: number, h: number, angle = 0): Vec[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return ([[-l / 2, -h / 2], [l / 2, -h / 2], [l / 2, h / 2], [-l / 2, h / 2]] as const).map(([x, y]) => ({
    x: cx + x * c - y * s,
    y: cy + x * s + y * c,
  }));
}

/** Rectangle aux coins arrondis (points), centré. */
export function rectangleArrondi(cx: number, cy: number, l: number, h: number, r: number, angle = 0): Vec[] {
  const pts: Vec[] = [];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const rr = Math.min(r, l / 2, h / 2);
  const coins = [
    [l / 2 - rr, -h / 2 + rr, -Math.PI / 2],
    [l / 2 - rr, h / 2 - rr, 0],
    [-l / 2 + rr, h / 2 - rr, Math.PI / 2],
    [-l / 2 + rr, -h / 2 + rr, Math.PI],
  ] as const;
  for (const [x0, y0, a0] of coins) {
    for (let k = 0; k <= 4; k++) {
      const a = a0 + (k / 4) * (Math.PI / 2);
      const x = x0 + Math.cos(a) * rr;
      const y = y0 + Math.sin(a) * rr;
      pts.push({ x: cx + x * c - y * s, y: cy + x * s + y * c });
    }
  }
  return pts;
}

export function polygoneRegulier(cx: number, cy: number, r: number, cotes: number, angle = 0): Vec[] {
  return Array.from({ length: cotes }, (_, i) => {
    const a = angle + (i / cotes) * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  });
}

/** Ovale dessiné à la main ; `irregularite` 0.03 = presque parfait, 0.12 = galet, 0.25 = tache. */
export function ovale(cx: number, cy: number, rx: number, ry: number, graine = 1, irregularite = 0.04, angle = 0, n = 0): Vec[] {
  const nb = n || Math.max(14, Math.min(48, Math.round((rx + ry) * 22)));
  const lobes = 5;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return Array.from({ length: nb }, (_, i) => {
    const t = i / nb;
    const a = t * Math.PI * 2;
    // Bruit refermé sur lui-même : on fond la fin vers le début.
    const b = bruit1(t * lobes, graine) * (1 - t) + bruit1(t * lobes - lobes, graine) * t;
    const k = 1 + b * irregularite * 1.6;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    return { x: cx + x * c - y * s, y: cy + x * s + y * c };
  });
}

/** Contour festonné de feuillage (houppier, buisson, haie en boule). */
export function contourFeuillu(cx: number, cy: number, r: number, graine: number, lobes = 0, creux = 0.12): Vec[] {
  const nb = lobes || Math.max(9, Math.round(r * 11));
  const pts: Vec[] = [];
  const parLobe = 7;
  for (let i = 0; i < nb; i++) {
    const largeur = 1 + (hacher(i, graine, 1) - 0.5) * 0.4;
    const saillie = r * (0.9 + 0.17 * hacher(i, graine, 2));
    for (let k = 0; k < parLobe; k++) {
      const u = k / parLobe;
      const a = ((i + 0.5 + (u - 0.5) * largeur) / nb) * Math.PI * 2 + graine;
      const bosse = Math.sqrt(Math.sin(u * Math.PI));
      const dent = (hacher(i, k, graine, 3) - 0.5) * 0.05 * r;
      const d = saillie * (1 - creux + creux * bosse) + dent;
      pts.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d });
    }
  }
  return pts;
}

/** Bord irrégulier et dentelé d'un polygone : lisière d'herbe, tache de terre, bord de chaume. */
export function contourDentele(poly: readonly Vec[], amplitude: number, graine: number, pas = 0.12): Vec[] {
  const res: Vec[] = [];
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-6) continue;
    const n = Math.max(1, Math.round(l / pas));
    for (let k = 0; k < n; k++, s += l / n) {
      const e = (bruit1(s * 0.9, graine) * 0.7 + (hacher(res.length, graine, 4) - 0.5) * 0.8) * amplitude;
      res.push({ x: a.x + ((b.x - a.x) * k) / n - ((b.y - a.y) / l) * e, y: a.y + ((b.y - a.y) * k) / n + ((b.x - a.x) / l) * e });
    }
  }
  return res;
}

/** Ruban d'épaisseur constante autour d'un tracé ouvert (muret, haie, route). */
export function ruban(trace: readonly Vec[], largeur: number): Vec[] {
  const g: Vec[] = [];
  const d: Vec[] = [];
  for (let i = 0; i < trace.length; i++) {
    const n = normaleEn(trace, i, false);
    const p = trace[i]!;
    g.push({ x: p.x + n.x * largeur * 0.5, y: p.y + n.y * largeur * 0.5 });
    d.push({ x: p.x - n.x * largeur * 0.5, y: p.y - n.y * largeur * 0.5 });
  }
  return [...g, ...d.reverse()];
}

/** Courbe douce passant par des points de contrôle (Catmull-Rom). */
export function courbe(points: readonly Vec[], parSegment = 10): Vec[] {
  const res: Vec[] = [];
  const f = (a: number, b: number, c: number, d: number, t: number): number =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;
    for (let k = 0; k < parSegment; k++) {
      const t = k / parSegment;
      res.push({ x: f(p0.x, p1.x, p2.x, p3.x, t), y: f(p0.y, p1.y, p2.y, p3.y, t) });
    }
  }
  if (points.length) res.push(points[points.length - 1]!);
  return res;
}

/** Normale (avec onglet limité) au point i d'un tracé. */
export function normaleEn(pts: readonly Vec[], i: number, ferme: boolean): Vec {
  const n = pts.length;
  const p = pts[i]!;
  const a = pts[ferme ? (i - 1 + n) % n : Math.max(0, i - 1)]!;
  const b = pts[ferme ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
  let n1x = -(p.y - a.y);
  let n1y = p.x - a.x;
  let n2x = -(b.y - p.y);
  let n2y = b.x - p.x;
  const l1 = Math.hypot(n1x, n1y);
  const l2 = Math.hypot(n2x, n2y);
  if (l1 > 1e-9) { n1x /= l1; n1y /= l1; }
  if (l2 > 1e-9) { n2x /= l2; n2y /= l2; }
  if (l1 <= 1e-9) { n1x = n2x; n1y = n2y; }
  if (l2 <= 1e-9) { n2x = n1x; n2y = n1y; }
  let x = n1x + n2x;
  let y = n1y + n2y;
  const l = Math.hypot(x, y);
  if (l < 1e-6) return { x: n1x, y: n1y };
  x /= l;
  y /= l;
  const k = 1 / Math.max(0.5, x * n1x + y * n1y);
  return { x: x * k, y: y * k };
}

/** Aire signée : positive si les points tournent dans le sens horaire à l'écran. */
export function aire(poly: readonly Vec[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

/** Agrandit (d > 0) ou rétrécit (d < 0) un polygone de |d| mètres. */
export function decaler(poly: readonly Vec[], d: number): Vec[] {
  const s = aire(poly) > 0 ? -1 : 1;
  return poly.map((p, i) => {
    const n = normaleEn(poly, i, true);
    return { x: p.x + n.x * d * s, y: p.y + n.y * d * s };
  });
}

export function boite(poly: readonly Vec[]): Boite {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of poly) {
    if (p.x < b.x0) b.x0 = p.x;
    if (p.y < b.y0) b.y0 = p.y;
    if (p.x > b.x1) b.x1 = p.x;
    if (p.y > b.y1) b.y1 = p.y;
  }
  return b;
}

export function centre(poly: readonly Vec[]): Vec {
  const b = boite(poly);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
}

export function tourner(p: Vec, angle: number): Vec {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}
