/** Ce que `src/simulation/index.ts` montre des meules et des fours. Des noms qui se reconnaissent : `index.ts` les reprend tous. La lecture : `lireFours`. */
export {
  type CombustibleFour, type LigneFour, type OffreFour, type ProduitFour, type VueFour, type VueFournee, type Dabord, type VueFours, type VueOuvrage, type VuePierre,
  FILE_FOUR, activerFours, annulerFournee, avancerOuvrage, commanderAvecDabord, commanderOuvrage, finirAvecCelleCi, oublierOuvrage, rendementDe, lancerFournee, menerFournee, reglerAtelier, reglerFournee, reglerTri, versLEau,
} from '../fours';
export type { EtapeFournee, Fournee } from '../fours-etat';
export { ATELIERS, type IdAtelier, type IdPierre, type IdRecetteFour, METIERS_PIERRES, type MotsAtelier, PIERRES, RECETTES_FOUR } from '../donnees/fours';
/** Où trouver ce qui manque, après deux points ; « cuis-en dans une meule… » seulement quand les fours sont allumés. */
export { ouTrouver } from '../fours';
export { type Gisement, SANS_SABLE, direPasIci, manquesDuPays, paysSansSable } from '../pays';
