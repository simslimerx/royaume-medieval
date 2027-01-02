/** Ce que `src/simulation/index.ts` montre des métiers nouveaux. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
import { sure } from '../lectures';
import * as metiers from '../metiers';

export { type Maitrise, type SavoirFaire, type VueCarriere, type VueMetier, type VueMetiers, activerMetiers, changerMetier } from '../metiers';
export { type Aide, AIDES } from '../donnees/metiers';

/** Tous les métiers, les grisés compris, et le mot de l'intendant. Null : réglage éteint. */
export const lireMetiers = sure('lireMetiers', () => metiers.vueMetiers, () => null);
/** Métier, spécialité, tablier et savoirs de quelqu'un. Null : réglage éteint, ou personne inconnue. */
export const carriereDe = sure('carriereDe', () => metiers.vueCarriere, () => null);
