/** Ce que `src/simulation/index.ts` montre des sentiers dans l'herbe. Des noms qui se reconnaissent : `index.ts` les reprend tous. */
import { sure } from '../lectures';
import * as sentier from '../sentiers';

export { type SentierTrace, activerSentiers } from '../sentiers';
export type { CasesFoulees, EtatSentiers } from '../sentiers-etat';
/** Les sentiers à peindre, en lignes : la même liste d'une nuit à l'autre, vide quand le réglage est éteint. */
export const sentiersHerbe = sure('sentiersHerbe', () => sentier.sentiersHerbe, (): readonly sentier.SentierTrace[] => []);
/** 1 là où l'herbe est à nu, 0 sur un sol peint, un champ, l'eau. */
export const herbeANu = sure('herbeANu', () => sentier.herbeANu, () => () => 0 as const);
