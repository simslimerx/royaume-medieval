/** Ce que `src/simulation/index.ts` montre des meules et des fours. Des noms qui se reconnaissent : `index.ts` les reprend tous. La lecture : `lireFours`. */
export {
  type CombustibleFour, type LigneFour, type OffreFour, type ProduitFour, type VueFour, type VueFournee, type VueFours, type VuePierre,
  activerFours, annulerFournee, lancerFournee, menerFournee, reglerFournee, reglerTri,
} from '../fours';
export type { EtapeFournee, Fournee } from '../fours-etat';
export { ATELIERS, type IdAtelier, type IdPierre, type IdRecetteFour, RECETTES_FOUR } from '../donnees/fours';
