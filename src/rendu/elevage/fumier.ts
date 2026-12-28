import type { Env } from '../contrat';
import { petitsTraits, remplir } from '../encre';
import { ovale } from '../formes';
import { alpha } from '../palette';
import { bomber } from '../volume';
import { tasDeFoin } from '../mobilier/marchandises';

/** Le tas de fumier de l'étable, en trois tailles : terre brune et paille mêlées. Centré en (0, 0), en mètres ; le moteur fait l'ombre. */
export const TAILLES_FUMIER = [{ des: 1, longueur: 0.9 }, { des: 8, longueur: 1.4 }, { des: 25, longueur: 1.9 }] as const;
export const tailleFumier = (charges: number): number => TAILLES_FUMIER.filter((t) => charges >= t.des).length - 1;
export function dessinerFumier(c: CanvasRenderingContext2D, taille: number, _env: Env): void {
  const l = TAILLES_FUMIER[taille]!.longueur;
  const pied = ovale(0, 0, l * 0.5, l * 0.4, 7, 0.16, 0, 34);
  tasDeFoin(c, pied, '#6b4d2f', 11);
  const haut = ovale(-0.03 * l, -0.03 * l, l * 0.33, l * 0.25, 9, 0.18, 0, 28);
  remplir(c, haut, alpha('#7a5a36', 0.75));
  bomber(c, haut, 0.4);
  petitsTraits(c, pied, { densite: 70, longueur: 0.1, desordre: 3, couleur: '#cdb469', graine: 5, opacite: 0.75 });
  petitsTraits(c, haut, { densite: 90, longueur: 0.07, desordre: 3, couleur: '#3e2a1a', graine: 6, opacite: 0.6 });
}
