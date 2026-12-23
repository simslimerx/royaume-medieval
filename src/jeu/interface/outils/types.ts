import type { Aimant, PlanTout, ResultatDetaille } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { Marque } from '../../contrat';
import type { Session } from '../session';

export type NomOutil = 'regarder' | 'batir' | 'meubler' | 'jardin';

/** Ce que le joueur a « en main » : il reste à toucher la carte pour s'en servir. */
export type Main =
  | { genre: 'meuble'; type: string; modele: number }
  | { genre: 'exterieur'; type: string; modele: number }
  | { genre: 'trace'; type: string; modele: number }
  | { genre: 'ouverture'; type: 'porte' | 'fenetre'; style?: string }
  | { genre: 'materiau'; source: 'sol' | 'mur' | 'toit'; id: string }
  | { genre: 'plan'; plan: PlanTout }
  | { genre: 'coin' };

/** Un geste à un doigt en cours. `doigt` est donné en pixels : la carte peut bouger sous lui. */
export interface GesteOutil {
  bouger(doigt: Vec): void;
  finir(): void;
  /** Rien ne s'est passé : l'état d'avant revient. */
  annuler(): void;
  /** Que faire si un deuxième doigt se pose : un tracé est abandonné, un déplacement est gardé tel quel. */
  auDeuxieme: 'annuler' | 'finir';
  /** Faire défiler la carte quand le doigt approche du bord. */
  defile: boolean;
}

/** Résultat d'une image du geste : ce que répond le modèle, et de quoi l'expliquer. */
export interface Essai {
  r: ResultatDetaille;
  aimants?: readonly Aimant[];
  /** Contours demandés par le doigt, montrés en rouge quand le geste est bloqué ou refusé. */
  fantomes?: readonly (readonly Vec[])[];
  /** Mesures, angle… montrées dans tous les cas. */
  marques?: readonly Marque[];
  /** Refus normal d'un geste qui commence (pièce encore trop petite) : ni rouge ni phrase. */
  discret?: boolean;
}

export interface Outil {
  toucher(s: Session, ecran: Vec): void;
  /** Geste à lancer quand le doigt glisse depuis `depart` (px), ou null : la carte bouge. */
  saisir(s: Session, depart: Vec): GesteOutil | null;
}
