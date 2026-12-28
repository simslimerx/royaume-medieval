/** Ce que `src/simulation/index.ts` montre de l'élevage. Des noms qui se reconnaissent : `index.ts` les reprend tous. La lecture : `lireElevage`. */
export {
  type Hivernage, type OffreVolaille, type VueElevage, type VueEnclos, type VuePre, type VueTroupe,
  acheterVolaille, activerElevage, creerEnclos, creerPre, direContenance, nommerBetes, prioriserPre, reglerEnclos, retirerEnclos, supprimerPre, trierPre, vendreVolaille,
} from '../elevage';
export type { Enclos, EtatElevage, Pre, Surplus, Troupe } from '../elevage-etat';
export { type Candidat, type Region, dansLaRegion, objetsDeLEnclos } from '../clos';
export { ELEVAGE, ENCLOS, type EspeceElevage, MANGEOIRE, POULAILLER, PRE, VOLAILLES } from '../donnees/elevage';
