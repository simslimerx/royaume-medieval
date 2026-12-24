import type { EtatJeu } from '../jeu/contrat';
import { REGLES_PORTES } from '../modele/portes';
import type { Vec } from '../rendu/contrat';

/**
 * Point d'accroche UNIQUE vers les portes et volets du modèle (`src/modele/portes.ts`), branché d'office sur ses règles.
 * Les fonctions doivent être pures : même état, même réponse.
 */
export interface Porte {
  maisonId: string;
  ouvertureId: string;
  /** Passage sans battant : rien à ouvrir. */
  libre?: true;
}
export interface ReglesPortes {
  /** Cette personne peut-elle franchir la porte à cette heure (0..24) ? */
  peutPasser(etat: EtatJeu, personneId: string, porte: Porte, heure: number): boolean;
  /** Portes et volets ouverts sur le dehors, dans la pièce où se trouve ce point. */
  ouvertesDehors(etat: EtatJeu, point: Vec): number;
}
let regles: ReglesPortes = REGLES_PORTES;
/** Pour les essais ; `null` revient aux règles du modèle. */
export const brancherPortes = (r: ReglesPortes | null): void => void (regles = r ?? REGLES_PORTES);
export const portes = (): ReglesPortes => regles;
