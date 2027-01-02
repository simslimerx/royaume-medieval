/**
 * Place réservée au lot 5 : les incidents d'une maison (souris, eau, neige…) et les réparations en cours (`EtatDemeures.incidents`). Ce lot en choisit la forme et écrit la relecture ICI, sans toucher à
 * `demeures-etat.ts`. En attendant, rien n'est gardé.
 */
export type Incidents = readonly never[];
export const relireIncidents = (_v: unknown): Incidents | undefined => undefined;
