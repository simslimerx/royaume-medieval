import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import type { Personne } from './contrat';
import type { Monde } from './monde';
import type { EtatSentiers } from './sentiers-etat';
import type { ResultatTache } from './taches';

/**
 * Les sentiers que les gens tracent dans l'herbe, sans la neige (`pistes.ts` garde celle-là). PRISES VIDES, posées par le socle du chapitre 4 : à
 * remplir ici. Le reste du jeu ne les appelle que si `simulation.sentiers` est là. État et relecture : `sentiers-etat.ts`. Ce que l'écran voit :
 * `facades/sentiers.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés. */
export const activerSentiers = (etat: EtatJeu): ResultatTache => ({ ok: true, etat });
/** Il vient d'avancer d'un point à l'autre (`marcher`, `gens.ts`) : compte le passage dans `jour`, jamais dans `cases`. */
export function fouler(_m: Monde, _p: Personne, _avant: Vec, _ici: Vec): void {}
/** Une fois par nuit (`temps.ts`) : `jour` passe dans `cases`, et l'herbe repousse un peu partout. */
export function vieillirSentiers(_m: Monde): void {}
/** Lue par `lireSentiers` (`lectures.ts`) : le même objet tant que rien n'a changé. */
export const vueSentiers = (m: Monde): EtatSentiers | null => m.sim.sentiers ?? null;
