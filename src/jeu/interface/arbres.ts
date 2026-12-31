import { CROISSANCE } from '../../donnees/croissance';
import type { EtatJeu } from '../contrat';
import { lireArbrePlante } from './lectures';

/** Ce que l'on dit d'un arbre qui grandit. */

/** La même phrase sous « Arroser », dans le petit menu, et dans l'Aide. */
export const UN_SEAU = `Un seau arrose ${CROISSANCE.soif.arbresParSeau} jeunes arbres`;
/** Sous le titre du petit menu, une chose par ligne : sa taille, jamais son âge (choix du créateur), et sa soif. Undefined : un arbre adulte depuis toujours, comme ceux du pays. */
export function direArbre(etat: EtatJeu, id: string): string[] | undefined {
  const a = lireArbrePlante(etat, id);
  if (!a) return undefined;
  return [
    a.taille,
    ...(a.soif ? ['Il a soif : il grandit moins vite'] : []),
    ...(a.sec ? ['Il a manqué d’eau : pas de fruits cette année'] : a.fruits === false ? ['Pas encore de fruits'] : []),
  ];
}
/** Dans Construire, avant de le planter. */
export const ADULTE_DANS = `Il sera adulte dans ${CROISSANCE.annees} ans.`;
