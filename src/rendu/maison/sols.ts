import { type MateriauSol, SOLS } from '../../donnees/materiaux';
import type { Piece, SolPeint } from '../../modele/plan';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { petitsTraits } from '../encre';
import { type Boite, boite, ovale, tourner } from '../formes';
import { type Galet, PAS_GALETS, formeGalet, galet, peindreGalets } from '../exterieur/routes-matieres';
import { PALETTE, assombrir, eclaircir, varierDe } from '../palette';
import { blocsPierre, carreaux, dallesIrregulieres, planches, terreBattue, voilePeint } from '../textures';
import { ombreInterne } from '../volume';
import { peindreMorceaux } from './sols-peints';
import { dessinerMotifRiche, dessinerSolRiche } from './sols-riches';
import { convexe, dansRepere, mesurer } from './textures-riches';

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

/** Lit de terre claire sous une couche serrée de cailloux, les mêmes que ceux des chemins. */
function gravier(ctx: Ctx, poly: readonly Vec[], o: { graine: number; usure: number; teinte: string }): void {
  terreBattue(ctx, poly, { graine: o.graine, usure: 0, teinte: assombrir(o.teinte, 0.16) });
  dansRepere(ctx, poly, { x: 0, y: 0 }, 0, (b, px) => {
    if (px < 14) return;
    const galets: Galet[] = [];
    for (let u = Math.floor(b.x0 / PAS_GALETS) - 2; u * PAS_GALETS < b.x1 + PAS_GALETS; u++) {
      for (let v = Math.floor(b.y0 / PAS_GALETS) - 2; v * PAS_GALETS < b.y1 + PAS_GALETS; v++) galets.push(formeGalet(u, v, galet(u, v)));
    }
    peindreGalets(ctx, galets, o.teinte);
  });
  voilePeint(ctx, poly, { graine: o.graine, force: 0.2, taille: 4 });
}

function texturer(ctx: Ctx, m: MateriauSol, poly: readonly Vec[], angle: number, graine: number): void {
  const o = { graine, angle, usure: m.usure, teinte: varierDe(m.teinte, hacher(graine, 1), hacher(graine, 2), 0.06) };
  if (m.texture === 'planches') planches(ctx, poly, { ...o, largeur: m.taille });
  else if (m.texture === 'dalles') dallesIrregulieres(ctx, poly, { ...o, taille: m.taille, irregularite: m.irregularite, mousse: 0 });
  else if (m.texture === 'paves') blocsPierre(ctx, poly, { ...o, largeur: m.taille * 1.3, hauteur: m.taille });
  else if (m.texture === 'gravier') gravier(ctx, poly, o);
  else if (m.texture === 'carreaux') carreaux(ctx, poly, { ...o, taille: m.taille, teinte2: m.teinte2, decale: m.decale });
  else {
    terreBattue(ctx, poly, o);
    // Un peu de paille répandue par les allées et venues.
    petitsTraits(ctx, poly, { graine, densite: 5, longueur: 0.16, desordre: 3, ep: 0.018, couleur: PALETTE.paille, opacite: 0.75 });
    petitsTraits(ctx, poly, { graine: graine + 1, densite: 4, longueur: 0.13, desordre: 3, ep: 0.014, couleur: eclaircir(PALETTE.paille, 0.5), opacite: 0.7 });
  }
}

function milieu(interieur: readonly Vec[], angle: number): { b: Boite; tour: number } {
  if (convexe(interieur)) return { b: boite(interieur), tour: 0 };
  const { c, utile: u } = mesurer(interieur, angle);
  const o = tourner({ x: (u.x0 + u.x1) / 2, y: (u.y0 + u.y1) / 2 }, angle);
  const [l, h] = [(u.x1 - u.x0) / 2, (u.y1 - u.y0) / 2];
  return { b: { x0: c.x + o.x - l, x1: c.x + o.x + l, y0: c.y + o.y - h, y1: c.y + o.y + h }, tour: angle };
}

/**
 * Sol d'une salle entière, convexe ou non. `contour` va jusqu'à l'axe des murs, `interieur` s'arrête à leur pied. `env` : pour l'éclat
 * nocturne des filets d'or. `peints` : morceaux d'autres sols, posés par-dessus (`solsDedans` du modèle).
 */
export function dessinerSol(ctx: Ctx, piece: Pick<Piece, 'contour' | 'sol'> & Partial<Piece>, interieur: readonly Vec[], graine: number, env?: Env, peints?: readonly SolPeint[]): void {
  const m = SOLS[piece.sol];
  if (!m) throw new Error(`Sol inconnu : ${piece.sol}`);
  const angle = orientation(piece.contour) + (m.texture === 'terre' ? hacher(graine, 3) : 0);
  if (!dessinerSolRiche(ctx, m, piece.contour, interieur, angle, graine, env)) texturer(ctx, m, piece.contour, angle, graine);
  if (peints?.length) peindreMorceaux(ctx, piece.contour, peints, graine, env, dessinerRevetement);
  // Usure : le milieu de la pièce, plus foulé, est plus clair.
  // Une salle en L ou en biais : le milieu de sa plus grande partie droite.
  const { b, tour } = milieu(interieur, angle);
  ctx.save();
  ctx.beginPath();
  interieur.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.clip();
  voilePeint(ctx, ovale((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.x1 - b.x0) * 0.36, (b.y1 - b.y0) * 0.34, graine, 0.12, tour), { graine: graine + 3, force: 0.16, taille: 2, sombre: PALETTE.jour });
  ctx.restore();
  ombreInterne(ctx, interieur, 0.62, 0.34);
  ombreInterne(ctx, interieur, 0.16, 0.42);
}

/** La matière d'un sol sur toute une zone, sans rien de ce qui dit « pièce ». À découper par l'appelant ; rien n'y dépend de la zone. */
export function dessinerRevetement(ctx: Ctx, m: MateriauSol, zone: Boite, graine: number, env?: Env): void {
  const poly = [{ x: zone.x0, y: zone.y0 }, { x: zone.x1, y: zone.y0 }, { x: zone.x1, y: zone.y1 }, { x: zone.x0, y: zone.y1 }];
  if (dessinerMotifRiche(ctx, m, poly, graine, env)) return;
  if (m.texture === 'terre') terreBattue(ctx, poly, { graine, usure: m.usure, teinte: varierDe(m.teinte, hacher(graine, 1), hacher(graine, 2), 0.06) });
  else texturer(ctx, m, poly, 0, graine);
}
