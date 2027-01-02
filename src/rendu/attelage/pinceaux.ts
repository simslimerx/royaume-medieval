import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { ajouter, echelleCtx, tracer } from '../encre';
import { boite, courbe, normaleEn, ovale, tourner } from '../formes';
import type { PoseAnimal } from '../nature/deplacement';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { deplacer } from '../nature/outils';
import { versLumiere } from '../volume';

/**
 * Pinceaux des bêtes de travail : ceux de `nature/animaux.ts`, qui ne les partage pas. L'âne d'ici doit rester trait pour trait celui de la
 * caravane : `tests/attelage.test.ts` compare les deux. Les membres sont dans `membres.ts`.
 */
export type Ctx = CanvasRenderingContext2D;

export const TOUR = Math.PI * 2;

/** Cerne brun plutôt que noir, et couleurs rapprochées du sous-bois : les bêtes se fondent dans le décor. */
const ENCRE = melanger(PALETTE.encre, '#6b5a44', 0.3);

export const trait = (ctx: Ctx, pts: readonly Vec[], c: string, ep: number, ferme = false): void => {
  tracer(ctx, pts, ferme);
  ctx.strokeStyle = c;
  ctx.lineWidth = ep;
  ctx.stroke();
};

export const pois = (ctx: Ctx, pts: readonly Vec[], r: number, c: string): void => {
  ctx.beginPath();
  for (const p of pts) {
    ctx.moveTo(p.x + r, p.y);
    ctx.arc(p.x, p.y, r, 0, 7);
  }
  ctx.fillStyle = c;
  ctx.fill();
};

export const v = (pts: readonly (readonly [number, number])[]): Vec[] => pts.map(([x, y]) => ({ x, y }));

/** Contour symétrique et lissé, d'après des demi-largeurs [x, w] : la taille se creuse, les hanches ressortent. */
export const symetrique = (profil: readonly (readonly [number, number])[]): Vec[] => {
  const haut = profil.map(([x, w]) => ({ x, y: -w }));
  const q = [...haut, ...profil.map(([x, w]) => ({ x, y: w })).reverse()];
  const n = 5;
  return courbe([q[q.length - 1]!, ...q, q[0]!, q[1]!], n).slice(n, n * (q.length + 1));
};

/** Tige effilée de la largeur w0 à w1 le long d'une courbe : cou, patte, andouiller. */
export function effile(points: readonly Vec[], w0: number, w1: number, n = 5): Vec[] {
  const axe = courbe(points, n);
  const g: Vec[] = [];
  const d: Vec[] = [];
  axe.forEach((p, i) => {
    const o = normaleEn(axe, i, false);
    const w = (w0 + ((w1 - w0) * i) / (axe.length - 1)) / 2;
    g.push({ x: p.x + o.x * w, y: p.y + o.y * w });
    d.push({ x: p.x - o.x * w, y: p.y - o.y * w });
  });
  return [...g, ...d.reverse()];
}

/** Cerne commun de plusieurs formes, plus gras du côté de l'ombre : à peindre avant leurs couleurs. */
export function cerner(ctx: Ctx, formes: readonly (readonly Vec[])[], ep: number): void {
  const V = versLumiere(ctx);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.strokeStyle = ENCRE;
  ctx.lineWidth = ep * 2;
  for (const k of [0, 0.4]) {
    ctx.beginPath();
    for (const f of formes) ajouter(ctx, deplacer(f, -V.x * ep * k, -V.y * ep * k));
    ctx.stroke();
  }
}

export interface OptionsPelage {
  /** Cerne ; absent = pièce fondue dans le corps. */
  ep?: number;
  /** Modelé, 0..1. */
  force?: number;
  /** Nombre et longueur des mèches ; `epi` : écart de leur direction. */
  meches?: number;
  long?: number;
  /** Bord clair du ventre sur les flancs. */
  flancs?: string;
  motif?: () => void;
}

/** Pelage : teinte, flancs clairs, motif, mèches couchées vers la croupe, puis lumière du haut-gauche. */
export function pelage(ctx: Ctx, forme: readonly Vec[], teinte: string, graine: number, o: OptionsPelage = {}): void {
  const { ep = 0, force = 0.6, meches = 26, long = 0.035 } = o;
  if (ep) cerner(ctx, [forme], ep);
  const b = boite(forme);
  const [l, h] = [b.x1 - b.x0, b.y1 - b.y0];
  ctx.save();
  tracer(ctx, forme);
  ctx.fillStyle = teinte;
  ctx.fill();
  ctx.clip();
  if (o.flancs) {
    for (const [w, a] of [[0.34, 0.22], [0.2, 0.32], [0.09, 0.4]] as const) trait(ctx, forme, alpha(o.flancs, a), h * w, true);
  }
  o.motif?.();
  // De loin, les mèches ne feraient que salir la robe.
  if (meches && echelleCtx(ctx) > 24) {
    ctx.lineWidth = Math.min(0.012, h * 0.05);
    for (const [c, k] of [[alpha(assombrir(teinte, 0.6), 0.42), 0], [alpha(eclaircir(teinte, 0.6), 0.45), 50]] as const) {
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let i = 0; i < meches; i++) {
        const x = b.x0 + hacher(graine, i, k) * l;
        const y = b.y0 + hacher(graine, i, k + 1) * h;
        // Le poil s'écarte de l'échine en allant vers l'arrière.
        const e = ((y - (b.y0 + b.y1) / 2) / h) * 0.9;
        const t = long * (0.6 + 0.8 * hacher(graine, i, k + 2));
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - t * 0.5, y + e * t * 0.2, x - t, y + e * t);
      }
      ctx.stroke();
    }
  }
  const V = versLumiere(ctx);
  const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const R = (Math.abs(V.x) * l + Math.abs(V.y) * h) / 2;
  const g = ctx.createLinearGradient(c.x + V.x * R, c.y + V.y * R, c.x - V.x * R, c.y - V.y * R);
  g.addColorStop(0, alpha(PALETTE.jour, 0.42 * force));
  g.addColorStop(0.42, alpha(PALETTE.jour, 0));
  g.addColorStop(0.55, alpha(PALETTE.fondOmbre, 0));
  g.addColorStop(1, alpha(PALETTE.fondOmbre, 0.62 * force));
  ctx.fillStyle = g;
  ctx.fillRect(b.x0, b.y0, l, h);
  // Liseré d'ombre tout autour : c'est lui qui arrondit le dos.
  trait(ctx, forme, alpha(PALETTE.fondOmbre, 0.2 * force), h * 0.12, true);
  ctx.restore();
}

/** Cuisse ou épaule : bosse posée sur le corps, cernée du seul côté du dos par un pli léger. */
export function masse(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number, teinte: string, graine: number, pli: string): void {
  const f = ovale(x, y, rx, ry, graine, 0.03, a, 22);
  ctx.save();
  ctx.lineJoin = 'round';
  trait(ctx, f, alpha(pli, 0.3), ry * 0.42, true);
  ctx.restore();
  pelage(ctx, f, teinte, graine, { force: 0.5, meches: 8, long: 0.03 });
  const dos = f.filter((p) => (p.y - y) * Math.sign(y) < ry * 0.25);
  if (dos.length > 3) trait(ctx, ovale(x, y, rx, ry, graine, 0.03, a, 22).filter((_, i) => (i + (y > 0 ? 11 : 0)) % 22 < 8), alpha(pli, 0.6), 0.009);
}

/** Où se trouve la tête, au bout d'un cou articulé : le regard plie d'abord le cou, puis la nuque. */
export function porter(pose: PoseAnimal, base: number, cou: number, allonge: number): { axe: Vec[]; x: number; y: number; angle: number; k: number } {
  const l = cou * (1 + allonge * pose.broute);
  const [a1, a2] = [pose.regard * 0.35, pose.regard * 0.75];
  const m = { x: base + Math.cos(a1) * l * 0.5, y: Math.sin(a1) * l * 0.5 };
  const bout = { x: m.x + Math.cos(a2) * l * 0.5, y: m.y + Math.sin(a2) * l * 0.5 };
  // Tête basse, elle est plus loin de nous : un rien plus petite.
  return { axe: [{ x: base, y: 0 }, m, bout], ...bout, angle: pose.regard, k: 1 - 0.07 * pose.broute };
}

/** Deux yeux en amande, avec leur éclat. */
export function yeux(ctx: Ctx, x: number, y: number, r: number): void {
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x, s * y, r * 1.25, r * 0.85, -s * 0.35, 0, 7);
    ctx.fillStyle = PALETTE.encre;
    ctx.fill();
  }
  pois(ctx, [{ x: x - r * 0.2, y: -y - r * 0.2 }, { x: x - r * 0.2, y: y - r * 0.2 }], r * 0.32, '#fff6e0');
}

/** Oreille en feuille : dehors, puis le creux plus clair. */
export function oreilles(ctx: Ctx, x: number, y: number, l: number, w: number, a: number, dehors: string, dedans: string, ep: number, bouge: (s: number) => number = () => 0): void {
  const formes = [-1, 1].map((s) => ({ s, f: v([[0, -0.32], [0.3, -0.5], [0.68, -0.4], [1, 0], [0.68, 0.4], [0.3, 0.5], [0, 0.32]]).map((p) => {
    const q = tourner({ x: p.x * l, y: p.y * w }, s * (a + bouge(s)));
    return { x: x + q.x, y: s * y + q.y };
  }) }));
  cerner(ctx, formes.map((o) => o.f), ep);
  for (const { s, f } of formes) {
    tracer(ctx, f);
    ctx.fillStyle = dehors;
    ctx.fill();
    const m = { x: x + Math.cos(s * a) * l * 0.42, y: s * y + Math.sin(s * a) * l * 0.42 };
    tracer(ctx, f.map((p) => ({ x: m.x + (p.x - m.x) * 0.62, y: m.y + (p.y - m.y) * 0.56 })));
    ctx.fillStyle = dedans;
    ctx.fill();
  }
}
