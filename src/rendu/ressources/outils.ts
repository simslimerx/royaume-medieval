import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { courbe, ovale, ruban } from '../formes';
import { filet } from '../meubles/outils';
import { eclatMetal } from '../metaux';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { biseau, bomber } from '../volume';

/**
 * Briques des images de ressource.
 *
 * Repère : l'image est un carré de côté 1 centré sur (0, 0), x à droite, y vers le bas ; le dessin tient dans ±0,46.
 * Contrairement au monde, vu du dessus, un objet est ici montré de trois quarts : c'est ce qui le fait reconnaître à 32 px.
 */
export interface Toile {
  ctx: CanvasRenderingContext2D;
  /** Pixels réels pour le côté de l'image. */
  px: number;
  /** Assez grand pour les petits détails. */
  detail: boolean;
  /** Épaisseur du contour, et des traits intérieurs. */
  ep: number;
  fin: number;
  /** Couleur d'un métal brillant (or, cuivre, argent), avec son éclat de nuit. */
  metal(couleur: string, force?: number): string;
}

export type Dessin = (t: Toile) => void;

export function creerToile(ctx: CanvasRenderingContext2D, px: number, nuit: number): Toile {
  return {
    ctx,
    px,
    detail: px >= 56,
    ep: Math.max(0.03, 1.25 / px),
    fin: Math.max(0.014, 0.8 / px),
    metal: (couleur, force = 0.8) => eclatMetal(couleur, { nuit }, force),
  };
}

/** Points écrits à la suite : x, y, x, y... */
export function points(...n: number[]): Vec[] {
  return Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[i * 2]!, y: n[i * 2 + 1]! }));
}

/** Contour fermé et souple passant par les points. */
export function souple(...n: number[]): Vec[] {
  const p = points(...n);
  const k = 6;
  return courbe([p[p.length - 1]!, ...p, p[0]!, p[1]!], k).slice(k, k * (p.length + 1));
}

/** Ligne ouverte et souple passant par les points. */
export const ligne = (...n: number[]): Vec[] => courbe(points(...n), 6);

export const rond = (x: number, y: number, rx: number, ry = rx, graine = 1, irregularite = 0.015, angle = 0): Vec[] =>
  ovale(x, y, rx, ry, graine, irregularite, angle, 26);

export interface OptionsForme {
  /** Force du volume arrondi. */
  rond?: number;
  /** Force des arêtes claires et sombres. */
  arete?: number;
  ep?: number;
  graine?: number;
  encre?: string;
}

/** Forme remplie, modelée, décorée (à l'intérieur seulement), puis encrée. */
export function forme(t: Toile, poly: readonly Vec[], couleur: string | CanvasGradient, o: OptionsForme = {}, decor?: () => void): void {
  remplir(t.ctx, poly, couleur);
  if (decor) dans(t, poly, decor);
  if (o.rond) bomber(t.ctx, poly, o.rond);
  if (o.arete) biseau(t.ctx, poly, 0.035, o.arete);
  contourEncre(t.ctx, poly, { ep: o.ep ?? t.ep, graine: o.graine ?? 1, couleur: o.encre });
}

/** Découpe tout ce que peint `f` dans la forme. */
export function dans(t: Toile, poly: readonly Vec[], f: () => void): void {
  t.ctx.save();
  tracer(t.ctx, poly);
  t.ctx.clip();
  f();
  t.ctx.restore();
}

/** Dessine dans un repère déplacé, tourné, agrandi. */
export function poser(t: Toile, x: number, y: number, angle: number, echelle: number, f: () => void): void {
  t.ctx.save();
  t.ctx.translate(x, y);
  t.ctx.rotate(angle);
  t.ctx.scale(echelle, echelle);
  f();
  t.ctx.restore();
}

export function trait(t: Toile, pts: readonly Vec[], couleur: string = PALETTE.encre, ep = t.fin): void {
  filet(t.ctx, pts, couleur, ep);
}

/** Tige, manche ou corde : ruban encré, clair du côté de la lumière. */
export function tige(t: Toile, pts: readonly Vec[], largeur: number, couleur: string, ep = t.ep * 0.8): void {
  filet(t.ctx, pts, PALETTE.encre, largeur + ep * 2);
  filet(t.ctx, pts, assombrir(couleur, 0.12), largeur);
  filet(t.ctx, pts.map((p) => ({ x: p.x - largeur * 0.16, y: p.y - largeur * 0.16 })), eclaircir(couleur, 0.3), largeur * 0.36);
}

/** Planchette ou barre droite entre deux points, à bouts carrés. */
export const barre = (x0: number, y0: number, x1: number, y1: number, largeur: number): Vec[] => ruban(points(x0, y0, x1, y1), largeur);

export interface Faces {
  face: Vec[];
  dessus: Vec[];
  cote: Vec[];
}

/** Pavé posé, vu de trois quarts. (x, y) : coin bas-gauche de la face ; (dx, dy) : fuite vers le fond, à droite et en haut. */
export function pave(t: Toile, x: number, y: number, l: number, h: number, dx: number, dy: number, couleur: string, o: { graine?: number; ep?: number } = {}, decor?: (f: Faces) => void): void {
  const f: Faces = {
    face: points(x, y - h, x + l, y - h, x + l, y, x, y),
    dessus: points(x, y - h, x + dx, y - h - dy, x + l + dx, y - h - dy, x + l, y - h),
    cote: points(x + l, y - h, x + l + dx, y - h - dy, x + l + dx, y - dy, x + l, y),
  };
  facettes(t, f, couleur, points(x, y, x, y - h, x + dx, y - h - dy, x + l + dx, y - h - dy, x + l + dx, y - dy, x + l, y), o, decor);
}

/** Lingot coulé : pavé aux flancs inclinés. (x, y) : milieu du bas de la face. */
export function lingot(t: Toile, x: number, y: number, l: number, h: number, couleur: string, o: { graine?: number; ep?: number; dx?: number; dy?: number } = {}, decor?: (f: Faces) => void): void {
  const { dx = l * 0.26, dy = l * 0.2 } = o;
  const [a, b, k] = [x - l / 2, x + l / 2, h * 0.42];
  const [c, d] = [y - h, y - h - dy * 0.86];
  const f: Faces = {
    face: points(a + k, c, b - k, c, b, y, a, y),
    dessus: points(a + k, c, a + k + dx, d, b - k + dx * 0.72, d, b - k, c),
    cote: points(b - k, c, b - k + dx * 0.72, d, b + dx, y - dy, b, y),
  };
  facettes(t, f, couleur, points(a, y, a + k, c, a + k + dx, d, b - k + dx * 0.72, d, b + dx, y - dy, b, y), o, decor);
}

function facettes(t: Toile, f: Faces, couleur: string, contour: Vec[], o: { graine?: number; ep?: number }, decor?: (f: Faces) => void): void {
  remplir(t.ctx, f.cote, assombrir(couleur, 0.4));
  remplir(t.ctx, f.face, assombrir(couleur, 0.12));
  remplir(t.ctx, f.dessus, eclaircir(couleur, 0.32));
  if (decor) dans(t, contour, () => decor(f));
  trait(t, [f.face[0]!, f.face[1]!, f.face[2]!], alpha(PALETTE.encre, 0.75));
  trait(t, [f.face[1]!, f.dessus[2]!], alpha(PALETTE.encre, 0.75));
  contourEncre(t.ctx, contour, { ep: o.ep ?? t.ep, graine: o.graine ?? 1 });
}

/** Point d'une face (quadrilatère dont les coins 0-1 forment un bord, 3-2 l'autre), en parts 0..1. */
export function surFace(q: readonly Vec[], u: number, v: number): Vec {
  const [a, b, c, d] = q as [Vec, Vec, Vec, Vec];
  const m = (p: Vec, r: Vec, k: number): Vec => ({ x: p.x + (r.x - p.x) * k, y: p.y + (r.y - p.y) * k });
  return m(m(a, b, u), m(d, c, u), v);
}

/** Étincelle à quatre branches, pour ce qui brille. */
export function etincelle(t: Toile, x: number, y: number, r: number): void {
  const pts = Array.from({ length: 8 }, (_, i) => {
    const d = i % 2 ? r * 0.24 : r;
    return { x: x + Math.cos((i * Math.PI) / 4) * d, y: y + Math.sin((i * Math.PI) / 4) * d };
  });
  filet(t.ctx, pts, alpha(PALETTE.encre, 0.7), t.fin * 1.6, true);
  remplir(t.ctx, pts, '#fffaf0');
}

/** Points épars dans une boîte, toujours les mêmes. */
export function semer(n: number, graine: number, x0: number, y0: number, x1: number, y1: number, f: (x: number, y: number, h: number, i: number) => void): void {
  for (let i = 0; i < n; i++) f(x0 + hacher(i, graine, 1) * (x1 - x0), y0 + hacher(i, graine, 2) * (y1 - y0), hacher(i, graine, 3), i);
}

/** Petit rond plein, sans contour. */
export function point(t: Toile, x: number, y: number, r: number, couleur: string): void {
  t.ctx.fillStyle = couleur;
  t.ctx.beginPath();
  t.ctx.arc(x, y, r, 0, 7);
  t.ctx.fill();
}

const TOILE = '#d3b988';

const plis = (t: Toile, teinte: string): void => {
  const c = alpha(assombrir(teinte, 0.55), 0.6);
  trait(t, ligne(-0.1, -0.12, -0.17, 0.06, -0.2, 0.24), c);
  trait(t, ligne(0.12, -0.12, 0.2, 0.04, 0.22, 0.2), c);
  if (t.detail) trait(t, ligne(0.01, -0.13, 0.03, -0.02, 0.02, 0.06), c);
};

/** Sac plein, noué par une corde. `marque` : dessin sur la toile. */
export function sacNoue(t: Toile, teinte: string = TOILE, marque?: () => void): void {
  const col = souple(-0.08, -0.2, -0.2, -0.4, -0.08, -0.38, 0.02, -0.44, 0.1, -0.37, 0.21, -0.38, 0.08, -0.2);
  forme(t, col, assombrir(teinte, 0.1), { arete: 0.6, graine: 3 });
  const corps = souple(-0.09, -0.22, -0.27, -0.08, -0.37, 0.18, -0.31, 0.4, 0, 0.44, 0.31, 0.4, 0.37, 0.18, 0.27, -0.08, 0.09, -0.22);
  forme(t, corps, teinte, { rond: 0.55, graine: 5 }, () => {
    plis(t, teinte);
    marque?.();
  });
  tige(t, ligne(-0.1, -0.21, 0, -0.19, 0.1, -0.21), 0.035, PALETTE.boisFonce);
}

/** Sac ouvert, bord roulé, plein à ras bord. `tas` peint le contenu par-dessus le bord arrière. */
export function sacOuvert(t: Toile, teinte: string, contenu: string, grains?: () => void, marque?: () => void): void {
  const corps = souple(-0.27, -0.12, -0.34, 0.1, -0.32, 0.36, -0.12, 0.44, 0.14, 0.44, 0.32, 0.36, 0.34, 0.1, 0.27, -0.12);
  forme(t, corps, teinte, { rond: 0.5, graine: 5 }, () => {
    plis(t, teinte);
    marque?.();
  });
  forme(t, rond(0, -0.11, 0.33, 0.13, 4, 0.03), eclaircir(teinte, 0.25), { arete: 0.7, graine: 7 });
  forme(t, souple(-0.25, -0.1, -0.17, -0.22, -0.02, -0.29, 0.15, -0.23, 0.25, -0.1, 0.12, -0.04, -0.12, -0.04), contenu, { rond: 0.35, ep: t.fin * 1.2 }, grains);
}

/** Tas à la base arrondie, sommet au milieu. */
export const tas = (x: number, y: number, l: number, h: number): Vec[] =>
  souple(x - l / 2, y, x - l * 0.36, y - h * 0.42, x - l * 0.12, y - h * 0.93, x + l * 0.08, y - h * 0.96, x + l * 0.33, y - h * 0.46, x + l / 2, y, x + l * 0.2, y + h * 0.1, x - l * 0.2, y + h * 0.1);

/** Épi : grains en chevron le long d'une tige, sommet vers -y local. */
export function epi(t: Toile, x: number, y: number, long: number, angle: number, couleur: string, rangs = 4): void {
  poser(t, x, y, angle, 1, () => {
    const r = long / rangs;
    for (let i = 0; i <= rangs; i++) {
      for (const s of i === rangs ? [0] : [-1, 1]) {
        const g = rond(s * r * 0.36, -i * r, r * 0.34, r * 0.66, i + 2, 0.02, s * 0.5);
        remplir(t.ctx, g, i % 2 ? couleur : eclaircir(couleur, 0.25));
        filet(t.ctx, g, alpha(PALETTE.encre, 0.85), t.fin, true);
      }
    }
  });
}

/** Feuille en amande, avec sa nervure, de (x0, y0) à (x1, y1). */
export function feuille(t: Toile, x0: number, y0: number, x1: number, y1: number, largeur: number, couleur: string): void {
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [nx, ny] = [(-(y1 - y0) / l) * largeur * 0.5, ((x1 - x0) / l) * largeur * 0.5];
  const f = [...ligne(x0, y0, mx + nx, my + ny, x1, y1), ...ligne(x1, y1, mx - nx, my - ny, x0, y0).slice(1, -1)];
  forme(t, f, couleur, { arete: 0.5, ep: t.fin * 1.5 });
  if (t.detail) trait(t, points(x0, y0, x0 + (x1 - x0) * 0.8, y0 + (y1 - y0) * 0.8), alpha(PALETTE.encre, 0.5));
}

/** Seau de douelles à deux cercles de fer, anse levée. L'ouverture est peinte par `dedans`, centrée en (0, -0.08), 0,29 × 0,1. */
export function seau(t: Toile, bois: string, dedans: () => void): void {
  tige(t, ligne(-0.31, -0.08, -0.25, -0.33, 0, -0.42, 0.25, -0.33, 0.31, -0.08), 0.025, PALETTE.fer);
  const corps = [...points(-0.33, -0.08), ...ligne(-0.25, 0.36, -0.13, 0.425, 0, 0.44, 0.13, 0.425, 0.25, 0.36), ...points(0.33, -0.08)];
  forme(t, corps, bois, { graine: 3 }, () => {
    for (const u of [-0.66, -0.33, 0, 0.33, 0.66]) trait(t, points(u * 0.33, -0.05, u * 0.26, 0.44), alpha(PALETTE.encre, 0.6));
    remplir(t.ctx, points(0.12, -0.1, 0.4, -0.1, 0.4, 0.5, 0.1, 0.5), alpha(PALETTE.fondOmbre, 0.25));
    remplir(t.ctx, points(-0.3, -0.1, -0.18, -0.1, -0.14, 0.5, -0.24, 0.5), alpha(PALETTE.jour, 0.25));
    for (const [y, w] of [[0.09, 0.31], [0.29, 0.28]] as const) {
      trait(t, ligne(-w, y - 0.03, 0, y + 0.05, w, y - 0.03), PALETTE.encre, 0.06 + t.fin);
      trait(t, ligne(-w, y - 0.03, 0, y + 0.05, w, y - 0.03), '#77757f', 0.045);
    }
  });
  forme(t, rond(0, -0.08, 0.335, 0.125), eclaircir(bois, 0.35), { graine: 4 });
  dedans();
}

/** Panier d'osier tressé, vu de trois quarts : `contenu` est peint derrière le bord avant. */
export function panier(t: Toile, osier: string, contenu: () => void): void {
  forme(t, rond(0, 0.03, 0.4, 0.14), assombrir(osier, 0.5));
  contenu();
  const corps = [...ligne(-0.41, 0.03, -0.25, 0.12, 0, 0.16, 0.25, 0.12, 0.41, 0.03), ...ligne(0.31, 0.38, 0.15, 0.43, 0, 0.44, -0.15, 0.43, -0.31, 0.38)];
  forme(t, corps, osier, { rond: 0.35, graine: 6 }, () => {
    for (let r = 0; r < 3; r++) {
      for (let i = -5; i <= 5; i++) {
        const [x, y] = [(i + (r % 2) * 0.5) * 0.085, 0.2 + r * 0.085 - Math.abs(i) * 0.008];
        trait(t, ligne(x - 0.032, y, x, y - 0.014, x + 0.032, y), i % 2 ? eclaircir(osier, 0.45) : assombrir(osier, 0.5), 0.028);
      }
    }
  });
  tige(t, ligne(-0.41, 0.03, -0.25, 0.12, 0, 0.16, 0.25, 0.12, 0.41, 0.03), 0.045, eclaircir(osier, 0.15));
}

/** Tonnelet couché, fond visible à droite. */
export function tonnelet(t: Toile, bois: string, fond?: () => void): void {
  const corps = [...ligne(-0.32, -0.25, -0.05, -0.32, 0.2, -0.27), ...ligne(0.2, 0.27, -0.05, 0.32, -0.32, 0.25), ...ligne(-0.4, 0.13, -0.43, 0, -0.4, -0.13)];
  forme(t, corps, bois, { graine: 2 }, () => {
    for (const v of [-0.17, -0.06, 0.06, 0.17]) trait(t, ligne(-0.44, v * 0.9, -0.05, v * 1.15, 0.22, v), alpha(PALETTE.encre, 0.55));
    remplir(t.ctx, points(-0.5, 0.1, 0.3, 0.1, 0.3, 0.4, -0.5, 0.4), alpha(PALETTE.fondOmbre, 0.28));
    remplir(t.ctx, points(-0.5, -0.2, 0.3, -0.2, 0.3, -0.1, -0.5, -0.1), alpha(PALETTE.jour, 0.3));
    for (const x of [-0.29, -0.02]) {
      const arc = ligne(x, -0.36, x - 0.075, -0.15, x - 0.085, 0, x - 0.075, 0.15, x, 0.36);
      trait(t, arc, PALETTE.encre, 0.055 + t.fin);
      trait(t, arc, '#77757f', 0.042);
    }
  });
  forme(t, rond(0.2, 0, 0.17, 0.27), eclaircir(bois, 0.25), { graine: 3 }, () => {
    for (const u of [-0.08, 0, 0.08]) trait(t, points(0.2 + u, -0.3, 0.2 + u, 0.3), alpha(PALETTE.encre, 0.5));
    fond?.();
  });
}
