import { MEUBLES } from '../../donnees/meubles';
import { familleDe } from '../../donnees/richesses-meubles';
import { type MobilierPose, MOBILIER } from '../../donnees/mobilier';
import type { Vec } from '../contrat';
import { tourner } from '../formes';
import { type Ctx, M, type P, aplat, ourlet, piece, pinceau, plaque, rond, teinte, tige, traits } from './pinceaux';
import { GRANDEUR as G } from './dessin';
import type { Pose } from './poses';

/** Où se place un corps pour se servir d'un meuble, et ce qui passe par-dessus lui. */

export interface Usage {
  /** Place dans le repère du meuble (centre, dos vers y négatif), et direction du regard. */
  x: number;
  y: number;
  angle: number;
  pose: Pose;
  /**
   * Ordre de peinture :
   *   dessus      après le meuble                          (siège, sol devant un coffre)
   *   traverse    `partie: 'bas'`, le meuble, puis `partie: 'haut'`   (attablé, derrière un étal)
   *   couverture  après le lit, puis `dessinerCouverture`
   *   haut        après le meuble, sans les jambes          (dans un baquet)
   */
  ordre: 'dessus' | 'traverse' | 'couverture' | 'haut';
}

const [BAS, HAUT] = [Math.PI / 2, -Math.PI / 2];
/** Du crâne aux hanches, une fois couché : place la tête sur l'oreiller. */
const TETE_COUCHEE = 0.435 * G;

const u = (x: number, y: number, angle: number, pose: Pose, ordre: Usage['ordre'] = 'dessus'): Usage => ({ x, y, angle, pose, ordre });
/** Le milieu du matelas du haut, et du bas, dans des lits superposés (m). */
export const [LIT_DU_HAUT, LIT_DU_BAS] = [-0.195, 0.235];
/** Largeur d'une personne assise, coudes au corps. */
const PLACE_ASSISE = 0.5 * G;
/** Places réparties sur une largeur : une par personne assise. */
const rang = (l: number, pas = PLACE_ASSISE): number[] => {
  const n = Math.max(1, Math.floor((l + 0.05) / pas));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) / n - 0.5) * l);
};

/** Toutes les places d'un meuble du catalogue ou d'un objet du dehors ; liste vide s'il ne sert à personne. */
export function usagesDe(type: string): Usage[] {
  const m = MEUBLES[type];
  if (m) {
    const devant = m.h / 2 + 0.3 * G;
    // Lits superposés : celui du haut, puis celui du bas, dont on ne voit que le côté qui dépasse.
    if (familleDe(type) === 'lits_superposes') return [LIT_DU_HAUT, 0.48].map((x) => u(x, -m.h / 2 + 0.27 + TETE_COUCHEE, HAUT, 'dormir_lit', 'couverture'));
    if (m.categorie === 'lit') return (m.l >= 1.4 ? [-m.l * 0.23, m.l * 0.23] : [0]).map((x) => u(x, -m.h / 2 + 0.27 + TETE_COUCHEE, HAUT, 'dormir_lit', 'couverture'));
    if (m.categorie === 'siege') return rang(m.l).map((x) => u(x, 0.02, BAS, 'assis'));
    if (type === 'souche') return [u(0, 0, BAS, 'assis')];
    if (m.categorie === 'table') {
      const y = m.h / 2 + 0.19 * G;
      return rang(m.l, 0.6 * G).flatMap((x) => [u(x, -y, BAS, 'manger', 'traverse'), u(x, y, HAUT, 'manger', 'traverse')]);
    }
    if (m.categorie === 'bain') return m.l < 0.8 ? [u(0, devant, HAUT, 'chauffer')] : [u(m.l > m.h * 1.3 ? -m.l * 0.18 : 0, 0, m.l > m.h * 1.3 ? 0 : BAS, 'laver', 'haut')];
    if (type === 'foyer') return [0, 1, 2, 3].map((i) => u(Math.cos(i * BAS + 0.4) * (0.4 + 0.46 * G), Math.sin(i * BAS + 0.4) * (0.4 + 0.46 * G), i * BAS + 0.4 + Math.PI, 'chauffer'));
    if (m.categorie === 'cuisson') return [u(0, m.h / 2 + 0.38 * G, HAUT, 'chauffer'), u(0, m.h / 2 + 0.3 * G, HAUT, 'cuisiner')];
    if (['coffre'].includes(type) || m.categorie === 'tresor') return [u(0, devant, HAUT, 'ouvrir_coffre')];
    if (type === 'metier_tapisserie') return [u(0, m.h / 2 + 0.16 * G, HAUT, 'tisser')];
    if (m.categorie === 'preparation') return rang(m.l, 0.8).map((x) => u(x, devant - 0.06, HAUT, 'marteler'));
    return [];
  }
  const o = (MOBILIER as Record<string, { mode: string }>)[type] as MobilierPose | undefined;
  if (!o || o.mode !== 'pose') return [];
  switch (type) {
    case 'banc_jardin': return rang(o.l).map((x) => u(x, 0.02, BAS, 'assis'));
    case 'puits': return [u(0, o.h / 2 + 0.18 * G, HAUT, 'puiser')];
    case 'etal': return [u(-0.35, -o.h / 2 - 0.22, BAS, 'tenir_etal', 'traverse')];
    case 'charrette': return [u(0, o.h / 2 - 0.36 + 0.38 * G, HAUT, 'pousser')];
    case 'panneau': return [u(0, 0.24 + 0.36 * G, HAUT, 'lire')];
    default: return [];
  }
}

/** Passe une place du repère du meuble au monde. */
export function dansLeMonde(place: Pick<Usage, 'x' | 'y' | 'angle'>, meuble: { x: number; y: number; angle: number }): Vec & { angle: number } {
  const q = tourner(place, meuble.angle);
  return { x: meuble.x + q.x, y: meuble.y + q.y, angle: meuble.angle + place.angle };
}

/**
 * La couverture qui passe par-dessus les dormeurs, dans le repère du lit : on ne voit plus que les têtes et la forme
 * des corps, qui respire. `l` et `h` : taille du lit ; `dormeurs` : leur place en x et leur taille (celle de l'apparence, sans GRANDEUR).
 */
export function dessinerCouverture(ctx: Ctx, o: { l: number; h: number; couleur: string; dormeurs: readonly { x: number; taille?: number }[]; phase?: number }): void {
  const b = pinceau(ctx);
  const t = teinte(o.couleur, 0.9);
  const y0 = -o.h / 2 + 0.6;
  const y1 = o.h / 2 - 0.07;
  const w = o.l / 2 - 0.05;
  const s = 0.008 * Math.sin((o.phase ?? 0) * Math.PI * 2);
  const nappe: P[] = [[-w, y0], [-w * 0.5, y0 - 0.012], [0, y0 + 0.008], [w * 0.5, y0 - 0.01], [w, y0], [w + 0.012, 0], [w, y1], [w * 0.4, y1 + 0.012], [-w * 0.4, y1 - 0.004], [-w, y1], [-w - 0.01, 0]];
  piece(b, nappe, t, 0.12);
  for (const d of o.dormeurs) {
    const k = (d.taille ?? 1) * G;
    const pieds = Math.min(y1 - 0.08, y0 + 1 * k);
    // Épaules, hanches, genoux, pieds : la bosse du corps.
    const corps: P[] = [[d.x - 0.2 * k, y0 + 0.02], [d.x, y0 - 0.02], [d.x + 0.2 * k, y0 + 0.02], [d.x + (0.27 + s) * k, y0 + 0.24], [d.x + 0.235 * k, y0 + 0.55 * k], [d.x + 0.2 * k, pieds - 0.2], [d.x + 0.17 * k, pieds], [d.x, pieds + 0.05], [d.x - 0.17 * k, pieds], [d.x - 0.2 * k, pieds - 0.2], [d.x - 0.235 * k, y0 + 0.55 * k], [d.x - (0.27 + s) * k, y0 + 0.24]];
    for (let i = 0; i < corps.length; i++) corps[i] = [Math.max(-w, Math.min(w, corps[i]![0])), corps[i]![1]];
    ctx.globalAlpha *= 0.55;
    aplat(b, corps.map(([x, y]) => [x - b.l.x * 0.045, y - b.l.y * 0.045] as const), t.o);
    aplat(b, corps.map(([x, y]) => [x - b.l.x * 0.02, y - b.l.y * 0.02] as const), t.o);
    aplat(b, corps, t.m);
    aplat(b, corps, t.m);
    aplat(b, corps.map(([x, y]) => [d.x + (x - d.x) * 0.72 + b.l.x * 0.03, y0 + 0.5 + (y - y0 - 0.5) * 0.86 + b.l.y * 0.03] as const), t.c);
    aplat(b, corps.map(([x, y]) => [d.x + (x - d.x) * 0.36 + b.l.x * 0.05, y0 + 0.42 + (y - y0 - 0.42) * 0.66 + b.l.y * 0.03] as const), t.a);
    ctx.globalAlpha /= 0.55;
    traits(b, [
      [d.x - 0.03, y0 + 0.3, d.x + 0.02, y0 + 0.6, d.x, pieds - 0.12],
      [d.x + 0.2 * k, y0 + 0.36, d.x + 0.29 * k, y0 + 0.44, d.x + 0.36 * k, y0 + 0.42],
      [d.x - 0.2 * k, y0 + 0.4, d.x - 0.28 * k, y0 + 0.5, d.x - 0.35 * k, y0 + 0.5],
      [d.x + 0.13 * k, pieds - 0.1, d.x + 0.22 * k, pieds - 0.05, d.x + 0.3 * k, pieds + 0.01],
    ].map((q) => q.map((v, i) => (i % 2 ? v : Math.max(-w, Math.min(w, v))))), t.t, 0.012);
  }
  ourlet(b, nappe, t.a, 0.012, 0.95);
  // Le drap rabattu.
  piece(b, [[-w - 0.005, y0 - 0.03], [0, y0 - 0.045], [w + 0.005, y0 - 0.03], [w + 0.005, y0 + 0.07], [0, y0 + 0.085], [-w - 0.005, y0 + 0.07]], M.lin, 0.5);
}

/** Poutre portée à deux, de l'épaule droite du premier à celle du second : à peindre après eux. */
export function dessinerPoutre(ctx: Ctx, a: Vec, b: Vec): void {
  const p = pinceau(ctx);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const c = Math.cos(angle);
  const n = Math.sin(angle);
  const q = (x: number, y: number): P => [a.x + x * c - y * n, a.y + x * n + y * c];
  tige(p, [q(-0.4, 0), q(l + 0.4, 0)], 0.15, M.manchePale, { plat: true });
  traits(p, [[...q(-0.3, 0.03), ...q(l * 0.5, 0.015), ...q(l + 0.3, 0.035)], [...q(-0.35, -0.035), ...q(l * 0.4, -0.02), ...q(l * 0.8, -0.04)]], M.manchePale.t, 0.011);
  piece(p, plaque(...q(l * 0.45, 0.005), 0.05, 0.04, angle), M.manche, 0.2, 0);
  for (const x of [-0.4, l + 0.4]) piece(p, rond(...q(x, 0), 0.032, 0.072, angle), M.aubier, 0.2, p.ep);
}
