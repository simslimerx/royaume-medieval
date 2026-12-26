import type { IdMetier } from '../../donnees/metiers';

/** Apprendre un métier d'une leçon payante. Vaut pour tous les métiers. Aucune logique ici. */
export const LECON = {
  /** Journées de salaire du métier que demande celui qui enseigne. */
  salaires: 2,
  /** Heures côte à côte. */
  heures: 8,
  /** Il faut savoir à ce point pour enseigner : un journalier du métier le peut. */
  maitre: 1,
  /** Ce que l'on sait en sortant : deux fois plus lent qu'un homme du métier. */
  habilete: 0.5,
  /** Tant que l'on n'a pas rejoint un homme du métier (1), chaque heure de pratique apprend tant de fois plus. Ensuite, comme tout le monde, jusqu'à maître. */
  pratique: 10,
  /** Distance (m) entre le maître et l'élève. */
  portee: 4,
};
/** Ce que la leçon ouvre, au milieu d'une phrase. Un métier absent : « faire les ouvrages d'un charpentier ». */
export const OUVRE: Readonly<Partial<Record<IdMetier, string>>> = {
  forgeron: 'forger tes outils de fer, puis de bronze et d’acier quand tu auras la main',
};
