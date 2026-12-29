/** Ce que `src/simulation/index.ts` montre de la chasse. Les lectures : `lireChasse`, `lireGibier`, `scenesDeChasse`, `prisesDuGibier` (`lectures.ts`). */
export { type DemandeChasse, type LigneGibier, type OffreDeChasse, type ScenesDeChasse, type VueChasse, type VueEquipement, type VueGibier, annulerEquipement, commanderEquipement } from '../chasse';
export type { EtatChasse } from '../chasse-etat';
export { AFFUT, CHIEN, EQUIPEMENTS_CHASSE, FICHES_GIBIER, type IdEquipement, type Moyen } from '../donnees/chasse';
