import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import type { But } from './chemin';
import type { Fournee } from './fours-etat';
import type { Monde } from './monde';
import type { ResultatTache } from './taches';
import type { Travail } from './travaux';

/**
 * Meules et fours à minerai : charbon de bois, briques, tuiles, chaux, barres de métal ; et les pierres brutes que l'on dégrossit à terre.
 * PRISES VIDES, posées par le socle du chapitre 4 : à remplir ici. Le reste du jeu ne les appelle que si `simulation.fours` est là. État et
 * relecture : `fours-etat.ts`. Travaux : clés « d:four/… » ; `id` est ce qui suit la barre. Ce que l'écran voit : `facades/fours.ts`.
 */

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés. */
export const activerFours = (etat: EtatJeu): ResultatTache => ({ ok: true, etat });
/** Le monde a changé (`accorder`, `temps.ts`) : un four enlevé rend ce qu'on y avait apporté. */
export function accorderFours(_m: Monde): void {}
/** Une fois par heure de jeu (`temps.ts`) : ce qui cuit sans personne. */
export function tenirFours(_m: Monde): void {}

/** Charger, allumer, défourner, trier… dans leur état du moment ; null : plus rien à y faire. */
export const travailFour = (_m: Monde, _id: string): Travail | null => null;
/** Tous ceux du moment, y compris ceux qui sont bloqués. */
export const travauxFours = (_m: Monde): Travail[] => [];
/** Ajoute des heures d'ouvrage. Vrai : fini, ou plus moyen d'avancer. */
export const ouvrerFour = (_m: Monde, _t: Travail, _heures: number, _soin: number): boolean => true;
/** Pourquoi il n'avance pas, en une phrase ; null : il peut se faire. `sauf` : la personne qui demande. L'outil est déjà vérifié. */
export const blocageFour = (_m: Monde, _t: Travail, _sauf?: string): string | null => null;
/**
 * Porter à un four (`porter`, `gens.ts`) : un travail de genre `apporter_materiaux`, « d:four/… », dont `transport.vers` est l'identifiant de la
 * fournée. Combien elle prend encore de cette matière ; 0 : rien, ou ce n'est pas une fournée.
 */
export const placeAuFour = (_m: Monde, _fourneeId: string, _r: IdRessource): number => 0;
/** Où s'arrêter pour y déposer ; null : ce n'est pas une fournée. */
export const abordDuFour = (_m: Monde, _fourneeId: string): But | null => null;
/** Dépose cette quantité : jamais plus que `placeAuFour`. Elle est déjà retirée des bras. */
export function livrerAuFour(_m: Monde, _fourneeId: string, _r: IdRessource, _q: number): void {}
export const alertesFours = (_m: Monde): Alerte[] => [];

/** Les fours, pour l'écran et le moteur. À compléter. */
export interface VueFours {
  fournees: readonly Fournee[];
}
/** Lue par `lireFours` (`lectures.ts`). */
export const vueFours = (m: Monde): VueFours | null => (m.sim.fours ? { fournees: m.sim.fours.fournees } : null);
