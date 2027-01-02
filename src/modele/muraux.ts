import { MEUBLES } from '../donnees/meubles';
import type { MeublePose } from '../jeu/contrat';

/** Ce qui s'accroche à un mur, et ne tient pas sans lui. À ne pas confondre avec `contreMur` : un coffre se pose aussi au milieu. */

/** Distance (m) à laquelle un objet mural trouve son mur. */
export const PORTEE_MURALE = 0.5;
export const NE_TOURNE_PAS = 'Cet objet est accroché au mur : il ne tourne pas.';

/**
 * Meubles accrochés, en attendant un champ `mural` dans leur fiche (`true`, ou la liste des modèles concernés).
 * La fiche l'emporte dès qu'elle le porte.
 */
const MURAUX: Readonly<Record<string, true | readonly number[]>> = { trophee_chasse: true, bois_cerf: true, hure_sanglier: true, torche: [1], poulie: true, poulie_bon: true, poulie_beau: true, poulie_superbe: true };

export function estMeubleMural(m: Pick<MeublePose, 'type' | 'modele'>): boolean {
  const v = (MEUBLES[m.type] as { mural?: boolean | readonly number[] } | undefined)?.mural ?? MURAUX[m.type] ?? false;
  return typeof v === 'boolean' ? v : v.includes(m.modele);
}
