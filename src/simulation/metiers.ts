import type { EtatJeu } from '../jeu/contrat';
import type { Personne } from './contrat';
import type { Monde } from './monde';
import type { ResultatTache } from './taches';
import type { Travail } from './travaux';

/**
 * Les métiers nouveaux : leurs aides (`AIDES`, `donnees/metiers.ts`), les heures de chacun, sa spécialité, son tablier. PRISES VIDES, posées
 * par le socle du chapitre 4 : à remplir ici. Le reste du jeu ne les appelle que si `simulation.metiersNouveaux` est là. Ce que l'écran voit :
 * `facades/metiers.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés : `cuisine.cuisiniers` se recopie dans `metiers.cuisinier`. */
export const activerMetiers = (etat: EtatJeu): ResultatTache => ({ ok: true, etat });
/** Combien de fois plus vite il fait ce travail grâce à son métier (`travailler`, `gens.ts`). 1 : comme avant. */
export const aideDuMetier = (_m: Monde, _p: Personne, _t: Travail): number => 1;
/** Il vient de travailler une minute à cet ouvrage : compte ses heures, change son tablier. */
export const noterOuvrage = (_m: Monde, p: Personne, _t: Travail): Personne => p;
