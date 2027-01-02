/**
 * Place réservée au lot 2 : les sous-sols que l'on creuse, et ce qui en sort (`EtatDemeures.creusements`). Ce lot en choisit la forme et écrit la relecture ICI, sans toucher à
 * `demeures-etat.ts`. En attendant, rien n'est gardé.
 */
export type Creusements = readonly never[];
export const relireCreusements = (_v: unknown): Creusements | undefined => undefined;
