import type { IdRessource } from '../../donnees/ressources';

/**
 * Les habits de la table de couture (chapitre 6) : tous leurs nombres. Aucune logique ici. Décision du créateur : ils ne s'usent pas et ne sont pas un besoin
 * de plus. Qui n'en a pas vit exactement comme avant.
 */
export interface FicheHabit {
  /** « un habit chaud ». */
  readonly un: string;
  /** Part du froid qu'il arrête, dehors et sous un toit sans feu. */
  readonly froid: number;
  /** Part du bois que son feu épargne, si tous ceux qui dorment dans la maison en portent un ; à proportion sinon. */
  readonly bois: number;
  /** Combien de fois plus longtemps on peut geler avant un rhume. */
  readonly sain: number;
  /** Points d'estime par jour au village. */
  readonly estime: number;
}
export const HABITS = {
  vetements: { un: 'des vêtements', froid: 0.1, bois: 0.05, sain: 1.15, estime: 0 },
  habits_chauds: { un: 'un habit chaud', froid: 0.2, bois: 0.1, sain: 1.35, estime: 0 },
  beaux_habits: { un: 'un bel habit', froid: 0.1, bois: 0.05, sain: 1.15, estime: 0.02 },
} as const satisfies Partial<Record<IdRessource, FicheHabit>>;
export type IdHabit = keyof typeof HABITS;
export const IDS_HABITS = Object.keys(HABITS) as readonly IdHabit[];
/** Ce que tous les beaux habits ensemble donnent au plus d'estime par jour. */
export const ESTIME_HABITS_MAX = 0.1;
