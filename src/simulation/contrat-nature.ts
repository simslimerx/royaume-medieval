import type { Vec } from '../rendu/contrat';

/** Ce que l'état retient de la pêche, des collets et de l'usure. Types seuls ; `contrat.ts` les redonne. Un « pas » vaut une minute de jeu. */

/** Une réserve que la nature refait peu à peu : ce qu'il y avait au pas `pas`. */
export interface Fonds {
  reste: number;
  pas: number;
}
/** Un endroit où l'on vient de prendre quelque chose : on y prend moins pendant quelques jours. */
export interface CoinPris {
  id: string;
  genre: 'eau' | 'gibier';
  x: number;
  y: number;
  pas: number;
  /** Groupe de lapins du décor (`AnimalSauvage.id`) d'où vient la bête. */
  groupe?: string;
}
export type EspecePiegee = 'lapin' | 'lievre';
/** Un collet tendu. */
export interface Collet {
  id: string;
  x: number;
  y: number;
  /** Pas auquel il a été tendu, ou retendu. */
  depuis: number;
  /** Prises qu'il a déjà faites. */
  usure: number;
  prise?: { espece: EspecePiegee; pas: number };
  /** Déclenché à vide : il ne prend plus rien tant qu'on ne l'a pas retendu. */
  detendu?: true;
}
export interface EtatPeche {
  /** La ligne que l'on a, et ses heures d'usage. Absente : il faut en faire une. */
  ligne?: { usure: number };
  /** Heures déjà passées à faire la prochaine ligne, le prochain collet. */
  facon: { ligne: number; collet: number };
  /** Collets faits, pas encore posés. */
  prets: number;
  collets: readonly Collet[];
  eaux: Fonds;
  gibier: Fonds;
  coins: readonly CoinPris[];
  /** Lancers déjà faits : le hasard se tire d'après lui et la graine du pays. */
  lancers: number;
}

/** L'entretien d'un toit. */
export interface EtatToit {
  /** Sa maison, et ses pièces : le toit garde son âge quand on la coupe ou qu'on la réunit. */
  id: string;
  pieces: readonly string[];
  /** Matériau de la couverture. */
  type: string;
  /** 1 : neuf ; 0 : à refaire. */
  etat: number;
  /** Trous laissés par une tempête. */
  trous: number;
  /** Un feu l'a noirci : il reste à réparer. */
  brule?: true;
}
/** Ce qu'une tempête a couché. */
export interface Degat {
  id: string;
  genre: 'cloture' | 'epouvantail';
  /** L'épouvantail. */
  objetId?: string;
  /** Sorte de clôture. */
  type?: string;
  /** Le bout couché ; pour un épouvantail, `a` et `b` sont sa place. */
  a: Vec;
  b: Vec;
  depuis: number;
}
/** Le dernier feu de toit. Il s'éteint toujours tout seul, au bout de `minutes`. */
export interface FeuPris {
  maisonId: string;
  /** Où il a pris : au-dessus du foyer. */
  x: number;
  y: number;
  depuis: number;
  minutes: number;
  /** Jour où il pouvait prendre : il n'en vient pas d'autre avant le suivant. */
  prevu: number;
}
export interface EtatUsure {
  /** Pas auquel le réglage a été mis en route. */
  depuis: number;
  toits: readonly EtatToit[];
  /** Clôtures légères, par identifiant de tracé. */
  clotures: readonly { id: string; etat: number }[];
  degats: readonly Degat[];
  /** Jour (compté depuis le début du pays) de la dernière tempête passée. */
  tempete?: number;
  feu?: FeuPris;
}
