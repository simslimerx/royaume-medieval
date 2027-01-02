import type { Aimant, Liaison, Niveau, PlanTout, ResultatDetaille } from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { Marque } from '../../contrat';
import type { Choisie, Touchee } from '../selection';
import type { Session } from '../session';

/** Onglets de Construire. */
export type Onglet = Exclude<NomOutil, 'regarder' | 'agir'>;
/** `terrain` : seulement dans une partie sur la carte. */
export type NomOutil = 'regarder' | 'agir' | 'batir' | 'meubler' | 'jardin' | 'terrain';

/** Objet qui reste en main après la pose. `fixe` : le joueur a choisi ce modèle ; sinon il change à chaque pose. */
interface Serie<G> {
  genre: G;
  type: string;
  modele: number;
  fixe?: boolean;
  /** Angle des prochaines poses, dans le monde. */
  angle?: number;
}
export type EnSerie = (Serie<'meuble'> & { /** Déjà fait, en réserve : on ne fait que l'y prendre. */ reserve?: string; l?: number; h?: number }) | Serie<'exterieur'> | Serie<'trace'>;

/** Ce que le joueur a « en main » : il reste à toucher la carte pour s'en servir. */
export type Main =
  | EnSerie
  /** Outil Mur : matériau et hauteur sont dans la session. */
  | { genre: 'mur' }
  | { genre: 'ouverture'; type: 'porte' | 'fenetre'; style?: string; /** Passage sans porte. */ libre?: boolean }
  /** Outil Sol : matière, travail et largeur sont dans `session.brosse`. */
  | { genre: 'sol' }
  /** Un pont : il se tire d'une rive à l'autre ; le trait est dans `session.pont`. */
  | { genre: 'pont'; sol: string }
  | { genre: 'materiau'; source: 'mur' | 'toit'; id: string }
  | { genre: 'plan'; plan: PlanTout }
  /** Bâtir en hauteur : une échelle ou un escalier, une lucarne (`../construire/hauts.ts`). */
  | ({ genre: 'haut' } & ({ quoi: 'lucarne' } | { quoi: 'liaison'; forme: Liaison['forme']; richesse: number; double?: true; angle?: number; /** Où il mène. Absent : là où il se peut, l'étage d'abord. */ mene?: 'etage' | 'grenier' | 'soussol' }))
  /** La copie d'une chose bâtie : elle n'existe pas tant que « Bâtir » ne l'a pas commandée. `angle` : ce qu'on l'a tournée. */
  | { genre: 'copie'; de: Choisie; angle?: number };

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
  /** Point visé (px), quand ce n'est pas celui du doigt : c'est lui qui compte au bord de la carte. */
  lieu?(): Vec;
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
  /** Ce qu'un toucher choisirait ici, ou null ; sert aussi au survol de la souris. */
  viser(s: Session, ecran: Vec): Touchee | null;
  toucher(s: Session, ecran: Vec): void;
  /** Geste à lancer quand le doigt glisse depuis `depart` et se trouve déjà en `ici` (px), ou null : la carte bouge. */
  saisir(s: Session, depart: Vec, ici: Vec): GesteOutil | null;
}
/** Ce qui se pose plusieurs fois de suite, un toucher chacun, et reste en main jusqu'à « Terminer ». */
export const enSerie = (m: Main | null): m is Extract<Main, { genre: 'meuble' | 'exterieur' | 'ouverture' }> => m?.genre === 'meuble' || m?.genre === 'exterieur' || m?.genre === 'ouverture';
