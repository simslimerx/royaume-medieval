import { nombre } from '../../economie';

/** « Demander Oui », la même règle dans tout le jeu : une question avant une dépense d'au moins cent pièces, ou avant un geste sans retour ; le reste se fait au premier toucher. Sans élément de page : dans Royaume, `std.demanderOui` ; ailleurs, chaque écran montre la question sur place. */
export const SEUIL_OUI = 100;
export interface Enjeu {
  /** En pièces. */
  cout?: number;
  /** Ce geste ne s'annule pas. */
  sansRetour?: boolean;
}
export const fautDemander = ({ cout = 0, sansRetour = false }: Enjeu): boolean => sansRetour || cout >= SEUIL_OUI;
/** « Pour 240 pièces » ; '' : rien à payer. */
export const direCout = (cout = 0): string => (cout > 0 ? `Pour ${nombre(cout)} pièce${cout > 1 ? 's' : ''}` : '');
