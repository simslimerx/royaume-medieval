import { bruit1, hacher } from '../alea';
import type { Vec } from '../contrat';
import { normaleEn } from '../formes';

/** Axe, bords et bouts d'une route. Géométrie pure : rien n'est peint ici. */

/** Tracé aux angles arrondis, en points serrés. Les bouts et les longues lignes ne bougent pas. */
export function adoucirTrace(trace: readonly Vec[], rayon: number, ferme: boolean): Vec[] {
  const n = trace.length;
  const res: Vec[] = [];
  const vers = (a: Vec, b: Vec, d: number): Vec => {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: a.x + ((b.x - a.x) * d) / l, y: a.y + ((b.y - a.y) * d) / l };
  };
  trace.forEach((p, i) => {
    if (!ferme && (i === 0 || i === n - 1)) return void res.push(p);
    const [a, b] = [trace[(i - 1 + n) % n]!, trace[(i + 1) % n]!];
    const d = Math.min(rayon, Math.hypot(a.x - p.x, a.y - p.y) / 2, Math.hypot(b.x - p.x, b.y - p.y) / 2);
    const [u, v] = [vers(p, a, d), vers(p, b, d)];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      res.push({ x: u.x * (1 - t) ** 2 + 2 * p.x * t * (1 - t) + v.x * t * t, y: u.y * (1 - t) ** 2 + 2 * p.y * t * (1 - t) + v.y * t * t });
    }
  });
  if (ferme) res.push(res[0]!);
  // Pas réguliers : les tronçons, les bordures et les ornières se posent dessus.
  const dense: Vec[] = [];
  for (let i = 0; i < res.length - 1; i++) {
    const [a, b] = [res[i]!, res[i + 1]!];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-4) continue;
    const k = Math.max(1, Math.round(l / 0.5));
    for (let j = 0; j < k; j++) dense.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k });
  }
  dense.push(res[res.length - 1]!);
  return dense;
}

export interface Axe {
  pts: Vec[];
  normales: Vec[];
  ferme: boolean;
  /** Près d'un raccord bout à bout : largeur ajoutée de chaque côté, par point, pour finir à la largeur de l'autre. */
  ecart?: number[];
  /** Près d'un carrefour : la chaussée s'évase, côté normal puis côté opposé, et recouvre les bords des deux routes. */
  evase?: [number[], number[]];
  /** Forme de chaque bout, du début puis de la fin : longueur de l'arrondi, en part de la demi-largeur. */
  bouts?: [number, number];
}

export const axeDe = (d: { trace: readonly Vec[]; ferme: boolean }, largeur: number): Axe => {
  const pts = adoucirTrace(d.trace, largeur * 0.75, d.ferme);
  const n = pts.length;
  const normales = pts.map((_, i) => {
    // Une boucle finit sur son premier point : même normale aux deux bouts.
    const v = d.ferme && (i === 0 || i === n - 1) ? normaleEn([pts[n - 2]!, pts[0]!, pts[1]!], 1, false) : normaleEn(pts, i, false);
    const l = Math.hypot(v.x, v.y) || 1;
    return { x: v.x / l, y: v.y / l };
  });
  return { pts, normales, ferme: d.ferme };
};

export const decale = ({ pts, normales }: Axe, d: (i: number) => number, de = 0, a = pts.length - 1): Vec[] => {
  const res: Vec[] = [];
  for (let i = de; i <= a; i++) res.push({ x: pts[i]!.x + normales[i]!.x * d(i), y: pts[i]!.y + normales[i]!.y * d(i) });
  return res;
};

/** Bout arrondi d'une route ouverte, du bord droit au bord gauche ; il s'enfonce dans la route qu'il rejoint. */
export const bout = ({ pts, normales, bouts }: Axe, fin: boolean, w: number, joint?: number): Vec[] => {
  const i = fin ? pts.length - 1 : 0;
  const [p, m] = [pts[i]!, normales[i]!];
  const s = fin ? 1 : -1;
  const long = bouts ? (joint !== undefined && bouts[fin ? 1 : 0] < 0.8 ? joint : bouts[fin ? 1 : 0]) : 0.8;
  return Array.from({ length: 9 }, (_, k) => {
    const a = ((k + 1) / 10) * Math.PI;
    const [u, v] = [Math.cos(a) * w * s, Math.sin(a) * w * long * s];
    return { x: p.x + m.x * u + m.y * v, y: p.y + m.y * u - m.x * v };
  });
};

/** Demi-largeur signée de la chaussée à chaque point. */
export const bordChaussee = (axe: Axe, w0: number, ondule: number) => (s: number) => (i: number): number => {
  const n = axe.pts.length - 1;
  return s * (w0 + ondule * bruit1(i * 0.7, s + 2) * Math.min(1, i / 3, (n - i) / 3) + (axe.ecart?.[i] ?? 0));
};

/** Chaussée découpée en morceaux d'une dizaine de mètres : chacun ne coûte que sa propre place. `w0` : demi-largeur. */
export function morceaux(axe: Axe, w0: number, ondule = 0): Vec[][] {
  const res: Vec[][] = [];
  const n = axe.pts.length - 1;
  // Un bord de terre ondule ; il se referme sans cran aux deux bouts.
  const bord = bordChaussee(axe, w0, ondule);
  // La langue de terre s'effiloche là où elle rejoint une autre route.
  const cap = (fin: boolean): Vec[] => bout(axe, fin, w0 + (axe.ecart?.[fin ? n : 0] ?? 0)).flatMap((p, k, t) => {
    if (!ondule) return [p];
    const q = t[Math.min(k + 1, t.length - 1)]!;
    const o = axe.pts[fin ? n : 0]!;
    return [0, 1, 2].map((j) => {
      const [x, y] = [p.x + ((q.x - p.x) * j) / 3, p.y + ((q.y - p.y) * j) / 3];
      const e = 1 - 0.34 * hacher(x, y, 871);
      return { x: o.x + (x - o.x) * e, y: o.y + (y - o.y) * e };
    });
  });
  for (let i = 0; i < n; i += 20) {
    const j = n - i < 30 ? n : i + 20;
    res.push([
      ...decale(axe, bord(1), i, j), ...(j === n && !axe.ferme ? cap(true) : []),
      ...decale(axe, bord(-1), i, j).reverse(), ...(i === 0 && !axe.ferme ? cap(false) : []),
    ]);
    if (j === n) break;
  }
  return res;
}

/** Contour entier, pour les lisières. Une boucle en a deux. Un bout qui débouche dans une autre route est presque droit. */
export const contours = (axe: Axe, w: number): Vec[][] => {
  const e = (i: number): number => w + (axe.ecart?.[i] ?? 0);
  const n = axe.pts.length - 1;
  return axe.ferme ? [decale(axe, e), decale(axe, (i) => -e(i))] : [[...decale(axe, e), ...bout(axe, true, e(n), 0.1), ...decale(axe, (i) => -e(i)).reverse(), ...bout(axe, false, e(0), 0.1)]];
};

/** Indice du point le plus proche d'une part donnée (0..1) de la longueur. */
export function indiceA(axe: Axe, part: number): number {
  const cumul = [0];
  for (let i = 1; i < axe.pts.length; i++) cumul.push(cumul[i - 1]! + Math.hypot(axe.pts[i]!.x - axe.pts[i - 1]!.x, axe.pts[i]!.y - axe.pts[i - 1]!.y));
  const vise = Math.max(0, Math.min(1, part)) * cumul[cumul.length - 1]!;
  let i = 0;
  while (i < cumul.length - 1 && cumul[i + 1]! <= vise) i++;
  return i < cumul.length - 1 && vise - cumul[i]! > cumul[i + 1]! - vise ? i + 1 : i;
}
