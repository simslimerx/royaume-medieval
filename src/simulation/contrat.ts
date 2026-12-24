import type { IdFinition } from '../donnees/finitions';
import type { IdMetier } from '../donnees/metiers';
import type { IdRessource } from '../donnees/ressources';
import type { Vec } from '../rendu/contrat';
import type { Motif } from './chemin';

/**
 * CONTRAT DE LA SIMULATION (étape 3) : ce que l'état du jeu retient des gens, des stocks et du travail.
 * Types seuls. Tout est immuable et s'enregistre tel quel (nombres, textes, listes). Mètres, heures de jeu, radians.
 * Un « pas » de simulation vaut une minute de jeu.
 */

/** Quantités par ressource. Une ressource épuisée n'y figure plus. Peut porter une fraction. */
export type Contenu = Readonly<Partial<Record<IdRessource, number>>>;

/** De 0 (tout va bien) à 1 (à bout). */
export interface Besoins {
  faim: number;
  sommeil: number;
  froid: number;
  /** Fatigue des bras : se reposer la fait tomber. */
  repos: number;
}
export type Besoin = keyof Besoins;

export type GenreActivite = 'oisif' | 'travailler' | 'porter' | 'manger' | 'dormir' | 'se_chauffer' | 'souffler' | 'se_deplacer' | 'vaquer';
export interface Activite {
  genre: GenreActivite;
  /** `aller` : en chemin (pour `porter` : vers ce qu'on va prendre) ; `livrer` : en chemin, chargé ; `faire` : sur place. */
  etape: 'aller' | 'faire' | 'livrer';
  /** Travail en cours (voir `travaux.ts`). */
  cle?: string;
  /** Pour `porter` : stock où prendre, puis destination (stock ou parcelle). Pour `manger` : le stock. */
  de?: string;
  vers?: string;
  /** Pour `porter` : la ressource qui a décidé du trajet. */
  ressource?: IdRessource;
  /** Lit ou foyer occupé, s'il y en a un. */
  meubleId?: string;
  /** Endroit visé quand ce n'est ni un travail ni un stock (dormir, se chauffer). */
  lieu?: { x: number; y: number; portee: number };
  /** Pour `manger` : ce qu'on a pris en main pour ce repas, et s'il sera cuit (au feu `meubleId`). */
  repas?: Contenu;
  cuit?: true;
  /** Heures qui restent à cette occupation, si elle a une durée. */
  reste?: number;
  /** Oisif parce qu'on l'a envoyé là : il y reste un moment (`reste`) avant de reprendre ses ordres. */
  halte?: true;
  /** On a déjà dit, pour ce trajet, que la glace ne portait pas. */
  dit?: true;
  /** Ordre auquel cette occupation obéit. */
  ordre?: string;
}

/**
 * Trois sortes de gens (décision du créateur) :
 *  - `joueur` : le personnage que l'on contrôle ; il travaille de ses mains tant que le joueur le veut ;
 *  - `solde` : ses ouvriers, et plus tard sa famille ; ils reçoivent ses ordres, sinon suivent leur vocation ;
 *  - `libre` : le reste de la population, jamais commandé ; sa vocation seule.
 */
export type Statut = 'joueur' | 'solde' | 'libre';

/** Un ordre direct, à faire une fois, dans la file d'une personne. */
export interface Ordre {
  id: string;
  /** Personne qui l'a donné : le personnage du joueur. */
  donnePar: string;
  /** Faux tant que celui qui doit le suivre ne l'a pas entendu. */
  transmis: boolean;
  /** Une fois entendu, il annule ceux d'avant. */
  remplace?: true;
  genre: 'aller' | 'travailler' | 'porter' | 'manger' | 'dormir' | 'prevenir';
  /** `aller`. */
  lieu?: Vec;
  /** `travailler` : le travail visé, et la phase du champ au moment de l'ordre (il s'arrête quand elle est passée). */
  cle?: string;
  phase?: PhaseParcelle;
  /** `porter` : ressource, tas ou réserve de départ, réserve d'arrivée (absente : la plus proche). */
  ressource?: IdRessource;
  de?: string;
  vers?: string;
  /** `prevenir` : la personne à qui aller dire les ordres qui l'attendent. */
  personneId?: string;
  /** `manger`, `dormir` : c'est commencé. */
  entame?: true;
}

/**
 * Un ordre permanent : un travail à faire chaque jour jusqu'à nouvel ordre. La liste d'une personne se suit dans l'ordre :
 * le premier qui a quelque chose à faire.
 */
export interface Consigne {
  /** Sortes de travaux visées. */
  travaux: readonly GenreTravail[];
  /** Seulement dans ce rond. Pour les arbres, rochers et buissons, on y choisit soi-même ce qui n'est pas encore désigné. */
  zone?: { x: number; y: number; rayon: number };
  /** Seulement ce champ. */
  parcelleId?: string;
}

/**
 * Un avis affiché sur un babillard (étape 3 : personne ne l'affiche ni ne le lit encore). Le travail se décrit comme un ordre permanent.
 * À l'étape 4, les journaliers et les familles indépendantes y liront les offres payées.
 */
export interface Avis {
  id: string;
  /** Objet du dehors qui le porte. */
  babillardId: string;
  /**
   * Le joueur prépare et change ses avis quand il veut, mais les autres ne voient que ce qui est cloué : `a_afficher` et `a_retirer`
   * attendent le passage au babillard du personnage ou de la personne de confiance.
   */
  etat: 'a_afficher' | 'affiche' | 'a_retirer';
  travail: Consigne;
  /** Revient chaque jour ; sinon, s'efface une fois fait. */
  permanent: boolean;
  priorite: Priorite;
  metier?: IdMetier;
  /** Bras voulus, et personnes qui s'en chargent déjà. */
  bras: number;
  pris: readonly string[];
  /** Pièces par jour proposées. */
  salaire?: number;
}

export interface Personne {
  id: string;
  nom: string;
  statut: Statut;
  /** Son métier : ce qu'il fait de lui-même. */
  vocation: IdMetier;
  /** Ordres directs, dans l'ordre où les suivre. */
  ordres: readonly Ordre[];
  /** Ordres permanents, du premier au dernier choix. */
  consignes: readonly Consigne[];
  /** Nouvelle liste d'ordres permanents, pas encore entendue. */
  consignesEnAttente?: { donnePar: string; liste: readonly Consigne[] };
  /** Prend aussi les autres tâches désignées quand ses ordres ne lui donnent rien à faire. */
  autonome: boolean;
  /** Pourquoi le dernier ordre n'a pas pu être suivi. */
  refus?: { phrase: string; pas: number };
  /** Porte qu'il tient ouverte en passant. */
  passage?: string;
  /** Celui avec qui il porte une poutre ou un meuble lourd : la charge pèse moitié moins. Personne ne le remplit avant l'étape 3 (ouvriers). */
  aDeux?: string;
  /** Part de la minute en cours déjà passée quand il a pris ce chemin (0..1) : il part de là où on le voit, sans saut. */
  entame?: number;
  /** Il cherche encore son chemin : minutes déjà passées à chercher. */
  cherche?: number;
  /** Ce qu'il a vraiment marché dans la neige depuis `depart`, tant qu'il va vers `fin` : compté comme un passage quand il s'arrête ou change de but. */
  sillage?: { depart: Vec; points: readonly Vec[]; fin: Vec };
  /** Son chemin enjambe une clôture basse, faute de mieux. */
  enjambe?: true;
  /** Minutes passées à attendre son tour devant une porte. */
  file?: number;
  /** Mètres parcourus (repart de zéro tous les mille) : pour que les jambes suivent le sol. */
  metres?: number;
  /** À la solde du joueur : pièces par jour, et pas jusqu'auquel il est payé. Rien ne le lit avant l'étape 3 (engager). */
  contrat?: { salaire: number; payeJusqua: number };
  /** De passage : le messager du seigneur. `etape` : vers le joueur, puis il repart au bord du pays. */
  visite?: { lettreId: string; etape: 'aller' | 'repartir'; sortie: Vec; depuis: number };
  /** Liens de parenté, par identifiant. Personne n'en a au départ (étape 4 : mariages, naissances). */
  parente?: { conjoint?: string; parents?: readonly string[] };
  x: number;
  y: number;
  /** Habileté par métier (1 : un artisan ordinaire). Absent : `HABILETE_ORDINAIRE`. */
  metiers: Readonly<Partial<Record<IdMetier, number>>>;
  porte: Contenu;
  besoins: Besoins;
  /** 0..1 : l'entrain. Une nourriture variée et cuisinée le fait monter, toujours la même chose le fait baisser. */
  moral: number;
  /** Derniers aliments mangés, du plus ancien au plus récent. */
  regime: readonly IdRessource[];
  /** 1 : en pleine forme ; 0 : à bout de forces, travaille très lentement. Personne ne meurt. */
  sante: number;
  activite: Activite;
  /** Points qui restent à parcourir. */
  chemin: readonly Vec[];
}

/** `reserve` et `foyer` suivent un meuble ou un objet posé (`objetId`) ; `sol` est un tas à terre. */
export interface Stock {
  id: string;
  genre: 'reserve' | 'foyer' | 'sol';
  objetId?: string;
  x: number;
  y: number;
  contenu: Contenu;
  /** Le baluchon du départ : bien emballé, rien ne s'y gâte. */
  baluchon?: true;
}

/** Étapes d'un chantier de maison, dans l'ordre ; puis l'ouvrage d'un meuble ou d'un objet, et sa pose. */
export type EtapeMaison = 'piquets' | 'fondations' | 'murs_bas' | 'murs' | 'charpente' | 'toit_bas' | 'toit' | 'portes' | 'fenetres' | 'sols';
export type IdEtape = EtapeMaison | 'ouvrage' | 'pose';

/** Un meuble, un objet du dehors ou un tracé qui existe pour de bon. */
export interface Fait {
  id: string;
  genre: 'meuble' | 'exterieur' | 'trace';
  type: string;
  x: number;
  y: number;
  /** Mètres d'un tracé, mètres carrés d'un tapis. Absent : 1. */
  mesure?: number;
  /** 0..1 : soin de l'ouvrage. */
  qualite: number;
  /** Absente : celle du meuble neuf. */
  finition?: IdFinition;
  /** Posé quand bâtir était gratuit : enlevé, il ne rend rien. */
  offert?: true;
  /** Le joueur l'a enlevé à ce pas ; il a quelques heures pour changer d'avis (`DELAI_DEMOLITION`). */
  enTrop?: number;
}
/** Ce qui est bâti d'une maison, en quantités : « murs/mur/bois » → mètres. Le reste du plan est à faire. */
export interface BatiMaison {
  id: string;
  /** Pièces de la maison : elles gardent leur identifiant quand des maisons se réunissent ou se coupent. */
  pieces: readonly string[];
  x: number;
  y: number;
  postes: Readonly<Record<string, number>>;
  /** Part des postes bâtie quand c'était gratuit : démolie, elle ne rend rien. */
  offerts?: Readonly<Record<string, number>>;
  /** Pas depuis lequel il y a plus de bâti que le plan n'en veut. */
  enTrop?: number;
}
/** Un ouvrage en cours. Il porte l'identifiant de la maison, du meuble, de l'objet ou du tracé. */
export interface Chantier {
  id: string;
  genre: 'maison' | 'meuble' | 'exterieur' | 'trace' | 'amelioration';
  etape: IdEtape;
  /** Heures faites dans cette étape, et heures qu'elle demande (vues au dernier coup de main). */
  fait: number;
  total: number;
  /** Type de l'objet, et sa mesure (tapis, tracé). */
  type?: string;
  mesure?: number;
  /** Matériaux apportés, pas encore employés. */
  apporte: Contenu;
  priorite: Priorite;
  /** Où l'on travaille et où l'on dépose les matériaux. */
  x: number;
  y: number;
  /** Somme des heures × habileté, pour la qualité ; et heures comptées. */
  soin: number;
  heures: number;
  /** Une maison déjà bâtie que l'on agrandit ou change : on l'habite pendant les travaux. */
  transforme?: true;
  /** Pas auquel ce qu'on bâtissait a disparu du plan : abandonné après `DELAI_DEMOLITION`. */
  absent?: number;
  /** Amélioration : finition visée. */
  vers?: IdFinition;
}

/** Une lettre reçue. Son texte se compose à la lecture (`lettres`). */
export interface Lettre {
  id: string;
  genre: 'bon_terrain' | 'moisson' | 'maison';
  /** Mètres carrés offerts (`bon_terrain`), sinon 0. */
  surface: number;
  /** Pas auquel elle a été remise ; absent : en route. */
  recue?: number;
  lue?: true;
}

export type GenreTache = 'arracher_souche' | 'abattre' | 'enlever_rocher' | 'deplacer_rocher' | 'debroussailler' | 'glaner';
/** Priorité donnée par le joueur : 1 basse, 2 normale, 3 haute. */
export type Priorite = 1 | 2 | 3;

/** Une chose désignée par le joueur. */
export interface Tache {
  id: string;
  genre: GenreTache;
  priorite: Priorite;
  /** Sauvage ou objet planté visé. */
  sauvageId?: string;
  exterieurId?: string;
  /** Souche visée (`MarqueSol`). */
  marqueId?: string;
  x: number;
  y: number;
  /** Place que prend la chose visée, en mètres. */
  rayon: number;
  /** Réservée à cette personne : elle vient d'un ordre direct. */
  pour?: string;
  /** Où déplacer le rocher. */
  vers?: Vec;
  /** Heures de travail en tout, et déjà faites. */
  heures: number;
  fait: number;
  /** Ce que cela donnera. */
  produit: Contenu;
}

export type IdCulture = 'ble' | 'legumes';
export type PhaseParcelle = 'friche' | 'bechee' | 'pousse' | 'mure';
/** Un champ redevenu friche : moissonné, tué par le gel, ou laissé mûr trop longtemps. */
export type OrigineFriche = 'moisson' | 'gel' | 'perdue';
/** Un champ tracé, ou un potager posé (`exterieurId`, alors sans cases). */
export interface Parcelle {
  id: string;
  culture: IdCulture;
  priorite: Priorite;
  exterieurId?: string;
  /** Cases de 1 m, dans l'ordre où on les travaille. */
  cases: readonly Vec[];
  x: number;
  y: number;
  /** m² */
  surface: number;
  /** Bonté du sol pour cette culture, 1 : idéale. */
  sol: number;
  phase: PhaseParcelle;
  /** Pas auquel la phase a commencé. */
  depuis: number;
  /** Part du semis mangée par les oiseaux, 0..1 (1 : tout ce qu'ils peuvent en prendre, `OISEAUX.semis`). */
  pille?: number;
  /** Le joueur l'a demandé : semer même s'il est trop tard pour récolter avant le gel. */
  risque?: true;
  /** D'où vient cette friche. Absent : champ neuf. */
  origine?: OrigineFriche;
  /** Heures déjà faites du travail en cours (bêcher, semer, désherber, récolter). */
  fait: number;
  /** Graines apportées, pas encore semées. */
  graines: number;
  /** 0..1 : mûr à 1. */
  croissance: number;
  /** Mauvaises herbes, 0..1. */
  herbes: number;
  /** Part de la récolte gardée malgré les mauvaises herbes et les oiseaux, 0..1. */
  soin: number;
}

/** Arbre fruitier planté par le joueur. */
export interface Fruitier {
  /** Identifiant de l'objet d'extérieur. */
  id: string;
  /** Pas auquel la simulation l'a vu planté. */
  depuis: number;
  /** Dernière année de cueillette (0 : jamais). */
  cueilli: number;
  fait: number;
}

/** Marque laissée au sol par le travail. L'herbe recouvre la terre nue ; une souche reste jusqu'à ce qu'on l'arrache (décision du créateur). */
export interface MarqueSol {
  id: string;
  genre: 'souche' | 'terre_nue';
  x: number;
  y: number;
  rayon: number;
  depuis: number;
}

/** Un endroit où l'on a ramassé : il se regarnit tout seul après quelques jours (`REGARNIR`). */
export interface EndroitRamasse {
  id: string;
  ressource: IdRessource;
  /** L'arbre, le rocher ou le buisson au pied duquel on a ramassé. */
  sauvageId?: string;
  x: number;
  y: number;
  /** Ce qu'on y a pris. */
  pris: number;
  /** Pas de la dernière prise. */
  depuis: number;
}

/** Travaux dont le joueur règle l'importance d'un coup. */
export type GenreTravail = GenreTache | 'becher' | 'semer' | 'desherber' | 'recolter' | 'cueillir' | 'ranger' | 'garnir_feu' | 'apporter_graines' | 'apporter_materiaux' | 'batir' | 'poser' | 'fabriquer_outil';
/** Pourquoi une ressource est entrée ou sortie : rien ne se crée ni ne disparaît autrement. */
export type Cause = 'depart' | 'recolte' | 'fabrique' | 'rendu' | 'mange' | 'brule' | 'utilise' | 'use' | 'perdu';

/** Les derniers pas de quelqu'un dans la neige. */
export interface PisteGens {
  id: string;
  /** Identifiant de la personne. */
  qui: string;
  graine: number;
  /** Mètres déjà oubliés au début. */
  depart: number;
  points: readonly { x: number; y: number; pas: number }[];
}
/** Un trajet que l'on refait, d'un bout à l'autre ou en sens inverse. */
export interface TrajetFoule {
  id: string;
  chemin: readonly Vec[];
  passages: number;
  /** Dernier passage. */
  pas: number;
}

export interface Simulation {
  /**
   * Ce qui tourne, morceau par morceau (chapitre 3). Tant que ce champ est là, il n'y a ni besoins ni chantiers : tout ce qui est posé
   * existe aussitôt.
   *   `deplacements` : le personnage marche, rien d'autre (`placerJoueur`).
   *   `recolte` : il abat, ramasse, cultive et range dans les réserves (`commencerRecolte`).
   * Absent : tout tourne (`commencer`).
   */
  seulement?: 'deplacements' | 'recolte';
  /** Pas vécus depuis le début. */
  pas: number;
  personnes: readonly Personne[];
  stocks: readonly Stock[];
  /** Argent du joueur. */
  pieces: number;
  taches: readonly Tache[];
  /** Avis des babillards. Absent tant que personne n'en affiche. */
  avis?: readonly Avis[];
  /** Personne de confiance qui tient chaque babillard, par identifiant d'objet ; sans elle, c'est le personnage du joueur. */
  intendants?: Readonly<Record<string, string>>;
  parcelles: readonly Parcelle[];
  fruitiers: readonly Fruitier[];
  marques: readonly MarqueSol[];
  /** Importance de chaque sorte de travail : 0 jamais, 1 basse, 2 normale (par défaut), 3 haute. */
  importances: Readonly<Partial<Record<GenreTravail, 0 | Priorite>>>;
  /** Ce qu'on n'a pas su atteindre à pied, et le pas auquel on réessaiera. */
  inaccessibles: Readonly<Record<string, number>>;
  /** Jusqu'à ce pas, ni la faim ni le froid n'affaiblissent : on arrive d'un palier sans besoins, peut-être sans abri. */
  grace?: number;
  /** Pourquoi, pour chacun. */
  motifs?: Readonly<Record<string, Motif>>;
  /** Absent : nulle part. */
  ramasses?: readonly EndroitRamasse[];
  pistes?: readonly PisteGens[];
  trajets?: readonly TrajetFoule[];
  /** Objets d'extérieur (arbres plantés) enlevés par le travail : « annuler » ne les ramène pas. */
  enleves: readonly string[];
  bilan: Readonly<Record<Cause, Contenu>>;
  /** Meubles, objets et tracés qui existent pour de bon. Absent : partie d'avant les chantiers, tout existe. */
  faits?: readonly Fait[];
  batis?: readonly BatiMaison[];
  chantiers: readonly Chantier[];
  /** Outils de fortune, en bois, parmi les outils ; et heures d'usage de l'outil entamé de chaque sorte. */
  outillage: { fortune: number; usureFer: number; usureFortune: number; /** Heures déjà passées à tailler le prochain outil de bois. */ taille: number };
  lettres: readonly Lettre[];
  /** Mètres carrés que les bons de terrain donnent encore. */
  terrainOffert: number;
  /** Compteur des identifiants de la simulation. */
  numero: number;
}
