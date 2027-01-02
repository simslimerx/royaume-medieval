import type { PlanMaison } from '../modele/plan';

/** Ce qui manque à un étage : `chantiers.ts` sait le compter, `etages-maisons.ts` en a besoin. Rien n'est importé ici, pour qu'aucun des deux n'attende l'autre. */
type Acheve = (h: PlanMaison, postes: Readonly<Record<string, number>>) => boolean;
let compter: Acheve = () => true;
export const brancherAcheve = (f: Acheve): void => void (compter = f);
export const estAcheve: Acheve = (h, postes) => compter(h, postes);
