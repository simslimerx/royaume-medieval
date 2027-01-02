/**
 * CONTRAT DE LA CARTE (étape 2) — écrit par l'orchestrateur.
 * Types et constantes partagés entre le générateur (src/carte), le dessin du terrain
 * (src/rendu/terrain), les saisons, le modèle, le moteur et l'interface.
 * Ce fichier ne contient aucune logique. Pour le faire évoluer : le demander à l'orchestrateur.
 *
 * Unités : 1 case = 1 mètre. (x, y) en mètres, origine en haut à gauche, y vers le bas.
 */

/** Taille choisie en créant la partie (décision du créateur). */
export type TailleCarte = 'petite' | 'moyenne' | 'grande' | 'immense';
export const COTE_CARTE: Record<TailleCarte, number> = { petite: 200, moyenne: 500, grande: 1000, immense: 2000 };
/** Côté du terrain de départ, en mètres. */
export const COTE_DEPART = 40;
/** Change dès que le générateur ne redonne plus exactement la même carte pour la même graine. */
export const VERSION_GENERATEUR = 3;

/** Nature du sol d'une case. L'ordre fixe l'indice stocké dans `Carte.sols`. */
export const SOLS = ['plaine', 'foret', 'coteau', 'humide', 'rive', 'montagne', 'eau'] as const;
export type Sol = (typeof SOLS)[number];
/** Sorte d'eau d'une case d'eau (0 hors de l'eau). L'ordre fixe l'indice stocké dans `Carte.eaux`. */
export const EAUX = ['aucune', 'riviere', 'lac', 'ocean'] as const;
export type Eau = (typeof EAUX)[number];

/** Types de forêt. L'ordre fixe l'indice stocké dans `Carte.varietes`. */
export const ESSENCES = ['feuillus', 'coniferes', 'bouleaux', 'mixte', 'vieille_foret'] as const;
export type Essence = (typeof ESSENCES)[number];
/** Types de montagne. L'ordre fixe l'indice stocké dans `Carte.varietes`. */
export const ROCHES = ['granit', 'calcaire', 'ardoise', 'gres_rouge'] as const;
export type Roche = (typeof ROCHES)[number];

/** Curiosité placée par la carte, à découvrir en explorant (décision du créateur). */
export const TYPES_LIEU = ['ruines', 'vieux_pont', 'cercle_pierres', 'grotte', 'cascade', 'arbre_ancien', 'source', 'tour_effondree'] as const;
export type TypeLieu = (typeof TYPES_LIEU)[number];
export interface Lieu {
  id: string;
  type: TypeLieu;
  modele: number;
  x: number;
  y: number;
  /** À 0 : cascade et source coulent vers +y, la grotte s'ouvre vers +y, le vieux pont se traverse selon x. */
  angle: number;
  /** Emprise approximative, en mètres : rien de sauvage ne pousse dedans, et on ne bâtit pas dessus. */
  rayon: number;
}

/** Animal sauvage, simple décor vivant. Recalculé par bloc comme les sauvages ; le moteur l'anime autour de son point. */
export const ESPECES = ['cerf', 'biche', 'lapin', 'renard', 'sanglier', 'oiseau', 'canard', 'poisson'] as const;
export type Espece = (typeof ESPECES)[number];
export interface AnimalSauvage {
  /** « a:<bx>:<by>:<n> ». */
  id: string;
  espece: Espece;
  /** Point d'attache : l'animal reste dans un rayon `domaine` autour de lui. */
  x: number;
  y: number;
  domaine: number; // m
  /** Nombre d'individus du groupe (harde, vol, banc). */
  nombre: number;
}

/** Gisement caché, à découvrir par prospection à l'étape 3. Jamais montré à l'étape 2. */
export interface Gisement {
  ressource: string; // identifiant de src/donnees/ressources.ts
  x: number;
  y: number;
  rayon: number; // m
  richesse: number; // 0..1
}

/**
 * La carte générée. Elle n'est JAMAIS enregistrée : on la refabrique à l'identique à partir de
 * (graine, taille, VERSION_GENERATEUR). Les tableaux font cote × cote, rangés ligne par ligne (i = y * cote + x).
 */
export interface Carte {
  graine: number;
  taille: TailleCarte;
  cote: number;
  /** Indice dans SOLS. */
  sols: Uint8Array;
  /** Indice dans EAUX. */
  eaux: Uint8Array;
  /** Altitude 0..255 (0 = niveau de l'eau la plus basse). */
  relief: Uint8Array;
  /**
   * Variété du paysage par case (demande du créateur : plusieurs types de forêt et de montagne).
   * Pour une case de forêt : indice dans ESSENCES. Pour une case de montagne : indice dans ROCHES. 0 ailleurs.
   * Les variétés forment de grandes zones cohérentes (un bois de sapins, une hêtraie, un massif calcaire).
   */
  varietes: Uint8Array;
  /** Coin haut-gauche du terrain de départ (COTE_DEPART × COTE_DEPART), sur un sol constructible. */
  depart: { x: number; y: number };
  lieux: readonly Lieu[];
  gisements: readonly Gisement[];
}

/**
 * Arbre ou rocher sauvage. Il y en a trop pour les garder en mémoire : ils se recalculent par bloc,
 * toujours les mêmes pour la même carte. L'état du jeu ne retient que ceux qui ont été enlevés ou déplacés.
 */
export interface Sauvage {
  /** Stable d'un calcul à l'autre : « s:<bx>:<by>:<n> ». */
  id: string;
  sorte: 'arbre' | 'rocher' | 'buisson';
  /** Identifiant d'un dessin existant de src/donnees/exterieur.ts (ou d'un dessin ajouté pour la carte). */
  type: string;
  modele: number;
  x: number;
  y: number;
  angle: number;
  echelle: number;
}
/** Côté d'un bloc de sauvages, en mètres. */
export const COTE_BLOC_SAUVAGES = 32;

/** Ce que le générateur doit fournir (src/carte/index.ts). Fonctions pures, sans DOM. */
export interface Generateur {
  genererCarte(graine: number, taille: TailleCarte): Carte;
  /** Les sauvages du bloc (bx, by) : cases [bx*32, bx*32+32[ × [by*32, by*32+32[. */
  sauvagesDuBloc(carte: Carte, bx: number, by: number): readonly Sauvage[];
  /** Les animaux sauvages du bloc (mêmes blocs que les sauvages), toujours les mêmes pour la même carte. */
  animauxDuBloc(carte: Carte, bx: number, by: number): readonly AnimalSauvage[];
  solEn(carte: Carte, x: number, y: number): Sol;
  /**
   * Peut-on bâtir et posséder cette case ? (ni eau, ni montagne)
   * L'emprise des lieux n'est PAS exclue ici : on peut posséder un lieu, mais pas bâtir dedans (voir `lieuEn`).
   * L'eau ne se possède pas : un pont franchit l'eau située entre deux rives possédées (règle du modèle).
   */
  constructible(carte: Carte, x: number, y: number): boolean;
}

// ───────────── Brouillard ─────────────

/**
 * Brouillard à dissiper (décision du créateur). L'état du jeu retient ce qui est découvert par cellules
 * de COTE_CELLULE_BROUILLARD mètres : un bit par cellule. On découvre autour de son terrain, dans un rayon
 * RAYON_VUE, à mesure qu'on l'agrandit.
 */
export const COTE_CELLULE_BROUILLARD = 8;
export const RAYON_VUE = 60;

// ───────────── Calendrier et saisons ─────────────

export const SAISONS = ['printemps', 'ete', 'automne', 'hiver'] as const;
export type Saison = (typeof SAISONS)[number];
/** Durée de chaque saison en jours de jeu (décision du créateur). L'année commence au printemps. */
export const JOURS_SAISON: Record<Saison, number> = { printemps: 12, ete: 14, automne: 12, hiver: 10 };
export const JOURS_ANNEE = 48;

/**
 * L'état du climat à un instant. Tout y est continu : les saisons se fondent l'une dans l'autre
 * en douceur (décision du créateur : « en douceur et non d'un trait »).
 */
export interface Climat {
  /** Saison du calendrier (pour l'affichage). */
  saison: Saison;
  /** 1..JOURS_SAISON[saison]. */
  jourDeSaison: number;
  /** 1.. */
  annee: number;
  /** Poids de chaque saison pour le dessin, entre 0 et 1, somme 1. Le fondu s'étale sur plusieurs jours. */
  poids: Record<Saison, number>;
  /** Épaisseur de neige, 0 (aucune) à 1 (partout : toits, sol, jardins, arbres nus). */
  neige: number;
  /** Eau gelée, 0 à 1. */
  gel: number;
}
/** Ce que src/carte/saisons.ts doit fournir. `jour` est le nombre de jours écoulés depuis le début, fractionnaire. */
export type ClimatPour = (jour: number) => Climat;

// ───────────── Ce que le dessin du terrain doit fournir (src/rendu/terrain/index.ts) ─────────────

export interface OptionsTerrain {
  /** Pixels par mètre. */
  echelle: number;
  climat: Climat;
  /** true = dessin simplifié façon carte ancienne, pour la vue de loin. */
  simplifie?: boolean;
}
/**
 * Dessine le sol (sans les sauvages ni les ombres) du rectangle [x, x+largeur[ × [y, y+hauteur[ de la carte,
 * dans le contexte dont l'origine est le coin (x, y). Doit raccorder sans couture d'un rectangle au voisin.
 */
export type DessinerTerrain = (
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  carte: Carte,
  x: number,
  y: number,
  largeur: number,
  hauteur: number,
  options: OptionsTerrain,
) => void;
