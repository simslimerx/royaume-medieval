import type { MateriauSol } from '../../donnees/materiaux';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, ajouter, contourEncre } from '../encre';
import { PALETTE, assombrir, varierDe } from '../palette';
import { type Mesures, lustre, rentrer } from './textures-riches';

/** Ce que partagent les sols riches : la pièce à couvrir, sa bordure le long des murs, le quadrillage du motif. */
type Ctx = CanvasRenderingContext2D;

/** Pièce à couvrir : `contour` jusqu'à l'axe des murs, `pied` jusqu'à leur pied. */
export interface Salle extends Mesures {
  contour: readonly Vec[];
  pied: readonly Vec[];
  angle: number;
  graine: number;
  /** Dehors : le motif seul, ancré sur `c`, sans bordure, sans médaillon et sans reflets. */
  nu?: true;
  /** Couleur de l'or des filets selon l'heure ; le jour, elle revient à l'identique. */
  dorer(or: string): string;
}

/** Peint l'anneau qui longe les murs, de `d0` à `d1` mètres de leur pied (0 : depuis l'axe des murs). */
export function anneau(ctx: Ctx, s: Salle, d0: number, d1: number, couleur: string): void {
  ctx.beginPath();
  ajouter(ctx, d0 <= 0 ? s.contour : rentrer(s.pied, d0));
  ajouter(ctx, rentrer(s.pied, d1));
  ctx.fillStyle = couleur;
  ctx.fill('evenodd');
}

export const largeurBordure = (m: MateriauSol, s: Salle): number => Math.min(m.bordure ?? 0, s.etroit * 0.3);

/** Bordure en trois bandes, cernées d'encre. Elle s'amincit dans un réduit. */
export function bordure(ctx: Ctx, m: MateriauSol, s: Salle, fondBande: string, filet: string, a: number, b: number): number {
  if (s.nu) return 0;
  const l = largeurBordure(m, s);
  anneau(ctx, s, 0, l, varierDe(fondBande, 0.45, hacher(s.graine, 4), 0.06));
  anneau(ctx, s, l * a, l * b, filet);
  for (const d of [l * a, l * b, l]) contourEncre(ctx, rentrer(s.pied, d), { ep: TRAIT.detail * 1.3, graine: s.graine + d * 9, couleur: assombrir(PALETTE.encreDouce, 0.2) });
  return l;
}

/** Reflets d'un sol ciré ou poli, dans une pièce seulement. */
export const polir = (ctx: Ctx, s: Salle, force: number): void => {
  if (!s.nu) lustre(ctx, s.pied, s.graine, force);
};

/** Cases carrées d'un quadrillage centré sur l'origine, qui touchent la boîte. */
export function* cases(b: { x0: number; y0: number; x1: number; y1: number }, T: number): Generator<[number, number]> {
  for (let i = Math.ceil(b.x0 / T - 0.5); (i - 0.5) * T < b.x1; i++) for (let j = Math.ceil(b.y0 / T - 0.5); (j - 0.5) * T < b.y1; j++) yield [i, j];
}
export const carre = (x: number, y: number, e: number): Vec[] => [{ x: x - e, y: y - e }, { x: x + e, y: y - e }, { x: x + e, y: y + e }, { x: x - e, y: y + e }];
