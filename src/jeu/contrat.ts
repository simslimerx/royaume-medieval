/**
 * CONTRAT DE L'ÉTAPE 1 — prototype de construction.
 *
 * Ce fichier est écrit par le chef d'orchestre. Il fixe ce que les trois
 * parties du jeu se doivent l'une à l'autre :
 *   - le MODÈLE   (src/modele/**)    : l'état du jeu et toutes ses règles, sans écran ;
 *   - le MOTEUR   (src/jeu/moteur/**): dessine un état à l'écran, vite ;
 *   - l'INTERFACE (src/jeu/interface/**): gestes du doigt, outils, menus.
 *
 * Règles communes :
 *   - Tout est en mètres dans le monde ; l'origine est le coin haut-gauche du terrain,
 *     x vers la droite, y vers le bas. Les angles sont en radians.
 *   - L'état est IMMUABLE : une commande renvoie un nouvel état, elle ne modifie jamais
 *     l'ancien. Les parties non touchées gardent la même référence (le moteur s'en sert
 *     pour savoir quoi redessiner).
 *   - Le modèle ne connaît ni le canvas ni le DOM. Le moteur ne modifie jamais l'état.
 *   - Les types peuvent être complétés par des champs FACULTATIFS ; un champ existant
 *     ne change ni de nom ni de sens sans l'accord du chef d'orchestre.
 */
import type { TailleCarte } from '../carte/contrat';
import type { Vec } from '../rendu/contrat';
import type { PlanMaison } from '../modele/plan';
import type { Simulation } from '../simulation/contrat';

// ───────────────────────────── État du jeu ─────────────────────────────

/** Numéro de version du format de sauvegarde. À augmenter à chaque changement incompatible. */
export const VERSION_ETAT = 6;
/**
 * Le numéro d'une partie enregistrée avec la mise à jour des maisons (`Simulation.demeures`). Le mettre à 7 suffit pour qu'une page restée sur
 * l'ancienne version du jeu refuse de l'ouvrir, au lieu d'effacer en silence étages et sous-sols en l'enregistrant. Dans l'état, `version` reste
 * `VERSION_ETAT` ; une partie sans ce réglage s'écrit comme avant.
 */
export const VERSION_DEMEURES: number = VERSION_ETAT;

/** Le terrain de l'étape 1 : une seule parcelle rectangulaire. */
export interface Terrain {
  largeur: number; // m (20 à l'étape 1)
  hauteur: number; // m (20 à l'étape 1)
  graine: number; // pour l'herbe, les fleurs, les variations
}

/**
 * Un meuble posé. S'il est dans une maison, x/y/angle sont dans le repère de cette
 * maison (il la suit quand elle bouge ou tourne) ; sinon `maisonId` est null et
 * x/y/angle sont dans le monde. La pièce qui le contient se calcule, elle n'est pas stockée.
 */
export interface MeublePose {
  id: string;
  type: string; // id du catalogue src/donnees/meubles.ts
  modele: number;
  graine: number;
  maisonId: string | null;
  x: number;
  y: number;
  angle: number;
  l?: number; // taille libre (tapis)
  h?: number;
  teinte?: string;
  /** Le niveau de sa maison où il est (`Niveau`). Absent : en bas, ou dehors. Ce n'est PAS l'étage de la mine. */
  auNiveau?: number;
  /** Sa richesse, pour les meubles qui en ont plusieurs : 1 bon, 2 beau, 3 superbe. Absent : simple. En changer demande un meuble neuf. */
  richesse?: number;
  /** Un coffre laissé ouvert par le joueur : on voit ce qu'il contient. Absent : fermé. */
  ouvert?: true;
}

/** Un objet d'extérieur posé (arbre, buisson, lampadaire…), dans le monde. */
export interface ExterieurPose {
  id: string;
  type: string; // id du catalogue src/donnees/exterieur.ts, mode « pose »
  modele: number;
  graine: number;
  x: number;
  y: number;
  angle: number;
  echelle?: number;
  /**
   * Texte écrit par le joueur, pour les objets qui en portent un (pancartes : fiche avec `texteLibre`).
   * Le moteur l'affiche lisiblement au-dessus de l'objet quand on s'approche (voir LONGUEUR_TEXTE_MAX).
   */
  texte?: string;
}

/** Longueur maximale d'un texte de pancarte, en caractères. */
export const LONGUEUR_TEXTE_MAX = 60;

/** Un objet tracé au doigt (clôture, muret, haie), dans le monde. */
export interface TracePose {
  id: string;
  type: string; // id du catalogue src/donnees/exterieur.ts, mode « trace »
  modele: number;
  graine: number;
  trace: Vec[]; // déjà lissé et simplifié par le modèle
  ferme: boolean;
  /** Texte écrit par le joueur, pour les tracés qui en portent un (banderole). */
  texte?: string;
  /** Route seulement : les portions au-dessus de l'eau, à dessiner en pont. Le modèle ne l'écrit plus : voir `PontPose`. */
  ponts?: readonly Pont[];
  /** Clôture ou haie : ses portails. Absent : aucun. */
  portails?: readonly Portail[];
}

/** Quand un portail est ouvert : toujours, le jour seulement (barré la nuit), ou jamais de lui-même. */
export type HabitudePortail = 'ouvert' | 'nuit' | 'ferme';
/** Portail dans une clôture ou une haie. Ouvert, fermé ou barré : voir `EtatJeu.portes`, sous le même identifiant. */
export interface Portail {
  id: string;
  /** Son milieu, en mètres parcourus le long de `trace` depuis son premier point. */
  ou: number;
  largeur: number;
  modele: number;
  /** Absent : toujours ouvert. */
  habitude?: HabitudePortail;
}

/** Pont bâti en peignant un sol d'une rive à l'autre : un tablier droit de `a` à `b`, deux points de terre ferme (monde). */
export interface PontPose {
  id: string;
  a: Vec;
  b: Vec;
  largeur: number;
  /** Matériau du sol qu'il porte (`donnees/materiaux.ts`). */
  sol: string;
  graine: number;
}

/** Portion d'une route au-dessus de l'eau, en mètres parcourus le long de `trace` depuis son premier point. */
export interface Pont {
  debut: number;
  fin: number;
}

/** Le temps du jeu. */
export interface Horloge {
  heure: number; // 0..24
  /** 0 = en pause ; 1 = une journée en `DUREE_JOUR_S` secondes réelles ; les autres, tant de fois plus vite. */
  vitesse: 0 | 1 | 2 | 3 | 5 | 10;
  /** Jours entiers écoulés depuis le début de la partie (partie sur la carte). Absent en Atelier : pas de calendrier. */
  jour?: number;
}

/** Durée réelle d'une journée de jeu à la vitesse 1, en secondes. */
export const DUREE_JOUR_S = 480;

/**
 * Ensemble de cases d'une grille. `lignes[y]` donne les plages occupées de la ligne : [début, fin exclue, début, fin exclue…],
 * croissantes et jamais collées. Une ligne inchangée garde sa référence d'un état à l'autre.
 */
export interface Masque {
  largeur: number;
  hauteur: number;
  lignes: readonly (readonly number[])[];
}

/** Côté d'une case de sol peint (m). */
export const COTE_DALLE = 0.5;
/** Sol peint dehors (terrasse, cour pavée) : toutes les cases d'un même matériau. Une case n'a jamais qu'un seul sol. */
export interface Dallage {
  id: string;
  /** Matériau de sol (`donnees/materiaux.ts`). */
  sol: string;
  graine: number;
  /** Cases de `COTE_DALLE` : la case (x, y) couvre de x × COTE_DALLE à (x + 1) × COTE_DALLE. */
  cases: Masque;
}

/** Arbre ou rocher sauvage enlevé (`x` absent) ou déplacé. Toujours vide à l'étape 2 : il faudra un bûcheron ou un carrier. */
export interface SauvageChange {
  id: string;
  x?: number;
  y?: number;
  angle?: number;
  /** Étape 3 : fait par le travail des gens. « Annuler » ne le défait pas. */
  parTravail?: true;
}

/** Ce que l'état retient d'une partie sur la carte. La carte elle-même se refabrique et n'est jamais enregistrée. */
export interface PartieCarte {
  graine: number;
  taille: TailleCarte;
  /** VERSION_GENERATEUR à la création de la partie. */
  generateur: number;
  /** Cases de 1 m possédées, toujours d'un seul tenant. */
  possede: Masque;
  /** Cellules découvertes du brouillard (COTE_CELLULE_BROUILLARD m de côté). */
  decouvert: Masque;
  sauvages: readonly SauvageChange[];
  /** Une vue du sous-sol (`vueDuNiveau`) : ni arbre ni rocher n'y gêne. Jamais dans une vraie partie, ni enregistré. */
  sousTerre?: true;
}

/** Ce qu'on a fait d'une porte : laissée ouverte, ou barrée (débarrée) à la main. */
export type EtatPorte = { ouverte: true; barree?: undefined } | { barree: boolean; ouverte?: undefined };

export interface EtatJeu {
  version: number;
  terrain: Terrain;
  /** Chaque maison est un groupe de pièces accolées, avec sa position et son angle. */
  maisons: readonly PlanMaison[];
  meubles: readonly MeublePose[];
  exterieurs: readonly ExterieurPose[];
  traces: readonly TracePose[];
  horloge: Horloge;
  /** Compteur d'identifiants, tenu par le modèle : ne jamais le modifier, toujours copier l'état avec `{ ...etat }`. */
  compteur?: number;
  /** Portes et portails touchés, par identifiant d'ouverture ou de portail ; les autres sont fermées et suivent l'habitude de leur maison. À lire par `src/modele/portes.ts`. « Annuler » n'y change rien. */
  portes?: Readonly<Record<string, EtatPorte>>;
  /** Volets ouverts ou fermés à la main, jusqu'au matin ; les autres suivent l'habitude de leur maison. */
  volets?: Readonly<Record<string, 'ouvert' | 'ferme'>>;
  /**
   * Murs libres : enclos, ruines, maisons rouvertes. Même forme qu'une maison, sans aucune pièce ; une enceinte qui se ferme passe dans
   * `maisons` avec le même identifiant, et inversement. Absent : aucune.
   */
  enceintes?: readonly PlanMaison[];
  /** Sols peints dehors, un par matériau. À dessiner sous tout le reste : là où une maison est posée dessus, c'est son sol qu'on voit. Absent : aucun. */
  dallages?: readonly Dallage[];
  /** Ponts des chemins peints. Absent : aucun. À dessiner au-dessus de l'eau et du sol peint, sous les objets. */
  ponts?: readonly PontPose[];
  /** Présent : partie sur la carte (`terrain` couvre alors toute la carte). Absent : Atelier. */
  carte?: PartieCarte;
  /** Étape 3 : les gens, les stocks et le travail (voir `src/simulation`). Jamais en Atelier ; absent d'une partie d'avant l'étape 3. */
  simulation?: Simulation;
}

// ───────────────────────────── Désigner une chose ─────────────────────────────

/** Ce qu'on peut sélectionner, toucher, déplacer ou supprimer. */
export type Cible =
  | { genre: 'maison'; maisonId: string }
  | { genre: 'piece'; maisonId: string; pieceId: string }
  | { genre: 'ouverture'; maisonId: string; ouvertureId: string }
  | { genre: 'meuble'; meubleId: string }
  | { genre: 'exterieur'; exterieurId: string }
  | { genre: 'trace'; traceId: string }
  | CibleMur;

/** Dans une maison ou une enceinte faite de murs (`maisonId` désigne l'une ou l'autre) : un coin, ou un mur entier d'un angle à l'autre. */
export type CibleMur = { genre: 'coin'; maisonId: string; coinId: string } | { genre: 'pan'; maisonId: string; murId: string };

/** Partie sur la carte : arbre, rocher ou buisson sauvage, et lieu à découvrir. On les montre, on ne les modifie pas. */
export type CibleNature = { genre: 'sauvage'; sauvageId: string } | { genre: 'lieu'; lieuId: string };

// ───────────────────────────── Résultat d'une commande ─────────────────────────────

/**
 * Toute commande du modèle renvoie un Resultat. Quand une limite bloque, `ok` est faux,
 * `raison` est UNE phrase en français simple pour le joueur (« La pièce sort du terrain. »)
 * et `zone` montre l'endroit fautif, en mètres dans le monde.
 */
export type Resultat =
  | {
      ok: true;
      etat: EtatJeu;
      cible?: Cible;
      /** Vrai si le geste a été arrêté à une limite (la pièce glisse le long de l'obstacle). */
      bloque?: boolean;
      /** Phrase à montrer au joueur quand le geste a été limité ou qu'une chose a été retirée. */
      avis?: string;
      /** Autres informations moins importantes ; l'interface n'en montre qu'une à la fois. */
      autresAvis?: string[];
      /** Endroit concerné par l'avis, en mètres dans le monde. */
      zone?: Vec[];
      /** Portes et fenêtres retirées parce que leur mur a disparu ou est devenu trop court. */
      ouverturesRetirees?: string[];
    }
  | { ok: false; raison: string; zone?: Vec[] };

// ───────────────────────────── Affichage (interface → moteur) ─────────────────────────────

/** La caméra. La carte ne tourne jamais. */
export interface Camera {
  cx: number; // point du monde au centre de l'écran, m
  cy: number;
  echelle: number; // pixels CSS par mètre
}

export type StyleMarque = 'selection' | 'poignee' | 'poigneeActive' | 'fantome' | 'erreur' | 'aimant';

/** Un dessin de guidage par-dessus la scène : contour, ligne, point ou poignée. */
export interface Marque {
  style: StyleMarque;
  /** Polygone fermé, ligne brisée ouverte, ou un seul point (poignée ronde). En mètres, dans le monde. */
  points: Vec[];
  ferme?: boolean;
  /** Petit texte à côté (ex. « 4,5 m »), facultatif. */
  texte?: string;
}

/** Zone peinte au doigt. Donner les mêmes listes tant qu'elles n'ont pas changé : le moteur ne les relit alors pas. */
export interface ZonePeinte {
  sens: 'ajout' | 'retrait';
  /** Cases de 1 m, par leur coin haut-gauche. */
  acceptees: readonly { x: number; y: number }[];
  refusees: readonly { x: number; y: number }[];
  /** Une couleur à elle (`#rrggbb`), et ses hachures, pour qu'on voie deux zones qui se chevauchent. */
  couleur?: string;
  hachures?: boolean;
}

/** Tout ce qui s'affiche sans faire partie de l'état sauvegardé. */
export interface Affichage {
  /** Grille discrète, seulement pendant la construction. */
  grille: boolean;
  /** Pas de la grille en mètres (0,5 par défaut). */
  pasGrille?: number;
  /** Maisons dont le toit doit s'effacer (le moteur anime le fondu). Les autres gardent leur toit. */
  toitsOuverts: readonly string[];
  /** Guides : sélection, poignées, fantôme de ce qu'on est en train de poser, zone d'erreur, aimants. */
  marques: readonly Marque[];
  /**
   * État provisoire pendant un geste (pièce en cours de tracé, meuble en cours de déplacement) :
   * s'il est donné, le moteur dessine celui-ci à la place de l'état validé.
   */
  apercu?: EtatJeu;
  /** Place prise par les barres de l'interface sur chaque bord, en pixels CSS : les bulles restent dans la zone libre. */
  margesUtiles?: { haut: number; droite: number; bas: number; gauche: number };
  /** Bulles de texte des pancartes : selon le zoom (défaut), toujours, ou jamais. */
  etiquettes?: 'auto' | 'toujours' | 'jamais';
  /** En Regarder, les noms des lieux, au-dessus de leur pancarte (`id`) ; `haut` : marge au-dessus du point (m). Même objet tant que rien ne change. */
  noms?: readonly { id: string; texte: string; x: number; y: number; haut: number }[];
  /** Les pancartes qui nomment un lieu : leur texte n'a pas de bulle, c'est `noms` qui le dit. Même objet tant que rien ne change. */
  pancartesDeLieu?: ReadonlySet<string>;
  /** Étage montré : `lieu` vaut `montagne`, ou plus tard l'identifiant d'une maison ; `n` : 0 la surface, −1 et plus bas sous terre. Absent : comme avant, d'après `toitsOuverts`. */
  etage?: { lieu: string; n: number };
  /** Le niveau des maisons que l'on regarde, pour tout le terrain : 1 et 2 les étages, 3 le grenier, −1 et −2 les sous-sols. `voulu` : tel que le joueur le trace, même pas encore bâti. Absent : le bas. */
  niveau?: { n: number; voulu?: true };
  /** Pluie, neige, brume et feuilles au vent : toutes (défaut), un tiers, ou aucune. La couleur du ciel, elle, change toujours. */
  ciel?: 'completes' | 'legeres' | 'coupees';
  /** Partie sur la carte : cases en cours de peinture au doigt, à ajouter au terrain ou à rendre (voir `devisTerrain`). */
  zonePeinte?: ZonePeinte;
  /** La carte des zones : celles de tous ses employés, une couleur chacun. La même liste tant qu'elle n'a pas changé. */
  zonesDeTous?: readonly ZonePeinte[];
}

/** Le moteur de rendu du jeu. Créé une fois par canvas. */
export interface Moteur {
  /** À appeler à chaque image (requestAnimationFrame). Ne redessine que ce qui a changé. */
  rendre(etat: EtatJeu, camera: Camera, affichage: Affichage, tempsS: number): void;
  /** À appeler quand le canvas change de taille ou d'orientation. Tailles en pixels CSS. */
  redimensionner(largeurCss: number, hauteurCss: number, densite: number): void;
  ecranVersMonde(camera: Camera, pointEcran: Vec): Vec;
  mondeVersEcran(camera: Camera, pointMonde: Vec): Vec;
  /** Libère caches et calques. */
  detruire(): void;
}
