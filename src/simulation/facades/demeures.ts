/** Ce que `src/simulation/index.ts` montre de la mise à jour des maisons. Chaque lot ajoute ici ses commandes et ses lectures. */
export { activerDemeures, demeuresActives, etatDeMaison, matiereDe, usureDeMaison } from '../demeures';
export { type LumiereVue, type VueLumiere, equiperLumiere, oterLumiere, prendrePosee, reglerLanterne, lireLanterne, placeLumiere, dureeDe, lanternesEteintes, lumierePortee, porteeDeLumiere, qualiteLanterne, resteDeLanterne } from '../lanternes';
export { DANS_LE_NOIR, HEURES_NUIT, LANTERNES, TORCHE } from '../donnees/lanternes';
export type { Allumage, ResteLanterne } from '../lanternes-etat';
export type { EtatDemeures, Ruine, SoinMaison } from '../demeures-etat';
export { ETATS_MAISON, REPARATION, type EtatMaison, type MatiereMaison } from '../donnees/demeures';
