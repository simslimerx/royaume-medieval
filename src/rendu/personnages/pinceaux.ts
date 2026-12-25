import type { Vec } from '../contrat';
import { echelleCtx } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';
import { versLumiere } from '../volume';

/**
 * Pinceaux des personnages : peu de points, des courbes, des aplats emboîtés. Un personnage bouge à chaque
 * image : rien ici ne découpe (`clip`), ne crée de dégradé ni ne calcule de couleur en dessinant.
 */

export type Ctx = CanvasRenderingContext2D;
export type P = readonly [x: number, y: number];

/** Une matière : ses tons sont calculés une fois pour toutes, à la création de l'apparence. */
export interface Teinte {
  /** Côté à l'ombre, ton moyen, côté éclairé, arête. */
  o: string;
  m: string;
  c: string;
  a: string;
  /** Plis et coutures. */
  t: string;
}

export function teinte(couleur: string, contraste = 1): Teinte {
  return {
    o: assombrir(couleur, 0.32 * contraste),
    m: couleur,
    c: eclaircir(couleur, 0.17 * contraste),
    a: eclaircir(couleur, 0.4 * contraste),
    t: alpha(assombrir(couleur, 0.62), 0.75),
  };
}

export const ENCRE = melanger(PALETTE.encre, '#5a3f2c', 0.12);
const OMBRE_PROPRE = alpha(PALETTE.fondOmbre, 0.36);

/** Matières communes à tout le monde. */
export const M = {
  manche: teinte('#a5713f'),
  manchePale: teinte('#c9a167'),
  fer: teinte('#959aa5', 1.2),
  ferNoir: teinte('#5b5a62'),
  cuir: teinte('#8a5730'),
  cuirNoir: teinte('#4a3226'),
  paille: teinte('#e3bd5c'),
  osier: teinte('#b98546'),
  jute: teinte('#c9ab76'),
  lin: teinte('#ede2c8', 0.8),
  farine: teinte('#f5eede', 0.65),
  ecorce: teinte('#6d4a31'),
  aubier: teinte('#ddb273'),
  terre: teinte('#7b5233'),
  or: teinte('#e6b43c'),
  cuivre: teinte('#c0713f'),
  argile: teinte('#bd6a44'),
  pierre: teinte('#c4b79f'),
  fourrure: teinte('#8a6a4c'),
  fourrureClaire: teinte('#ebe1cd', 0.8),
  rouge: teinte('#d42d24'),
  bleu: teinte('#3767a6'),
  violet: teinte('#6b3a72'),
  vert: teinte('#41734a'),
  noir: teinte('#37303a'),
  papier: teinte('#f6eacb', 0.6),
  verdure: teinte('#4f9038'),
  peau: teinte('#e6b487', 0.85),
  viande: teinte('#c4574c'),
  eau: teinte('#4d90b4'),
  verre: teinte('#8fc7cf'),
  rougeGarde: teinte('#a9282c'),
  orange: teinte('#e08a35'),
  pourpre: teinte('#8c2f5a'),
  vache: teinte('#efe2cc', 0.8),
  mortier: teinte('#cfc9bd', 0.8),
  ciel: teinte('#8fb0cf'),
  rayure: teinte('#b5533a'),
  fiole1: teinte('#4f9f86'),
  fiole2: teinte('#d3603f'),
  fiole3: teinte('#5b7fc4'),
} as const;

export interface Pinceau {
  ctx: Ctx;
  /** Direction vers la lumière (haut-gauche de l'écran) dans le repère courant. */
  l: Vec;
  /** Épaisseur du cerne. */
  ep: number;
  /** Détails visibles à partir de 44 px/m, puis finitions à partir de 62 px/m. */
  net: boolean;
  fin: boolean;
  /** Matière de l'outil en train d'être peint ; absente = le fer ordinaire. */
  outil?: MatiereOutil;
}

/** De quoi est fait un outil : tête, fil du tranchant, manche. */
export interface MatiereOutil {
  tete: Teinte;
  fil: string;
  manche: Teinte;
}

export function pinceau(ctx: Ctx): Pinceau {
  const px = echelleCtx(ctx);
  ctx.lineJoin = ctx.lineCap = 'round';
  return { ctx, l: versLumiere(ctx), ep: Math.max(0.0145, 0.6 / px), net: px >= 44, fin: px >= 62 };
}

/** Repère déplacé et tourné ; la lumière reste en haut à gauche de l'écran. */
export function dans(b: Pinceau, x: number, y: number, a: number, f: () => void, k = 1): void {
  const { ctx, l } = b;
  ctx.save();
  ctx.translate(x, y);
  if (a) {
    ctx.rotate(a);
    const c = Math.cos(a);
    const s = Math.sin(a);
    b.l = { x: l.x * c + l.y * s, y: l.y * c - l.x * s };
  }
  if (k !== 1) ctx.scale(k, k);
  f();
  ctx.restore();
  b.l = l;
}

/** Ajoute un contour fermé et lisse, attiré par ses points ; k le resserre autour de (cx, cy), (dx, dy) le décale. */
function contour(ctx: Ctx, pts: readonly P[], cx = 0, cy = 0, k = 1, dx = 0, dy = 0): void {
  const n = pts.length;
  const ox = cx - cx * k + dx;
  const oy = cy - cy * k + dy;
  let x0 = pts[0]![0] * k + ox;
  let y0 = pts[0]![1] * k + oy;
  let x1 = pts[1]![0] * k + ox;
  let y1 = pts[1]![1] * k + oy;
  ctx.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
  for (let i = 2; i <= n + 1; i++) {
    x0 = x1;
    y0 = y1;
    x1 = pts[i % n]![0] * k + ox;
    y1 = pts[i % n]![1] * k + oy;
    ctx.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  ctx.closePath();
}

/** Complète un demi-contour (y >= 0, de l'avant vers l'arrière) par son miroir. */
export function miroir(demi: readonly P[]): P[] {
  const r: P[] = [...demi];
  for (let i = demi.length - 1; i >= 0; i--) if (Math.abs(demi[i]![1]) > 1e-6) r.push([demi[i]![0], -demi[i]![1]]);
  return r;
}

function milieu(pts: readonly P[]): { x: number; y: number; r: number } {
  let x0 = 9;
  let y0 = 9;
  let x1 = -9;
  let y1 = -9;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.min(x1 - x0, y1 - y0) / 2 };
}

/**
 * Une pièce du dessin : cerne (plus gras à l'ombre), puis trois aplats emboîtés glissés vers la lumière.
 * `relief` : 0 = à plat, 1 = rond. `ep` : 0 = sans cerne.
 */
export function piece(b: Pinceau, pts: readonly P[], t: Teinte, relief = 1, ep = b.ep): void {
  const { ctx, l } = b;
  ctx.beginPath();
  contour(ctx, pts);
  if (ep) {
    ctx.strokeStyle = ENCRE;
    ctx.lineWidth = ep * 2;
    ctx.stroke();
    if (b.net) {
      const dx = -l.x * ep * 0.5;
      const dy = -l.y * ep * 0.5;
      ctx.translate(dx, dy);
      ctx.stroke();
      ctx.translate(-dx, -dy);
    }
  }
  ctx.fillStyle = relief ? t.o : t.m;
  ctx.fill();
  // De loin, une pièce de moins de deux pixels n'a pas de modelé.
  if (!relief || (!b.net && ep < b.ep * 0.75)) return;
  const g = milieu(pts);
  const d = g.r * relief;
  const aplatDe = (k: number, e: number, c: string): void => {
    ctx.beginPath();
    contour(ctx, pts, g.x, g.y, 1 - (1 - k) * relief, l.x * d * e, l.y * d * e);
    ctx.fillStyle = c;
    ctx.fill();
  };
  aplatDe(0.92, 0.08, t.m);
  aplatDe(0.66, 0.24, t.c);
  if (b.fin && relief > 0.75) {
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.45;
    aplatDe(0.3, 0.4, t.a);
    ctx.globalAlpha = a;
  }
}

/** Points d'un rond ou d'un ovale, pour `piece`. */
export function rond(x: number, y: number, rx: number, ry = rx, a = 0, n = 8): P[] {
  const k = 1 / Math.cos(Math.PI / n); // les courbes passent par les milieux : on compense
  const c = Math.cos(a);
  const s = Math.sin(a);
  const r: P[] = [];
  for (let i = 0; i < n; i++) {
    const u = (i / n) * Math.PI * 2;
    const p = Math.cos(u) * rx * k;
    const q = Math.sin(u) * ry * k;
    r.push([x + p * c - q * s, y + p * s + q * c]);
  }
  return r;
}

/** Plaque aux coins à peine arrondis. */
export function plaque(x: number, y: number, l: number, h: number, a = 0): P[] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const e = 0.14 * Math.min(l, h);
  const [u, v] = [l / 2, h / 2];
  const q: P[] = [[u, -v + e], [u, 0], [u, v - e], [u - e, v], [0, v], [-u + e, v], [-u, v - e], [-u, 0], [-u, -v + e], [-u + e, -v], [0, -v], [u - e, -v]];
  return q.map(([p, w]) => [x + p * c - w * s, y + p * s + w * c] as const);
}

/** Membre, manche d'outil, bâton : un trait épais cerné, éclairé sur sa longueur. Trois points : le coude au milieu. */
export function tige(b: Pinceau, pts: readonly P[], w: number, t: Teinte, o: { plat?: boolean; ep?: number } = {}): void {
  const { ctx, l } = b;
  const ep = o.ep ?? b.ep;
  ctx.beginPath();
  ctx.moveTo(pts[0]![0], pts[0]![1]);
  if (pts.length === 3) ctx.quadraticCurveTo(pts[1]![0], pts[1]![1], pts[2]![0], pts[2]![1]);
  else for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
  const trait = (couleur: string, e: number): void => {
    ctx.strokeStyle = couleur;
    ctx.lineWidth = e;
    ctx.stroke();
  };
  if (ep) trait(ENCRE, w + 2.3 * ep);
  if (o.plat) ctx.lineCap = 'butt';
  if (!b.net) {
    trait(t.m, w);
    ctx.lineCap = 'round';
    return;
  }
  trait(t.o, w);
  ctx.translate(l.x * w * 0.1, l.y * w * 0.1);
  trait(t.m, w * 0.76);
  ctx.translate(l.x * w * 0.12, l.y * w * 0.12);
  trait(t.c, w * 0.36);
  ctx.translate(-l.x * w * 0.22, -l.y * w * 0.22);
  ctx.lineCap = 'round';
}

/** Plusieurs petits traits dans un seul tracé : [x0, y0, x1, y1] ou, courbé, [x0, y0, cx, cy, x1, y1]. */
export function traits(b: Pinceau, liste: readonly (readonly number[])[], couleur: string, w: number): void {
  const { ctx } = b;
  ctx.beginPath();
  for (const t of liste) {
    ctx.moveTo(t[0]!, t[1]!);
    if (t.length === 6) ctx.quadraticCurveTo(t[2]!, t[3]!, t[4]!, t[5]!);
    else ctx.lineTo(t[2]!, t[3]!);
  }
  ctx.strokeStyle = couleur;
  ctx.lineWidth = w;
  ctx.stroke();
}

export function points(b: Pinceau, pts: readonly P[], r: number, couleur: string): void {
  const { ctx } = b;
  ctx.beginPath();
  for (const [x, y] of pts) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, 7);
  }
  ctx.fillStyle = couleur;
  ctx.fill();
}

/** Aplat sans cerne. */
export function aplat(b: Pinceau, pts: readonly P[], couleur: string): void {
  b.ctx.beginPath();
  contour(b.ctx, pts);
  b.ctx.fillStyle = couleur;
  b.ctx.fill();
}

/** Trait fermé et lisse le long d'un contour : galon, ourlet, lien. */
export function ourlet(b: Pinceau, pts: readonly P[], couleur: string, w: number, k = 1): void {
  const g = k === 1 ? { x: 0, y: 0 } : milieu(pts);
  b.ctx.beginPath();
  contour(b.ctx, pts, g.x, g.y, k);
  b.ctx.strokeStyle = couleur;
  b.ctx.lineWidth = w;
  b.ctx.stroke();
}

/** Ombre qu'une pièce haute (tête, chapeau, sac) jette sur ce qui est dessous. */
export function ombrePropre(b: Pinceau, pts: readonly P[], d: number): void {
  b.ctx.beginPath();
  contour(b.ctx, pts, 0, 0, 1, -b.l.x * d, -b.l.y * d);
  b.ctx.fillStyle = OMBRE_PROPRE;
  b.ctx.fill();
}
