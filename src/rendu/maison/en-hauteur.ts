import type { PlanMaison } from '../../modele/plan';

/** Le plan d'un étage, pour le seul dessin (jamais gardé) : ses portes donnent dans le vide ou sur un balcon, sans marche ni terre battue devant. */
type EnHauteur = PlanMaison & { enHaut?: true };
export const enHauteur = (p: PlanMaison): PlanMaison => ({ ...p, enHaut: true }) as EnHauteur;
export const sansSeuil = (p: PlanMaison): boolean => !!(p as EnHauteur).enHaut;
