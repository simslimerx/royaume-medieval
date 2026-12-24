import { SOLS } from '../../donnees/materiaux';
import { batis } from '../../modele/etat';
import { type PlanMaison, segmentsMur } from '../../modele/plan';
import type { Vec } from '../../rendu/contrat';
import { melanger } from '../../rendu/palette';
import type { EtatJeu } from '../contrat';
import { versMonde } from './placement';

/** Ce que la mini-carte et la vue de très loin montrent des murs libres et des sols peints. */

/** Encre des murs libres : un trait fin. */
export const ENCRE_MUR = '#3b2a20';

/** Couleur d'un sol sur la carte ancienne : la sienne, tirée vers le parchemin. */
export const teinteDeLoin = (sol: string): string => melanger(SOLS[sol]?.teinte ?? '#c9b48c', '#ead2a0', 0.35);

const connus = new WeakMap<PlanMaison, readonly (readonly [Vec, Vec])[]>();
/** Murs qui ne bordent aucune salle couverte (enclos, murets, cours, ruines), dans le monde. */
export function mursLibres(etat: Pick<EtatJeu, 'maisons' | 'enceintes'>): (readonly [Vec, Vec])[] {
  return batis(etat).flatMap((plan) => {
    if (!plan.murs?.length) return [];
    let l = connus.get(plan);
    if (!l) connus.set(plan, (l = segmentsMur(plan).filter((s) => s.type === 'libre').map((s) => [versMonde(plan, s.a), versMonde(plan, s.b)] as const)));
    return l;
  });
}
