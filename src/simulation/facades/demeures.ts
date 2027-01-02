/** Ce que `src/simulation/index.ts` montre de la mise à jour des maisons. Chaque lot ajoute ici ses commandes et ses lectures. */
export { activerDemeures, demeuresActives, etatDeMaison, matiereDe, usureDeMaison } from '../demeures';
export { PHRASE_SANS_DESCENTE, activerSousSols, enTravaux, sousSolSansDescente, sansDescente, sortieDesCases, sousSolDuChantier } from '../sous-sols';
export { casesCreusees, creusementsDe, sousSolsActifs, trouDe } from '../trous';
export type { EtatDemeures, Ruine, SoinMaison } from '../demeures-etat';
export { ETATS_MAISON, REPARATION, type EtatMaison, type MatiereMaison } from '../donnees/demeures';
