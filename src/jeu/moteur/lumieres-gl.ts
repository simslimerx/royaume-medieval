import type { Lumiere, Vec } from '../../rendu/contrat';
import { lireCouleur } from '../../rendu/palette';
import { estDedans } from '../../rendu/pipeline';
import { type Triangle, enConvexe, sommetsEntoures, trianguler } from './triangles';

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
  /** Places qu'elle n'éclaire pas : le toit fermé d'une halle, au-dessus de sa propre lanterne. Seulement sans `decoupe`. */
  trous?: readonly (readonly Vec[])[];
  /** Une lampe du dehors que des murs arrêtent : découpée, elle n'est pas pour autant celle d'une pièce. */
  dehors?: true;
  /** Sa découpe se voit tout entière depuis la lampe (`murs-lumiere.ts`) : un éventail suffit à la remplir. */
  etoile?: true;
  /** Une flamme dans une pièce dont les murs n'ont pas encore coupé la lumière. */
  piece?: true;
  /** Une flamme qui danse, 0..1 : son bord ondule, et vire à l'orange (`noir.ts`). Absent : comme avant. */
  vif?: number;
  /** Sous terre : claire jusqu'à sa portée, puis plus rien, au lieu de mourir peu à peu comme dans la nuit. */
  franche?: true;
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

/** Dans le même nombre que « dedans » (0 ou 1) : de combien la flamme danse, et 1 de plus si elle est franche. Rien de plus à envoyer, et rien ne change pour les autres. */
export const PART_VIVE = 0.2;
/**
 * Une lampe arrêtée par un mur est écrite quatre fois : tout ce qu'elle voit, ce qu'elle éclaire, puis le peu qu'il en faut au halo et au cœur.
 * Peints sur toute sa portée, ces deux-là coûteraient vingt fois leur place à l'écran. Chaque passage ne garde que la sienne ; 1 : une découpe qui sert à tous.
 */
export const FORMES = { voile: 2, coeur: 3, tout: 4, corps: 5 } as const;
/** Une flamme qui vacille va au plus un peu au-delà de sa portée (`vacillement` : 1,14 au plus, dont la moitié compte). */
const VACILLE = 1.07;
/** Vacillements envoyés à la carte graphique : au-delà, les flammes en partagent un. */
export const FLAMMES_MAX = 128;

/**
 * Écrit une lumière, sous deux formes entre lesquelles la carte choisit selon la portée du moment :
 *   - un carré autour du centre, quand la lampe tient dans sa découpe (ou n'en a pas) ;
 *   - sinon la découpe. Convexe : des triangles du centre vers chaque côté, où la distance au côté adoucit le bord. En L, ou
 *     percée de trous : l'intérieur en triangles pleins, et un liseré d'un pixel le long du bord pour l'adoucir.
 */
export function ecrireLumiere(f: Plume, { l, part, trous, dehors, etoile, piece, vif, franche }: LumierePosee, flamme: number): void {
  const [cr, cv, cb] = versRvb(l.couleur);
  const d = l.decoupe ?? (trous?.length ? carreDe(l, trous) : undefined);
  const remplit = d ? (l.remplit ?? 0) : 0;
  // Une lampe à trous passe toujours par sa découpe.
  const marge = trous?.length ? -1 : d ? distanceAuBord(d, l) : 1e6;
  const p = (x: number, y: number, sx: number, sy: number, bord: number, forme: number): void =>
    f.ajouter(x, y, sx, sy, bord, forme, l.x, l.y, l.rayon, l.intensite, remplit, (!dehors && (piece || estDedans(l)) ? 1 : 0) + (vif ? (vif + (franche ? 1 : 0)) * PART_VIVE : 0), l.scintille ? flamme % FLAMMES_MAX : -1, marge, cr, cv, cb, part);
  if (l.rayon > 0 && !remplit) for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) p(x, y, 0, 0, 0, 0);
  if (!d) return;
  if (etoile) {
    const fan = (tour: readonly Vec[], forme: number): void => { for (const t of eventail(tour, l)) for (const s of t) p(s.x, s.y, s.sx, s.sy, s.bord, forme); };
    fan(d, FORMES.tout);
    for (const [forme, r] of [[FORMES.corps, l.rayon * VACILLE], [FORMES.voile, 0.6 * l.rayon * VACILLE], [FORMES.coeur, Math.min(0.18 * l.rayon * VACILLE, 0.55)]] as const) if (marge < r) fan(autour(d, l, r + 0.02), forme);
    return;
  }
  if (trous?.length || !enConvexe(d)) {
    for (const t of remplir(d, trous ?? [])) for (const s of t) p(s.x, s.y, s.sx, s.sy, s.bord, 1);
    return;
  }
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

/** Ce tour, rogné à huit côtés à `r` de la lampe. */
const HUIT_SENS = Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)] as const);
function autour(d: readonly Vec[], { x, y }: Vec, r: number): Vec[] {
  let tour = [...d];
  for (const [nx, ny] of HUIT_SENS) {
    const reste = (q: Vec): number => r - (q.x - x) * nx - (q.y - y) * ny;
    tour = tour.flatMap((a, i) => {
      const b = tour[(i + 1) % tour.length]!;
      const [u, v] = [reste(a), reste(b)];
      const t = u / (u - v);
      return [...(u >= 0 ? [a] : []), ...(u >= 0 !== v >= 0 ? [{ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }] : [])];
    });
  }
  return tour.filter((q, i) => { const s = tour[(i + 1) % tour.length]!; return Math.hypot(q.x - s.x, q.y - s.y) > 1e-4; });
}

/** Tout ce qu'elle peut toucher, trous compris : un trou qui dépasserait ne se découperait pas. */
const carreDe = (l: Lumiere, trous: readonly (readonly Vec[])[]): Vec[] => {
  const r = l.rayon * 1.26;
  const [xs, ys] = [trous.flatMap((t) => t.map((p) => p.x)), trous.flatMap((t) => t.map((p) => p.y))];
  const [x0, x1, y0, y1] = [Math.min(l.x - r, ...xs) - 1, Math.max(l.x + r, ...xs) + 1, Math.min(l.y - r, ...ys) - 1, Math.max(l.y + r, ...ys) + 1];
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
};

/** Bord d'un sommet : 0, au-dehors du liseré ; négatif, à l'intérieur (la carte y met une lumière entière). */
interface SommetLumiere extends Vec {
  sx: number;
  sy: number;
  bord: number;
}
/**
 * Le tour d'une étoile, rempli depuis son centre, avec le moins de sommets possible : un triangle par côté, dont le bord s'adoucit comme
 * celui d'un convexe. Un côté dans l'alignement de la lampe (l'ombre d'un coin de mur) a, lui, un liseré d'un pixel.
 */
function eventail(d: readonly Vec[], { x, y }: Vec): SommetLumiere[][] {
  const tour = sommetsEntoures(d, [])[0]!;
  const res: SommetLumiere[][] = [];
  tour.forEach((a, i) => {
    const b = tour[(i + 1) % tour.length]!;
    const [ax, ay, bx, by] = [a.p.x - x, a.p.y - y, b.p.x - x, b.p.y - y];
    const h = Math.abs(ax * by - ay * bx) / (Math.hypot(bx - ax, by - ay) || 1);
    if (h > 0.2 * Math.max(Math.hypot(ax, ay), Math.hypot(bx, by))) {
      res.push([{ x, y, sx: 0, sy: 0, bord: h }, { ...a.p, sx: ax / h, sy: ay / h, bord: 0 }, { ...b.p, sx: bx / h, sy: by / h, bord: 0 }]);
      return;
    }
    if (h > 1e-3) res.push([{ x, y, sx: 0, sy: 0, bord: -1 }, dedans(a), dedans(b)]);
    res.push([dedans(a), dedans(b), dehorsDe(a)], [dehorsDe(a), dedans(b), dehorsDe(b)]);
  });
  return res;
}
type Entoure = ReturnType<typeof sommetsEntoures>[number];
const dedans = (q: Entoure[number]): SommetLumiere => ({ ...q.p, sx: -q.n.x, sy: -q.n.y, bord: -1 });
const dehorsDe = (q: Entoure[number]): SommetLumiere => ({ ...q.p, sx: q.n.x, sy: q.n.y, bord: 0 });
const lisere = (t: Entoure): SommetLumiere[][] => t.flatMap((a, i) => { const b = t[(i + 1) % t.length]!; return [[dedans(a), dedans(b), dehorsDe(a)], [dehorsDe(a), dedans(b), dehorsDe(b)]]; });
const remplis = new WeakMap<readonly Vec[], SommetLumiere[][]>();
function remplir(d: readonly Vec[], trous: readonly (readonly Vec[])[]): SommetLumiere[][] {
  const vu = trous.length ? undefined : remplis.get(d);
  if (vu) return vu;
  const tours = sommetsEntoures(d, trous);
  const res: SommetLumiere[][] = trianguler(tours.map((t) => t.map((q) => q.p))).map((t: Triangle) => t.map(([i, k]) => dedans(tours[i]![k]!)));
  for (const t of tours) res.push(...lisere(t));
  if (!trous.length) remplis.set(d, res);
  return res;
}

/** Distance signée d'un point au bord d'un polygone, convexe ou non : positive à l'intérieur. */
export function distanceAuBord(poly: readonly Vec[], p: Vec): number {
  let dedans = false;
  let min = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
    const [vx, vy] = [b.x - a.x, b.y - a.y];
    const l2 = vx * vx + vy * vy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0;
    min = Math.min(min, Math.hypot(a.x + vx * t - p.x, a.y + vy * t - p.y));
  }
  return dedans ? min : -min;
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
