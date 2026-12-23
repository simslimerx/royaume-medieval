/**
 * Contrat commun à tout le dessin.
 *
 * Unités : le monde est en MÈTRES (1 case = 1 m), x vers la droite, y vers le bas,
 * angles en radians (sens horaire à l'écran). Les fonctions de dessin reçoivent un
 * contexte déjà transformé : elles dessinent en mètres, épaisseurs de trait comprises.
 */
import type { Climat } from '../carte/contrat';

export interface Vec {
  x: number;
  y: number;
}

export type Saison = 'printemps' | 'ete' | 'automne' | 'hiver';

export interface Env {
  /** 0..24 */
  heure: number;
  /** 0 = plein jour, 1 = nuit noire (transition douce à l'aube et au crépuscule). */
  nuit: number;
  /** Vecteur d'ombre au sol, en mètres par mètre de hauteur ; force 0..1. */
  ombre: { dx: number; dy: number; force: number };
  /** Couleur multipliée sur toute la scène. */
  ambiance: string;
  saison: Saison;
  /** Saisons fondues, neige et gel. Absent = plein été sans neige. Voir `exterieur/saisons.ts`. */
  climat?: Climat;
  /** Pixels par mètre, pour adapter le niveau de détail. */
  pxParM: number;
  /** Secondes, pour le scintillement des flammes. */
  temps: number;
  /** Personne ne veille ici : bougies et feux de la pièce sont éteints (posé par la maison). */
  eteint?: boolean;
  /** Posé par `peindreReflet` pour isoler l'éclat des métaux : à laisser à `eclatMetal`. */
  metal?: 'vif' | 'noir';
}

/** Ordre de dessin, du plus bas au plus haut. */
export type Couche =
  | 'sol'
  | 'plancher'
  | 'tapis'
  | 'meuble'
  | 'mur'
  | 'exterieurBas'
  | 'exterieurHaut'
  | 'toit';

export interface Lumiere {
  x: number;
  y: number;
  /** Portée en mètres. */
  rayon: number;
  /** Teinte que prend une surface blanche tout près de la source (claire et dorée : PALETTE.lumiereChaude). */
  couleur: string;
  /** 1 = lanterne normale ; 0.5 = bougie ; 1.5 = grand feu. */
  intensite: number;
  scintille?: boolean;
  /** Polygone hors duquel la lumière ne passe pas, par exemple la pièce. */
  decoupe?: Vec[];
  /** 0..1 : part de la lumière répandue également dans tout `decoupe` (pièce éclairée, dorée jusque dans les coins). */
  remplit?: number;
}

export interface ObjetScene {
  couche: Couche;
  /** 0..1, par exemple un toit qui s'efface (l'ombre s'efface avec lui). */
  opacite?: number;
  /** Porte de l'or, du cuivre ou du laiton passés par `eclatMetal` : un léger reflet s'y ajoute la nuit (couches extérieur et toit, hors des pièces éclairées). */
  brille?: boolean;
  dessiner(ctx: CanvasRenderingContext2D, env: Env): void;
  /** Forme de l'ombre portée au sol, en couleur opaque quelconque : le pipeline la teinte. */
  dessinerOmbre?(ctx: CanvasRenderingContext2D, env: Env): void;
  /** Lumières de l'objet ; le pipeline les pondère par `env.nuit`. */
  lumieres?(env: Env): Lumiere[];
}
