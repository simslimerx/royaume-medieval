import { type MateriauSol, SOLS } from '../../donnees/materiaux';
import type { Piece } from '../../modele/plan';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { petitsTraits } from '../encre';
import { boite, ovale } from '../formes';
import { PALETTE, eclaircir, varierDe } from '../palette';
import { carreaux, dallesIrregulieres, planches, terreBattue, voilePeint } from '../textures';
import { ombreInterne } from '../volume';
import { dessinerSolRiche } from './sols-riches';

type Ctx = CanvasRenderingContext2D;

/** Direction de la plus longue arête : les planches et les carreaux s'y alignent. */
export function orientation(contour: readonly Vec[]): number {
  let max = 0;
  let angle = 0;
  contour.forEach((a, i) => {
    const b = contour[(i + 1) % contour.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l <= max + 0.01) return;
    max = l;
    angle = Math.atan2(b.y - a.y, b.x - a.x);
  });
  // 0 et 180° sont la même pose : on garde l'angle entre -90° et 90°.
  return angle > Math.PI / 2 + 1e-6 ? angle - Math.PI : angle <= -Math.PI / 2 + 1e-6 ? angle + Math.PI : angle;
}

function texturer(ctx: Ctx, m: MateriauSol, poly: readonly Vec[], angle: number, graine: number): void {
  const o = { graine, angle, usure: m.usure, teinte: varierDe(m.teinte, hacher(graine, 1), hacher(graine, 2), 0.06) };
  if (m.texture === 'planches') planches(ctx, poly, { ...o, largeur: m.taille });
  else if (m.texture === 'dalles') dallesIrregulieres(ctx, poly, { ...o, taille: m.taille, irregularite: m.irregularite, mousse: 0 });
  else if (m.texture === 'carreaux') carreaux(ctx, poly, { ...o, taille: m.taille, teinte2: m.teinte2, decale: m.decale });
  else {
    terreBattue(ctx, poly, o);
    // Un peu de paille répandue par les allées et venues.
    petitsTraits(ctx, poly, { graine, densite: 5, longueur: 0.16, desordre: 3, ep: 0.018, couleur: PALETTE.paille, opacite: 0.75 });
    petitsTraits(ctx, poly, { graine: graine + 1, densite: 4, longueur: 0.13, desordre: 3, ep: 0.014, couleur: eclaircir(PALETTE.paille, 0.5), opacite: 0.7 });
  }
}

/** Sol d'une pièce. `contour` va jusqu'à l'axe des murs, `interieur` s'arrête à leur pied. `env` : pour l'éclat nocturne des filets d'or. */
export function dessinerSol(ctx: Ctx, piece: Piece, interieur: readonly Vec[], graine: number, env?: Env): void {
  const m = SOLS[piece.sol];
  if (!m) throw new Error(`Sol inconnu : ${piece.sol}`);
  const angle = orientation(piece.contour) + (m.texture === 'terre' ? hacher(graine, 3) : 0);
  if (!dessinerSolRiche(ctx, m, piece.contour, interieur, angle, graine, env)) texturer(ctx, m, piece.contour, angle, graine);
  // Usure : le milieu de la pièce, plus foulé, est plus clair.
  const b = boite(interieur);
  ctx.save();
  ctx.beginPath();
  interieur.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.clip();
  voilePeint(ctx, ovale((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.x1 - b.x0) * 0.36, (b.y1 - b.y0) * 0.34, graine, 0.12), { graine: graine + 3, force: 0.16, taille: 2, sombre: PALETTE.jour });
  ctx.restore();
  ombreInterne(ctx, interieur, 0.62, 0.34);
  ombreInterne(ctx, interieur, 0.16, 0.42);
}
