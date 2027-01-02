import type { EtatJeu } from '../jeu/contrat';
import { PROPRIETAIRE_JOUEUR, REGLES_PORTES } from '../modele/portes';
import type { Vec } from '../rendu/contrat';
import { meubleDe } from './bati';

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
/**
 * Pour les portes du joueur, ses gens sont de la maison : ils entrent se chauffer, dormir et ranger, même la nuit, quand la porte se barre
 * d'habitude. Celle que le joueur a barrée lui-même les arrête, sauf ceux qui ont leur lit derrière.
 */
export function passantDe(etat: EtatJeu, id: string, porte: Pick<Porte, 'maisonId' | 'ouvertureId'>): string {
  const p = etat.simulation?.personnes.find((q) => q.id === id);
  if (p?.statut !== 'solde') return id;
  return !etat.portes?.[porte.ouvertureId]?.barree || (p.lit !== undefined && meubleDe(etat, p.lit)?.maisonId === porte.maisonId) ? PROPRIETAIRE_JOUEUR : id;
}
/** Un mur percé le temps d'un chantier, sous la terre (`sous-sols.ts`) : il n'est dans aucun plan, et personne ne le barre. */
export const PASSAGE_DE_CHANTIER = 'passage/';
const DU_JEU: ReglesPortes = { ...REGLES_PORTES, peutPasser: (etat, id, porte, heure) => porte.ouvertureId.startsWith(PASSAGE_DE_CHANTIER) || REGLES_PORTES.peutPasser(etat, id, porte, heure) || REGLES_PORTES.peutPasser(etat, passantDe(etat, id, porte), porte, heure) };
let regles: ReglesPortes = DU_JEU;
/** Pour les essais ; `null` revient aux règles du modèle. */
export const brancherPortes = (r: ReglesPortes | null): void => void (regles = r ?? DU_JEU);
export const portes = (): ReglesPortes => regles;
