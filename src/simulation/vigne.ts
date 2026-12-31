import { JOURS_ANNEE, JOURS_SAISON } from '../carte/contrat';
import { VIGNE } from './donnees/vigne';

/** L'année de la vigne : elle commence avec l'hiver, par la taille, et finit avec l'automne suivant. */
const HIVER = JOURS_SAISON.hiver;
export const campagne = (jour: number): number => Math.floor((jour + HIVER) / JOURS_ANNEE);
/** Jours passés depuis le début de cette campagne. */
export const jourDeCampagne = (jour: number): number => jour + HIVER - campagne(jour) * JOURS_ANNEE;
/** Jours avant la première vendange de ce que l'on plante aujourd'hui : les premiers jours de l'automne, une fois un hiver entier passé en terre. */
export const joursAvantPremierRaisin = (jour: number): number => Math.ceil((campagne(jour) + 1) * JOURS_ANNEE + JOURS_SAISON.printemps + JOURS_SAISON.ete - jour);
/** Est-ce le moment de tailler ? Tout l'hiver, et les premiers jours du printemps. */
export const tempsDeTailler = (jour: number): boolean => jourDeCampagne(jour) < HIVER + VIGNE.tailleAuPrintemps;
