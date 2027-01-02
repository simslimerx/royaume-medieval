import { graineTexte, hacher } from '../rendu/alea';
import { POIDS } from './donnees/impots';
import { lireTable } from './impots';

/**
 * LA JAUGE D'ACCEPTATION (décision du créateur, 1er janvier) : « Genre 50 % de chance qu'il accepte. S'il refuse, il part, sinon il déménage. Plus la
 * famille est aisée, plus il peut supporter un coût élevé. » Des règles pures : de 0 à 1, ce qu'un prix a de chances de leur aller.
 */
export type Aisance = 1 | 2 | 3;
/** `gains` : ce que la famille gagne en un an. */
export interface Moyens { readonly gains: number; readonly aisance: number }
/** Ce que supporte une maison aisée, à côté d'une modeste. */
const FACTEUR: readonly number[] = [1, 1.25, 1.5];
const facteurDe = (aisance: number): number => FACTEUR[Math.max(1, Math.min(3, Math.round(aisance))) - 1]!;
/** Ces deux familles servent de repère quand on fixe un prix avant que quelqu'un se présente. */
export const TEMOINS: { readonly modeste: Moyens; readonly aisee: Moyens } = { modeste: { gains: 900, aisance: 1 }, aisee: { gains: 1310, aisance: 3 } };

/** Part de leur limite -> chance. Un loyer facile à porter passe presque toujours ; à la limite, une fois sur dix ; un peu plus haut, jamais. */
const LOYER = [[0, 1], [0.1, 1], [0.4, 0.95], [1, 0.1], [1.1, 0]] as const;
/** Le loyer d'un an qu'ils porteraient tout juste. */
export const limiteDeLoyer = (x: Moyens): number => (x.gains * POIDS.supportable * facteurDe(x.aisance)) / 100;
export const chanceDeLoyer = (loyer: number, x: Moyens): number => lireTable(LOYER, loyer / Math.max(1, limiteDeLoyer(x)));
/** Le premier loyer que personne de tel n'accepterait. */
export const loyerAuPlus = (x: Moyens): number => Math.ceil(limiteDeLoyer(x) * 1.1);

/** Ce qu'on demande en plus de la valeur -> chance. Les plus aisés regardent moins à la dépense. */
const VENTE = [[-0.2, 1], [0, 0.9], [0.3, 0.1], [0.35, 0]] as const;
export const chanceDeVente = (prix: number, valeur: number, aisance: number): number => { const plus = prix / Math.max(1, valeur) - 1; return lireTable(VENTE, plus > 0 ? plus / facteurDe(aisance) : plus); };
export const venteAuPlus = (valeur: number, aisance: number): number => Math.ceil(valeur * (1 + 0.35 * facteurDe(aisance)));

/** Offre, au regard du prix conseillé -> chance. `plancher` : ce qu'ils ont payé ; en dessous, jamais, sinon vendre puis racheter rapporterait. */
const RACHAT = [[0.7, 0], [0.8, 0.1], [1, 0.9], [1.15, 1]] as const;
export const chanceDeRachat = (offre: number, v: { conseille: number; plancher: number; aisance: number }): number =>
  offre < v.plancher ? 0 : lireTable(RACHAT, (offre / Math.max(1, v.conseille)) * (1 + 0.05 * (v.aisance - 1)));

/**
 * Le sort de cette offre est écrit d'avance : ni recharger la partie, ni changer le prix de quelques pièces ne le rejoue. `objet` : ce dont on parle,
 * et depuis quand. Plus le prix leur va, plus il y a de tirages qui disent oui.
 */
export const acceptent = (chance: number, numero: number, objet: string): boolean => hacher(numero, graineTexte(objet), 5080) < chance;
