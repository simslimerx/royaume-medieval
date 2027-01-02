import type { AnimalSauvage } from '../../carte/contrat';
import { graineTexte, hacher } from '../alea';

/** Part des groupes de lapins de la carte qui sont en fait des lièvres. */
export const PART_LIEVRES = 0.2;
/**
 * Ce groupe de lapins est-il un groupe de lièvres ? La carte, elle, ne connaît que des lapins : rien n'y bouge. Ne dépend que de
 * l'identifiant, jamais du nombre : un groupe reste ce qu'il est quand l'un d'eux est pris. Sans aucun dessin : les règles peuvent l'appeler.
 */
export const estLievre = (animal: Pick<AnimalSauvage, 'id' | 'espece'>): boolean => animal.espece === 'lapin' && hacher(graineTexte(animal.id), 77, 19) < PART_LIEVRES;
