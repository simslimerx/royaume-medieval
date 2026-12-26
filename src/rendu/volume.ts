import type { Env, Lumiere, ObjetScene, Vec } from './contrat';
import { ajouter, angleCtx, tracer } from './encre';
import { aire, boite, tourner } from './formes';
import { PALETTE, alpha } from './palette';

/**
 * Donner du volume. Convention peinte : la lumière du dessin vient toujours du HAUT-GAUCHE
 * de l'écran, même si l'objet est tourné (les fonctions compensent la rotation du contexte).
 */

/** Direction VERS la lumière, dans le repère courant du contexte. */
export function versLumiere(ctx: CanvasRenderingContext2D): Vec {
  return tourner({ x: -0.6, y: -0.8 }, -angleCtx(ctx));
}

/** Arêtes claires côté lumière, sombres à l'opposé. Donne l'épaisseur d'un plateau, d'un bloc, d'un mur. */
export function biseau(ctx: CanvasRenderingContext2D, poly: readonly Vec[], largeur = 0.06, force = 0.5): void {
  const L = versLumiere(ctx);
  const s = aire(poly) > 0 ? 1 : -1;
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l < 1e-6) continue;
    // Normale sortante du côté, comparée à la direction de la lumière.
    const d = (((b.y - a.y) / l) * L.x - ((b.x - a.x) / l) * L.y) * s;
    ctx.strokeStyle = alpha(d > 0 ? PALETTE.jour : PALETTE.fondOmbre, Math.abs(d) * force * 0.55);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = largeur * 2;
    ctx.stroke();
    ctx.lineWidth = largeur;
    ctx.stroke();
  }
  ctx.restore();
}

/** Assombrit doucement l'INTÉRIEUR le long du contour : pied des murs, creux, bords d'un tapis. */
export function ombreInterne(ctx: CanvasRenderingContext2D, poly: readonly Vec[], largeur = 0.5, force = 0.45, couleur: string = PALETTE.fondOmbre): void {
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  contoursFondus(ctx, poly, largeur, force, couleur);
  ctx.restore();
}

/** Ombre douce tout AUTOUR d'une forme posée au sol (à peindre avant la forme) : ancre maison, meuble, tronc. */
export function ombreContact(ctx: CanvasRenderingContext2D, poly: readonly Vec[], largeur = 0.25, force = 0.4, couleur: string = PALETTE.fondOmbre): void {
  ctx.save();
  contoursFondus(ctx, poly, largeur, force, couleur);
  ctx.restore();
}

function contoursFondus(ctx: CanvasRenderingContext2D, poly: readonly Vec[], largeur: number, force: number, couleur: string): void {
  const pas = 7;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(couleur, 1 - Math.pow(1 - Math.min(0.98, force), 1 / pas));
  tracer(ctx, poly);
  for (let i = 1; i <= pas; i++) {
    ctx.lineWidth = 2 * largeur * (i / pas) ** 1.4;
    ctx.stroke();
  }
}

/** Dégradé de lumière sur un pan de toit ; `angle` = direction de la descente. Clair face à la lumière, sombre sinon. */
export function eclairerPan(ctx: CanvasRenderingContext2D, poly: readonly Vec[], angle: number, force = 0.35): void {
  const L = versLumiere(ctx);
  const face = Math.cos(angle) * L.x + Math.sin(angle) * L.y; // 1 = le pan regarde la lumière
  const b = boite(poly.map((p) => tourner(p, -angle)));
  const c = face > 0 ? PALETTE.jour : PALETTE.fondOmbre;
  const f = Math.abs(face) * force;
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  ctx.rotate(angle);
  const g = ctx.createLinearGradient(b.x0, 0, b.x1, 0);
  g.addColorStop(0, alpha(c, f * 0.6));
  g.addColorStop(1, alpha(c, f));
  ctx.fillStyle = g;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  // Léger assombrissement au faîte et à la gouttière.
  const g2 = ctx.createLinearGradient(b.x0, 0, b.x1, 0);
  g2.addColorStop(0, alpha(PALETTE.fondOmbre, 0.16));
  g2.addColorStop(0.18, alpha(PALETTE.fondOmbre, 0));
  g2.addColorStop(0.8, alpha(PALETTE.fondOmbre, 0));
  g2.addColorStop(1, alpha(PALETTE.fondOmbre, 0.2));
  ctx.fillStyle = g2;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  ctx.restore();
}

/** Volume arrondi (tonneau, coussin, houppier) : à appeler après le remplissage, avant le contour. */
export function bomber(ctx: CanvasRenderingContext2D, poly: readonly Vec[], force = 0.45): void {
  const L = versLumiere(ctx);
  const b = boite(poly);
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  const r = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2;
  ctx.save();
  tracer(ctx, poly);
  ctx.clip();
  const g = ctx.createRadialGradient(cx + L.x * r * 0.45, cy + L.y * r * 0.45, r * 0.05, cx, cy, r * 1.15);
  g.addColorStop(0, alpha(PALETTE.jour, force * 0.7));
  g.addColorStop(0.45, alpha(PALETTE.jour, 0));
  g.addColorStop(0.55, alpha(PALETTE.fondOmbre, 0));
  g.addColorStop(1, alpha(PALETTE.fondOmbre, force));
  ctx.fillStyle = g;
  ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
  ctx.restore();
}

/** Ombre portée d'un volume droit posé au sol, de hauteur `hauteur` (m). À appeler dans `dessinerOmbre`. */
export function ombreVolume(ctx: CanvasRenderingContext2D, poly: readonly Vec[], hauteur: number, env: Env): void {
  const dx = env.ombre.dx * hauteur;
  const dy = env.ombre.dy * hauteur;
  tracer(ctx, poly);
  ctx.fill();
  ombreSuspendue(ctx, poly, hauteur, env);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    ctx.beginPath();
    ajouter(ctx, [a, b, { x: b.x + dx, y: b.y + dy }, { x: a.x + dx, y: a.y + dy }]);
    ctx.fill();
  }
}

/** Ombre d'une forme suspendue (houppier, enseigne, auvent) : décalée, sans relier au sol. */
export function ombreSuspendue(ctx: CanvasRenderingContext2D, poly: readonly Vec[], hauteur: number, env: Env): void {
  tracer(ctx, poly.map((p) => ({ x: p.x + env.ombre.dx * hauteur, y: p.y + env.ombre.dy * hauteur })));
  ctx.fill();
}

/**
 * Place dans le monde un objet dessiné autour de (0, 0) sans rotation.
 * Tourne aussi le vecteur d'ombre et transforme les lumières : l'objet n'a rien à calculer.
 */
export function placer(objet: ObjetScene, x: number, y: number, angle = 0, echelle = 1): ObjetScene {
  const local = (env: Env): Env => {
    const o = tourner({ x: env.ombre.dx, y: env.ombre.dy }, -angle);
    return { ...env, pxParM: env.pxParM * echelle, ombre: { dx: o.x, dy: o.y, force: env.ombre.force } };
  };
  const dans = (ctx: CanvasRenderingContext2D, env: Env, f: (c: CanvasRenderingContext2D, e: Env) => void): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(echelle, echelle);
    f(ctx, local(env));
    ctx.restore();
  };
  const point = (p: Vec): Vec => {
    const q = tourner(p, angle);
    return { x: x + q.x * echelle, y: y + q.y * echelle };
  };
  const place: ObjetScene = {
    couche: objet.couche,
    brille: objet.brille,
    get opacite() {
      return objet.opacite;
    },
    dessiner: (ctx, env) => dans(ctx, env, (c, e) => objet.dessiner(c, e)),
  };
  if (objet.dessinerOmbre) place.dessinerOmbre = (ctx, env) => dans(ctx, env, (c, e) => objet.dessinerOmbre!(c, e));
  if (objet.lumieres) {
    place.lumieres = (env) =>
      objet.lumieres!(local(env)).map((l): Lumiere => ({ ...l, ...point(l), rayon: l.rayon * echelle, decoupe: l.decoupe?.map(point) }));
  }
  return place;
}
