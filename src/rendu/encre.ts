import { bruit1, hacher } from './alea';
import type { Vec } from './contrat';
import { boite, normaleEn, ovale, tourner } from './formes';
import { PALETTE } from './palette';

/** Tracés « à la main » : contours d'encre tremblés et d'épaisseur irrégulière, stables grâce à la graine. */

/** Épaisseurs de référence, en mètres. */
export const TRAIT = {
  /** Contour des murs, toits, grands arbres. */
  fort: 0.055,
  /** Contour d'un meuble ou d'un objet. */
  moyen: 0.035,
  /** Joints, séparations à l'intérieur d'un objet. */
  fin: 0.02,
  /** Veines, fissures, petits détails. */
  detail: 0.012,
} as const;

export interface OptionsEncre {
  /** Épaisseur moyenne en mètres (voir TRAIT). */
  ep?: number;
  graine?: number;
  couleur?: string;
  /** Écart maximal du trait, en mètres. Par défaut 35 % de l'épaisseur. */
  tremblement?: number;
  /** Extrémités qui s'affinent (lignes ouvertes seulement). */
  effile?: boolean;
}

/** Pixels par mètre réels du contexte courant. */
export function echelleCtx(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b);
}

/** Rotation courante du contexte, en radians. */
export function angleCtx(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.atan2(m.b, m.a);
}

/** Pose le chemin d'un polygone (sans le peindre). */
export function tracer(ctx: CanvasRenderingContext2D, pts: readonly Vec[], ferme = true): void {
  ctx.beginPath();
  ajouter(ctx, pts, ferme);
}

/** Ajoute un polygone au chemin courant (pour percer un trou : remplir avec 'evenodd'). */
export function ajouter(ctx: CanvasRenderingContext2D, pts: readonly Vec[], ferme = true): void {
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  if (ferme) ctx.closePath();
}

/** Ajoute au chemin un polygone dont les coins sont arrondis de `r` mètres. */
export function ajouterArrondi(ctx: CanvasRenderingContext2D, pts: readonly Vec[], r: number): void {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const a = pts[(i - 1 + n) % n]!;
    const b = pts[(i + 1) % n]!;
    const ka = Math.min(r / (Math.hypot(a.x - p.x, a.y - p.y) || 1), 0.5);
    const kb = Math.min(r / (Math.hypot(b.x - p.x, b.y - p.y) || 1), 0.5);
    const x = p.x + (a.x - p.x) * ka;
    const y = p.y + (a.y - p.y) * ka;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
    ctx.quadraticCurveTo(p.x, p.y, p.x + (b.x - p.x) * kb, p.y + (b.y - p.y) * kb);
  }
  ctx.closePath();
}

export function remplir(ctx: CanvasRenderingContext2D, pts: readonly Vec[], couleur: string | CanvasGradient): void {
  tracer(ctx, pts);
  ctx.fillStyle = couleur;
  ctx.fill();
}

/** Trait d'encre le long de plusieurs points ; peint un ruban d'épaisseur variable. */
export function polyligneEncre(ctx: CanvasRenderingContext2D, pts: readonly Vec[], o: OptionsEncre = {}, ferme = false): void {
  if (pts.length < 2) return;
  const px = echelleCtx(ctx);
  const ep = Math.max(o.ep ?? TRAIT.moyen, 0.8 / px);
  const graine = o.graine ?? 1;
  const tremble = o.tremblement ?? ep * 0.35;
  const pas = Math.max(0.09, 5 / px);
  const dense: Vec[] = [];
  const nb = ferme ? pts.length : pts.length - 1;
  for (let i = 0; i < nb; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % pts.length]!;
    const k = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / pas));
    for (let j = 0; j < k; j++) dense.push({ x: a.x + ((b.x - a.x) * j) / k, y: a.y + ((b.y - a.y) * j) / k });
  }
  if (!ferme) dense.push(pts[pts.length - 1]!);
  const n = dense.length;
  const gauche: Vec[] = [];
  const droite: Vec[] = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const p = dense[i]!;
    if (i) s += Math.hypot(p.x - dense[i - 1]!.x, p.y - dense[i - 1]!.y);
    const nor = normaleEn(dense, i, ferme);
    const t = n > 1 ? i / (n - 1) : 0;
    const fondu = ferme ? Math.min(1, (n - i) / 4, i / 4) : 1; // referme le tracé sans cran
    const e = bruit1(s * 3.1, graine) * tremble * fondu;
    let w = ep * 0.5 * (1 + 0.38 * bruit1(s * 1.7 + 50, graine + 3) * fondu);
    if (o.effile && !ferme) w *= Math.min(1, 0.25 + 3 * Math.min(t, 1 - t));
    gauche.push({ x: p.x + nor.x * (e + w), y: p.y + nor.y * (e + w) });
    droite.push({ x: p.x + nor.x * (e - w), y: p.y + nor.y * (e - w) });
  }
  ctx.fillStyle = o.couleur ?? PALETTE.encre;
  ctx.beginPath();
  if (ferme) {
    ajouter(ctx, gauche);
    ajouter(ctx, droite);
    ctx.fill('evenodd');
  } else {
    ajouter(ctx, [...gauche, ...droite.reverse()]);
    ctx.fill();
  }
}

export function ligneEncre(ctx: CanvasRenderingContext2D, a: Vec, b: Vec, o: OptionsEncre = {}): void {
  polyligneEncre(ctx, [a, b], { effile: true, ...o });
}

/** Contour fermé, sans remplissage. */
export function contourEncre(ctx: CanvasRenderingContext2D, pts: readonly Vec[], o: OptionsEncre = {}): void {
  polyligneEncre(ctx, pts, o, true);
}

/** Remplissage puis contour d'encre : la brique de base de presque tous les objets. */
export function polygoneEncre(ctx: CanvasRenderingContext2D, pts: readonly Vec[], couleur: string | CanvasGradient, o: OptionsEncre = {}): void {
  remplir(ctx, pts, couleur);
  contourEncre(ctx, pts, o);
}

/** Ovale irrégulier rempli et encré (cercle si rx = ry). */
export function ovaleEncre(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  couleur: string | CanvasGradient,
  o: OptionsEncre & { irregularite?: number; angle?: number } = {},
): void {
  polygoneEncre(ctx, ovale(cx, cy, rx, ry, o.graine ?? 1, o.irregularite ?? 0.03, o.angle ?? 0), couleur, o);
}

/** Hachures parallèles découpées dans un polygone : creux, dessous, côté à l'ombre. */
export function hachures(
  ctx: CanvasRenderingContext2D,
  poly: readonly Vec[],
  o: { angle?: number; pas?: number; ep?: number; couleur?: string; opacite?: number; graine?: number } = {},
): void {
  const angle = o.angle ?? Math.PI / 4;
  const pas = o.pas ?? 0.08;
  const graine = o.graine ?? 1;
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  ctx.rotate(angle);
  ctx.globalAlpha *= o.opacite ?? 0.35;
  const b = boite(poly.map((p) => tourner(p, -angle)));
  const l = b.x1 - b.x0;
  for (let i = Math.floor(b.y0 / pas); i * pas < b.y1; i++) {
    const h = hacher(i, graine);
    ligneEncre(
      ctx,
      { x: b.x0 + h * l * 0.15, y: (i + (h - 0.5) * 0.5) * pas },
      { x: b.x1 - hacher(i, graine, 2) * l * 0.3, y: i * pas },
      { ep: o.ep ?? TRAIT.detail, graine: graine + i, couleur: o.couleur },
    );
  }
  ctx.restore();
}

/** Petits traits épars dans un polygone : usure, éclats, brins. `densite` en traits par m². */
export function petitsTraits(
  ctx: CanvasRenderingContext2D,
  poly: readonly Vec[],
  o: { densite?: number; longueur?: number; angle?: number; desordre?: number; ep?: number; couleur?: string; opacite?: number; graine?: number } = {},
): void {
  const b = boite(poly);
  const graine = o.graine ?? 1;
  const l = o.longueur ?? 0.12;
  const nb = Math.round((b.x1 - b.x0) * (b.y1 - b.y0) * (o.densite ?? 6));
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  ctx.globalAlpha *= o.opacite ?? 0.4;
  ctx.strokeStyle = o.couleur ?? PALETTE.encreDouce;
  ctx.lineWidth = o.ep ?? TRAIT.detail;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < nb; i++) {
    const x = b.x0 + hacher(i, graine, 1) * (b.x1 - b.x0);
    const y = b.y0 + hacher(i, graine, 2) * (b.y1 - b.y0);
    const a = (o.angle ?? 0) + (hacher(i, graine, 3) - 0.5) * (o.desordre ?? 0.5) * 2;
    const k = l * (0.5 + hacher(i, graine, 4));
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.3) * k * 0.5, y + Math.sin(a + 0.3) * k * 0.5, x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.stroke();
  ctx.restore();
}
