/** Ce que `src/simulation/index.ts` montre de l'élevage. Des noms qui se reconnaissent : `index.ts` les reprend tous. La lecture : `lireElevage`. */
export {
  type Hivernage, type OffreVolaille, type VueElevage, type VueEnclos, type VuePre, type VueTroupe,
  acheterVolaille, activerElevage, creerEnclos, creerPre, direContenance, fumerChamp, menerBoucher, nommerBetes, prioriserPre, reglerEnclos, retirerEnclos, supprimerPre, trierPre, vendreVolaille,
} from '../elevage';
export type { VueRuche } from '../ruches';
export type { Enclos, EtatElevage, Pre, Surplus, Troupe } from '../elevage-etat';
export { type Candidat, type Region, type Etable, dansLaRegion, etablesDe, objetsDeLEnclos } from '../clos';
export { BETAIL, ELEVAGE, ENCLOS, ETABLE, type EspeceElevage, MANGEOIRE, POULAILLER, FUMIER, PRE, TONTE, VOLAILLES } from '../donnees/elevage';
