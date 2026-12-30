import type { EtatJeu } from '../../contrat';
import { lireRichesse } from '../lectures';
import type { VueRoyaume } from './donnees';
import type { EcranRoyaume } from './rubriques';

/** Pourquoi une page demande l'attention, pour le point rouge de la bulle ; '' : rien. Seulement les pages sans rangée « À faire » : celles qui en ont une la comptent elles-mêmes (`Rubrique.presse`), et leur ligne disparaît d'ici. */
const RAISONS: Partial<Record<EcranRoyaume, (etat: EtatJeu, v: VueRoyaume) => string>> = {
  'Mon rang': (etat) => (lireRichesse(etat)?.sousLeSeuil ? 'Ta fortune baisse' : ''),
};
export const raisonDuPoint = (ecran: EcranRoyaume, etat: EtatJeu, v: VueRoyaume): string => RAISONS[ecran]?.(etat, v) ?? '';
