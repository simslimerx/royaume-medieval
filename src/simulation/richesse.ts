import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import type { Monde } from './monde';
import type { ResultatTache } from './taches';

/**
 * L'avoir, les trente niveaux et les rangs. PRISES VIDES, posées par le socle du chapitre 4 : à remplir ici. Le reste du jeu ne les appelle
 * que si `simulation.richesse` est là. État et relecture : `richesse-etat.ts`. Ce que l'écran voit : `facades/niveaux.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés : niveau et rang d'office, une seule annonce. */
export const activerNiveaux = (etat: EtatJeu): ResultatTache => ({ ok: true, etat });
/** Une fois par heure de jeu (`temps.ts`) : recompter l'avoir, monter, descendre, proposer un rang. */
export function tenirRichesse(_m: Monde): void {}
/** Ce qu'il faut en dire au joueur (`alertes.ts`). */
export const alertesRichesse = (_m: Monde): Alerte[] => [];

/** L'avoir et le niveau, pour l'écran. À compléter. */
export interface VueRichesse {
  niveau: number;
  rang: number;
}
/** Lue par `lireRichesse` (`lectures.ts`). */
export const vueRichesse = (m: Monde): VueRichesse | null => (m.sim.richesse ? { niveau: m.sim.richesse.niveau, rang: m.sim.richesse.rang } : null);
