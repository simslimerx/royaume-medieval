import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import type { But, Motif } from './chemin';
import type { Chantier, Personne } from './contrat';
import type { Monde } from './monde';
import type { ResultatTache } from './taches';
import type { Travail } from './travaux';

/**
 * Les étages sous la montagne : puits, échelles, filons qui durent, effondrement. PRISES VIDES, posées par le socle du chapitre 4 : à remplir
 * ici. Le reste du jeu ne les appelle que si `simulation.montagne.filons` est là. État et relecture : `etages-etat.ts`.
 * Travaux : clés « d:etage/… » ; `id` est ce qui suit la barre. Ce que l'écran voit : `facades/etages.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Demande la montagne. Va aux pays déjà créés : pose `filons`, et `gardes` d'après `connus`. */
export const activerEtages = (etat: EtatJeu): ResultatTache => ({ ok: true, etat });
/** Le monde a changé (`accorder`, `temps.ts`), juste avant que l'on dégage les gens pris dans un mur. */
export function accorderEtages(_m: Monde): void {}
/** À chaque minute, après que chacun a vécu (`temps.ts`) : une mine qui s'effondre attend que tout le monde soit sorti. */
export function tenirEtages(_m: Monde): void {}
/**
 * Au début de `rejoindre` (`gens.ts`), le SEUL endroit où l'on choisit son chemin. Le but est à un autre étage : va au puits, monte ou descend,
 * et rend la suite. Null : même étage, on continue comme d'habitude.
 */
export const changerDEtage = (_m: Monde, _p: Personne, _but: But): { ou: 'route' | 'impossible'; p: Personne; motif?: Motif } | null => null;
/** L'étage d'un chantier de roche (`travaux.ts`) ; rien : la surface ou −1. */
export const etageDuChantier = (_m: Monde, _c: Chantier): { etage?: number } => ({});

/** « Exploiter ce filon », « Faire effondrer »… dans leur état du moment ; null : plus rien à y faire. */
export const travailEtage = (_m: Monde, _id: string): Travail | null => null;
/** Tous ceux du moment, y compris ceux qui sont bloqués. */
export const travauxEtages = (_m: Monde): Travail[] => [];
/** Ajoute des heures d'ouvrage. Vrai : fini, ou plus moyen d'avancer. */
export const ouvrerEtage = (_m: Monde, _t: Travail, _heures: number, _soin: number): boolean => true;
/** Pourquoi il n'avance pas, en une phrase ; null : il peut se faire. `sauf` : la personne qui demande. L'outil est déjà vérifié. */
export const blocageEtage = (_m: Monde, _t: Travail, _sauf?: string): string | null => null;
export const alertesEtages = (_m: Monde): Alerte[] => [];

/** Les étages, pour l'écran et le moteur. À compléter. */
export interface VueEtages {
  /** Étages où quelque chose est creusé, de −1 au plus profond. */
  creuses: readonly number[];
}
/** Lue par `lireEtages` (`lectures.ts`). */
export const vueEtages = (m: Monde): VueEtages | null => (m.sim.montagne?.filons ? { creuses: [...new Set(m.sim.montagne.creusees.map((c) => c.etage ?? -1))].sort((a, b) => b - a) } : null);
