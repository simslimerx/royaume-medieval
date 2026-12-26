import { echelle } from '../../rendu/chantiers/materiaux';
import type { Vec } from '../../rendu/contrat';
import type { Figure } from './foule';

/**
 * L'ombre de l'échelle. Celle que porte son dessin se perd dans l'ombre du mur : l'échelle, posée face au soleil, n'y
 * laisse qu'un trait. Celle-ci se pose par-dessus, comme celle des gens, et reste lisible à toute heure. Contre une
 * façade à l'ombre, elle irait sur le toit : on ne la pose pas (`Figure.ombre`). L'échafaudage, haut et large, a déjà la sienne.
 */

/** Raccourcie : le haut de la vraie tombe sur le mur, pas au sol. */
const RACCOURCI = 0.55;
/** Hauteur où s'appuie l'échelle (m) : celle de `creerMaisonEnChantier`. */
const HAUT_ECHELLE = 2.3;
/** Du pied et de la tête, tels que les règles les donnent, à ceux du dessin (m). */
const [AU_PIED, AU_MUR] = [0.25, 0.27] as const;

interface Appuis {
  echelle?: { pied: Vec; tete: Vec };
}
export function ombresDesAppuis(id: string, q: Appuis): Figure[] {
  const res: Figure[] = [];
  if (q.echelle) {
    const { pied, tete } = q.echelle;
    const long = Math.hypot(pied.x - tete.x, pied.y - tete.y);
    const u = { x: (pied.x - tete.x) / long, y: (pied.y - tete.y) / long };
    const l = long - AU_PIED - AU_MUR;
    const milieu = AU_MUR + l / 2;
    const h = HAUT_ECHELLE * RACCOURCI;
    // Au bord de l'image, un peu au-delà du bois : la pente se prolonge.
    const demi = l / 2 + 0.12;
    res.push({ id: `echelle/${id}`, x: tete.x + u.x * milieu, y: tete.y + u.y * milieu, angle: Math.atan2(u.y, u.x), demi, hauts: [], ombre: [h * (0.5 + demi / l), h * (0.5 - demi / l)], cle: `echelle|${l.toFixed(2)}`, peindre: (ctx) => echelle(ctx, l, 8) });
  }
  return res;
}
