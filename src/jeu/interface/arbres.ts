import { CROISSANCE } from '../../donnees/croissance';
import { JOURS_ANNEE } from '../../carte/contrat';
import { quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import { lireArbrePlante } from './lectures';

/** Ce que l'on dit d'un arbre qui grandit. */

/** « aujourd’hui », « 20 jours », « 1 an et demi » : à la demi-année près dès qu'il y a un an. */
export function enAnnees(jours: number): string {
  if (jours < JOURS_ANNEE - 0.5) { const n = Math.round(jours); return `${n} jour${n > 1 ? 's' : ''}`; }
  const demis = Math.max(2, Math.round((jours / JOURS_ANNEE) * 2));
  const ans = Math.floor(demis / 2);
  return `${ans} an${ans > 1 ? 's' : ''}${demis % 2 ? ' et demi' : ''}`;
}
/** Sous le titre du petit menu, une chose par ligne. Undefined : un arbre adulte depuis toujours, comme ceux du pays. */
export function direArbre(etat: EtatJeu, id: string): string[] | undefined {
  const a = lireArbrePlante(etat, id);
  if (!a) return undefined;
  const plante = a.age < 1 ? 'planté aujourd’hui' : `planté il y a ${enAnnees(a.age)}`;
  if (a.adulte) return [`${a.taille}, ${plante}`];
  return [`${a.taille}, ${plante}`, `Adulte dans ${enAnnees(Math.max(1, a.reste))} : ${quantiteEnClair('bois', a.boisAdulte)}`, ...(a.fruits === false ? ['Pas encore de fruits'] : [])];
}
/** Dans Construire, avant de le planter. */
export const ADULTE_DANS = `Il sera adulte dans ${CROISSANCE.annees} ans.`;
