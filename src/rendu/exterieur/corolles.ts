import type { Vec } from '../contrat';
import { TRAIT, ajouter } from '../encre';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { face } from './pinceaux';

/** Fleurs et feuilles dessinées en peu de tracés, pour les massifs, les bacs, le potager et la vigne. */

type Ctx = CanvasRenderingContext2D;

interface Corolle {
  petales: number;
  /** Distance du milieu des pétales, demi-longueur et demi-largeur, en fraction de `r`. */
  dist: number;
  long: number;
  large: number;
  tour: number;
}

/** Une couronne de pétales en peu de gestes : cerne commun, pétales, côté clair, côté à l'ombre. */
function couronne(ctx: Ctx, x: number, y: number, r: number, couleur: string, c: Corolle, L: Vec, cerne = Math.min(TRAIT.fin * 1.5, r * 0.3)): void {
  const tracer = (garder: (a: number) => boolean): void => {
    ctx.beginPath();
    for (let i = 0; i < c.petales; i++) {
      const a = c.tour + (i / c.petales) * 6.283;
      if (!garder(a)) continue;
      const [ux, uy] = [Math.cos(a), Math.sin(a)];
      ctx.moveTo(x + ux * r * (c.dist + c.long), y + uy * r * (c.dist + c.long));
      ctx.ellipse(x + ux * r * c.dist, y + uy * r * c.dist, r * c.long, r * c.large, a, 0, 6.2832);
    }
  };
  tracer(() => true);
  ctx.strokeStyle = assombrir(couleur, 0.72);
  ctx.lineWidth = cerne;
  ctx.stroke();
  ctx.fillStyle = couleur;
  ctx.fill();
  tracer((a) => face(a, L) < -0.25);
  ctx.fillStyle = assombrir(couleur, 0.18);
  ctx.fill();
  tracer((a) => face(a, L) > 0.35);
  ctx.fillStyle = eclaircir(couleur, 0.32);
  ctx.fill();
  tracer(() => true);
  ctx.strokeStyle = alpha(assombrir(couleur, 0.6), 0.45);
  ctx.lineWidth = Math.min(TRAIT.detail * 0.7, r * 0.07);
  ctx.stroke();
}

function rond(ctx: Ctx, x: number, y: number, r: number, couleur: string, trait: number = TRAIT.detail): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = couleur;
  ctx.fill();
  ctx.strokeStyle = assombrir(couleur, 0.6);
  ctx.lineWidth = trait;
  ctx.stroke();
}

/** Tulipe ouverte : une coupe de six pétales pointus autour d'un cœur sombre. */
export function tulipe(ctx: Ctx, x: number, y: number, r: number, couleur: string, tour: number, L: Vec): void {
  for (const [k, decal, clair] of [[1, 0, 0], [0.84, 1.047, 0.12]] as const) {
    const c = eclaircir(couleur, clair);
    const petale = (i: number): void => {
      const a = tour + decal + i * 2.0944;
      const [ux, uy] = [Math.cos(a) * r * k, Math.sin(a) * r * k];
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + ux * 0.35 - uy * 0.95, y + uy * 0.35 + ux * 0.95, x + ux * 0.85 - uy * 0.5, y + uy * 0.85 + ux * 0.5, x + ux * 1.12, y + uy * 1.12);
      ctx.bezierCurveTo(x + ux * 0.85 + uy * 0.5, y + uy * 0.85 - ux * 0.5, x + ux * 0.35 + uy * 0.95, y + uy * 0.35 - ux * 0.95, x, y);
    };
    ctx.beginPath();
    for (let i = 0; i < 3; i++) petale(i);
    ctx.strokeStyle = assombrir(couleur, 0.72);
    ctx.lineWidth = TRAIT.fin * 1.3;
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const f = face(tour + decal + i * 2.0944, L);
      ctx.beginPath();
      petale(i);
      ctx.fillStyle = f > 0 ? eclaircir(c, f * 0.35) : assombrir(c, -f * 0.28);
      ctx.fill();
    }
  }
  rond(ctx, x, y, r * 0.17, assombrir(couleur, 0.5));
  rond(ctx, x, y, r * 0.1, '#f4dc72', 0.004);
}

/** Tournesol : deux rangs de pétales pointus autour d'un large cœur brun grené. */
export function tournesol(ctx: Ctx, x: number, y: number, r: number, couleur: string, tour: number, L: Vec): void {
  couronne(ctx, x, y, r, assombrir(couleur, 0.14), { petales: 15, dist: 0.68, long: 0.34, large: 0.115, tour }, L);
  couronne(ctx, x, y, r, couleur, { petales: 14, dist: 0.6, long: 0.3, large: 0.115, tour: tour + 0.2 }, L, TRAIT.detail);
  rond(ctx, x, y, r * 0.44, '#5d3520', TRAIT.fin);
  ctx.beginPath();
  // Graines en spirale.
  for (let i = 2; i < 30; i++) {
    const a = i * 2.4 + tour;
    const d = r * 0.4 * Math.sqrt(i / 30);
    ctx.moveTo(x + Math.cos(a) * d + r * 0.024, y + Math.sin(a) * d);
    ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.024, 0, 7);
  }
  ctx.fillStyle = '#c98f45';
  ctx.fill();
  rond(ctx, x + L.x * r * 0.04, y + L.y * r * 0.04, r * 0.13, '#7f8a3a', 0.004);
}

/** Marguerite légère : pétales étroits, cœur jaune. */
export function paquerette(ctx: Ctx, x: number, y: number, r: number, couleur: string, tour: number, L: Vec, coeur: string = PALETTE.or): void {
  couronne(ctx, x, y, r, couleur, { petales: 10, dist: 0.6, long: 0.42, large: 0.17, tour }, L);
  rond(ctx, x, y, r * 0.32, coeur);
}

/** Pensée ou primevère : cinq pétales larges et un œil contrasté. */
export function pensee(ctx: Ctx, x: number, y: number, r: number, couleur: string, tour: number, L: Vec, oeil: string): void {
  couronne(ctx, x, y, r, couleur, { petales: 5, dist: 0.5, long: 0.48, large: 0.44, tour }, L);
  rond(ctx, x, y, r * 0.34, oeil, 0.004);
}

/** Touffe de lavande : coussin de petits épis violets, plus clairs au sommet. */
export function gerbeLavande(ctx: Ctx, x: number, y: number, r: number, couleur: string, tour: number, L: Vec, nb = 34): void {
  const lots = [assombrir(couleur, 0.24), couleur, eclaircir(couleur, 0.38)];
  const epi = (i: number, dx = 0, dy = 0): void => {
    const a = tour + i * 2.4;
    const d = r * Math.sqrt((i + 0.4) / nb) * (0.88 + 0.12 * Math.sin(i * 5.3 + tour));
    const [px, py] = [x + Math.cos(a) * d + dx, y + Math.sin(a) * d + dy];
    const [long, large] = [r * 0.2, r * 0.095];
    ctx.moveTo(px + Math.cos(a) * long, py + Math.sin(a) * long);
    ctx.ellipse(px, py, long, large, a, 0, 6.2832);
  };
  ctx.beginPath();
  for (let i = 0; i < nb; i++) epi(i);
  ctx.strokeStyle = assombrir(couleur, 0.7);
  ctx.lineWidth = Math.min(TRAIT.fin * 1.5, r * 0.2);
  ctx.stroke();
  lots.forEach((c, k) => {
    ctx.beginPath();
    for (let i = 0; i < nb; i++) {
      const lum = face(tour + i * 2.4, L) * Math.sqrt(i / nb) + 0.35 * Math.sin(i * 7.7);
      if ((lum < -0.3 ? 0 : lum < 0.3 ? 1 : 2) === k) epi(i);
    }
    ctx.fillStyle = c;
    ctx.fill();
  });
}

// ---------------------------------------------------------------- Grandes feuilles

/** Contour d'une feuille à lobes (vigne, courge), pétiole en (x, y), pointe dans la direction `a`. */
export function feuilleLobee(x: number, y: number, r: number, a: number, creux = 0.3): Vec[] {
  const pts: Vec[] = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const milieu = ((i - (n - 1) / 2) / n) * 5.3;
    for (const [d, k] of [[-0.4, 1 - creux], [-0.17, 0.92], [0, 1.08], [0.17, 0.92], [0.4, 1 - creux]] as const) {
      const b = milieu + d * (5.3 / n) * 1.1;
      const long = k * (1 - 0.13 * Math.abs(i - 2));
      pts.push({ x: x + Math.cos(a) * r * 0.32 + Math.cos(a + b) * r * long, y: y + Math.sin(a) * r * 0.32 + Math.sin(a + b) * r * long });
    }
  }
  pts.push({ x: x + Math.cos(a) * r * 0.1, y: y + Math.sin(a) * r * 0.1 });
  return pts;
}

/** Peint une feuille à lobes : cerne, deux tons, nervures en éventail. */
export function peindreFeuilleLobee(ctx: Ctx, pts: readonly Vec[], a: number, clair: string, sombre: string, encre: string, L: Vec, nervure: string): void {
  ctx.beginPath();
  ajouter(ctx, pts);
  ctx.strokeStyle = encre;
  ctx.lineWidth = TRAIT.fin * 1.4;
  ctx.stroke();
  ctx.fillStyle = clair;
  ctx.fill();
  const pied = pts[pts.length - 1]!;
  const milieu = Math.floor((pts.length - 1) / 2);
  // Les points tournent du flanc gauche (sin a, -cos a) vers le flanc droit.
  const gaucheClaire = Math.sin(a) * L.x - Math.cos(a) * L.y > 0;
  ctx.beginPath();
  ajouter(ctx, gaucheClaire ? pts.slice(milieu) : [...pts.slice(0, milieu + 1), pied]);
  ctx.fillStyle = sombre;
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const p = pts[i * 5 + 2]!;
    ctx.moveTo(pied.x, pied.y);
    ctx.lineTo(pied.x + (p.x - pied.x) * 0.82, pied.y + (p.y - pied.y) * 0.82);
  }
  ctx.strokeStyle = nervure;
  ctx.lineWidth = TRAIT.detail;
  ctx.stroke();
}
