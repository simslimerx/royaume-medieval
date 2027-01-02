import type { ChoixCases } from './cases';
import type { EtatTriche } from './triche-etat';
import type { EtatDemeures } from './demeures-etat';
import type { IdFinition } from '../donnees/finitions';
import type { Metal } from '../donnees/legendes';
import type { IdMetier } from '../donnees/metiers';
import type { IdRessource } from '../donnees/ressources';
import type { Masque, MeublePose } from '../jeu/contrat';
import type { PlanMaison } from '../modele/plan';
import type { Vec } from '../rendu/contrat';
import type { Motif } from './chemin';
import type { Terrassement } from './terrassement-etat';
import type { EtatPeche, EtatUsure } from './contrat-nature';
export type * from './contrat-nature';
import type { Cuisine } from './cuisine-etat';
import type { EtatOutils } from './outils-etat';
import type { EtatLecons } from './lecons';
import type { EtatRichesse } from './richesse-etat';
import type { EtatSoif } from './soif-etat';
import type { EtatFours } from './fours-etat';
import type { EtatChasse } from './chasse-etat';
import type { EtatElevage } from './elevage-etat';
import type { EtatPrets } from './prets-etat';
import type { EtatFamilles } from './familles-etat';
import type { EtatLignee, Vie } from './lignee-etat';
import type { AEchelle, EtatEtages } from './etages-etat';
import type { EtatSentiers } from './sentiers-etat';
import type { Entrepot, LieuEntrepot } from './entrepots-etat';
import type { EtatLieux } from './noms-lieux-etat';
import type { EtatMeteo } from './meteo-etat';
import type { EtatRoles } from './roles-etat';
import type { EtatTreilles } from './treilles-etat';
import type { EtatVin } from './vin-etat';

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
  /** Seulement avec `Simulation.soif`. Absent : 0. */
  soif?: number;
}
export type Besoin = keyof Besoins;

export type GenreActivite = 'oisif' | 'travailler' | 'porter' | 'manger' | 'dormir' | 'se_chauffer' | 'souffler' | 'se_deplacer' | 'vaquer' | 'conduire' | 'boire' | 's_abriter' | 'se_laver' | 'se_frayer' | 'veiller' | 'garnir';
/** Mener la charrette quelque part, la charger des tas d'un endroit, ou la décharger. Seulement sur ordre du joueur. */
export type Conduite = 'conduire' | 'charger' | 'decharger';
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
  /** Pour `manger` : le siège où il va s'asseoir, ou s'est assis, devant une table (`roles.ts`). */
  siege?: string;
  /** Pour `veiller` : ce qu'il apporte à `vers`, quelqu'un qui garde le lit. */
  soin?: 'manger' | 'boire';
  /** Pour `se_frayer` : par où il sort, et où il arrive dehors (`evasion.ts`). */
  par?: 'fenetre' | 'mur' | 'haie';
  sortie?: Vec;
  /** Heures qui restent à cette occupation, si elle a une durée. */
  reste?: number;
  /** Oisif parce qu'on l'a envoyé là : il y reste un moment (`reste`) avant de reprendre ses ordres. */
  halte?: true;
  /** On a déjà dit, pour ce trajet, que la glace ne portait pas. */
  dit?: true;
  /** Arrêts déjà faits en chemin, pendant ce voyage (`ramassage.ts`). */
  arrets?: number;
  /** Pris au passage, à l'aller : ce qu'il va chercher ensuite, et qui a décidé du voyage. */
  puis?: { de: string; ressource: IdRessource };
  /** Ordre auquel cette occupation obéit. */
  ordre?: string;
  /** Pour `conduire` : ce que l'on fait de la charrette. */
  quoi?: Conduite;
  /** La bête qu'il prend pour cela, et comment ; `quai` : où elle s'arrête quand la réserve est dans la maison, et mètres qui restent à bras. `non` : à pied, c'est décidé. */
  attele?: { bete: string; avec: Mene['avec']; charrette?: string; brouette?: string; quai?: { x: number; y: number; portee: number; reste: number } } | 'non';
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
  /** « Tout de suite » : même un champ qui presse attend. */
  presse?: true;
  genre: 'aller' | 'travailler' | 'porter' | 'manger' | 'dormir' | 'prevenir';
  /** `aller` ; avec `quoi` : où mener la charrette, charger, ou poser à terre. */
  lieu?: Vec;
  /** Un ordre pour la charrette (`travailler`, `cle` : « x:… »), avec `lieu` ou `vers`. */
  quoi?: Conduite;
  charrette?: string;
  /** `travailler` : le travail visé, et la phase du champ au moment de l'ordre (il s'arrête quand elle est passée). */
  cle?: string;
  phase?: PhaseParcelle;
  /** `travailler` au fumoir ou au séchoir : pour ce que le joueur y a commandé, et pas au-delà. */
  commande?: true;
  /** `porter` : ressource, tas ou réserve de départ, réserve d'arrivée (absente : la plus proche). */
  ressource?: IdRessource;
  de?: string;
  vers?: string;
  /** `prevenir` : la personne à qui aller dire les ordres qui l'attendent. */
  personneId?: string;
  /** `prevenir` un journalier : l'engager dès qu'on est près de lui, à ce salaire. */
  embauche?: { salaire: number };
  /** `manger`, `dormir` : c'est commencé. */
  entame?: true;
  /** Vers un ouvrage lointain : il est déjà passé prendre des vivres. */
  vivres?: true;
  /** Son outil est pris, ou il n'y en a plus : pas depuis lequel cet ordre attend. Il reste dans la file, et la personne fait autre chose (`outils-attente.ts`). */
  attend?: number;
}

/** Une zone peinte sur la terre du joueur (`zones.ts`) : commune, à une personne, à louer ou à vendre. `cases` : des rangées [y, début, fin…], comme `ZoneDeTravail`. */
export interface Terre { id: string; sorte: 'commune' | 'personnelle' | 'louer' | 'vendre'; cases: readonly (readonly number[])[]; a?: string; prix?: number; famille?: string; leurMaison?: true }
/** Ce qu'un employé parti avait à faire chaque jour. */
export interface ListeLaissee { id: string; nom: string; consignes: readonly Consigne[]; /** Pas de son départ. */ depuis: number }
/**
 * Où un travail se fait : un rond, ou, peinte au doigt, les cases de `cases` (`zone-peinte.ts`) ; le rond est alors celui qui les contient toutes.
 * Une rangée par ligne : [y, début, fin, début, fin…], fins exclues, du haut vers le bas.
 */
export interface ZoneDeTravail { x: number; y: number; rayon: number; cases?: readonly (readonly number[])[] }
/**
 * Un ordre permanent : un travail à faire chaque jour jusqu'à nouvel ordre. La liste d'une personne se suit dans l'ordre :
 * le premier qui a quelque chose à faire.
 */
export interface Consigne {
  /** Sortes de travaux visées. */
  travaux: readonly GenreTravail[];
  /** Seulement dans ce rond. Pour les arbres, rochers et buissons, on y choisit soi-même ce qui n'est pas encore désigné. */
  zone?: ZoneDeTravail;
  /** Seulement ce champ. */
  parcelleId?: string;
  /** Seulement ce dépôt, pour `approvisionner` : on le remplit à ses quantités à garder ; un dépôt de transit, on le vide. */
  depot?: LieuEntrepot;
}

/**
 * Une feuille d'un babillard. Le travail se décrit comme un ordre permanent. À l'étape 4, les familles indépendantes y liront les offres payées.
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
  /** On cherche quelqu'un de ce métier : ce n'est pas un travail à prendre (`travail` est vide). Le prochain journalier en est ; l'avis s'en va quand il est engagé. */
  cherche?: IdMetier;
  /** Bras voulus, et personnes qui s'en chargent déjà. */
  bras: number;
  pris: readonly string[];
  /** Quelqu'un l'a déjà pris : une fois le travail fait, la feuille s'en va. */
  entame?: true;
  /** Pièces par jour proposées. */
  salaire?: number;
}

/** De quoi se plaint un ouvrier. Sans remède, il s'en va (`CONTRAT.depart`). */
export interface Plainte {
  raison: 'impaye' | 'faim' | 'froid' | 'sans_toit' | 'epuise';
  depuis: number;
}
export interface ContratOuvrier {
  /** Pièces par jour ; 0 : nourri et logé. */
  salaire: number;
  /** Pas jusqu'auquel il est payé. */
  payeJusqua: number;
  /** Pas de l'embauche, et de sa dernière nuit à l'abri. */
  depuis: number;
  abrite: number;
  plainte?: Plainte;
}
export interface Etal {
  etape: 'aller' | 'tenir' | 'repartir';
  sortie: Vec;
  depuis: number;
  /** Centre de sa halte. Absent : pas de place libre, il se tient debout près du joueur. */
  halte?: Vec;
  /** Sa charrette ne tenait nulle part : il n'a que sa toile. */
  reduite?: true;
  /** Pièces qui lui restent. */
  bourse: number;
  /** Ce qu'il a rendu de sa dette en arrivant, à ce passage. */
  rendu?: number;
  /** Ce qu'il a encore à vendre, et ce qu'il a acheté à ce passage. */
  coffre: Contenu;
  achetes: Contenu;
  /** Meubles qu'il propose. */
  meubles?: readonly MeubleEtal[];
}
export interface Venue {
  etape: 'aller' | 'attendre' | 'repartir';
  /** Par où il est venu, et où il repart. */
  sortie: Vec;
  depuis: number;
  /** Où il attend. */
  attente?: Vec;
  /** Pourquoi il s'en va, en une phrase. */
  motif?: string;
}

/** Le rôle tenu dans un ouvrage à plusieurs (`donnees/postes.ts`). */
export interface PosteTenu {
  /** Travail et étape où il vaut. */
  cle: string;
  role: string;
  /** Allées et venues déjà faites (`navette`). */
  tour?: number;
}
export type EspeceBete = 'ane' | 'cheval';
export interface Mene {
  /** Vide : il n'y en a pas, il pousse une brouette. */
  bete: string;
  avec: 'bat' | 'charrette' | 'araire' | 'selle' | 'brouette';
  /** Laquelle il mène. */
  charrette?: string;
  /** Celle qu'il pousse. */
  brouette?: string;
  /** Minutes qui restent pour monter en selle, ou pour mettre pied à terre (`descend`). */
  geste?: number;
  descend?: true;
  /** En plein trajet à cheval, il traverse un bois ou un gué à pied, le cheval à la longe ; il remontera (`avec` : « bat »). */
  longe?: true;
  /** Le chemin qu'il suit en selle traverse un bois : il y mettra pied à terre. */
  bois?: true;
}
/** L'âne de la caravane, ou un cheval. */
export interface Bete {
  id: string;
  espece: EspeceBete;
  nom: string;
  x: number;
  y: number;
  angle: number;
  /** 0..1, 1 au pire. */
  faim: number;
  fatigue: number;
  /** Sa forme, 0..1, 1 au mieux. */
  etat: number;
  /** Où elle rentre ; `choisi` : c'est le joueur qui l'a dit. */
  piquet: { x: number; y: number };
  choisi?: true;
  /** Celui qui la mène, ou qui vient la chercher. */
  meneur?: string | undefined;
  /** Lâchée sur un tas, un champ, un chantier : elle marche jusqu'au sol libre d'à côté, par là. */
  va?: readonly { x: number; y: number }[] | undefined;
  /** On a demandé qu'elle rentre à son piquet. */
  demande?: true | undefined;
  /** Malade : heures de soins déjà reçues (un abri, à manger). Elle ne travaille plus avant d'être guérie, ou le printemps. */
  malade?: number;
}
/** Une charrette, là où elle est : elle suit la bête, puis reste où on la laisse. */
export interface Charrette { readonly id: string; readonly x: number; readonly y: number; readonly angle: number }
export interface Attelage {
  readonly betes: readonly Bete[];
  /** Autant qu'on veut. La première (`CHARIOT`) est celle de la caravane. */
  readonly charrettes: readonly Charrette[];
  readonly araire?: { readonly x: number; readonly y: number; readonly angle: number };
  /** Les brouettes, là où on les a laissées. Absent : aucune. */
  readonly brouettes?: readonly Charrette[];
  /** Quelqu'un a reçu une bête ou une charrette (`Personne.confie`). Absent : inutile de chercher qui. */
  readonly confie?: true;
  /** Ce que l'on fabrique, et heures faites. */
  readonly ouvrage?: { readonly quoi: 'araire' | 'charrette' | 'brouette'; readonly fait: number } | undefined;
  /** Faux : les bêtes restent à leur piquet. */
  readonly seul?: boolean;
}
/** Quelqu'un en hauteur. */
export interface Perche {
  ou: 'echelle' | 'toit' | 'echafaudage';
  /** Où il s'arrête une fois monté. */
  but: 'echelle' | 'toit' | 'echafaudage';
  x: number;
  y: number;
  /** Part de l'échelle gravie, 0..1. */
  t: number;
  /** Hauteur de l'endroit où il travaille (m). */
  h: number;
  pied: Vec;
  tete: Vec;
  /** Où il va là-haut ; null : il redescend. */
  vers: Vec | null;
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
  refus?: { phrase: string; pas: number; /** L'ordre qui attend son outil : le refus s'efface dès qu'il s'y met. */ ordre?: string };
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
  /** L'endroit où le joueur l'envoyait quand un besoin l'a arrêté (au pas `depuis`) : il y repart ensuite de lui-même (`voyage.ts`). */
  voyage?: { x: number; y: number; etage?: number; depuis: number; /** On a déjà dit, pour ce trajet, que la glace ne portait pas. */ dit?: true; /** Il passe d'abord prendre des vivres à la réserve. */ vivres?: true; /** Parti sans que son chemin soit trouvé : ce qui l'attend au bout reste à dire. */ neuf?: true };
  /** Le cheval qui l'attend pendant qu'il mange, boit ou dort en chemin (`voyage.ts`). */
  cheval?: string;
  /** Il porte des vivres de route : loin de toute réserve, il les garde sur lui. */
  vivres?: true;
  /** À bout, il garde le lit depuis ce pas (`A_BOUT`). */
  alite?: number;
  /** Enfermé là, il en est sorti (`evasion.ts`) : on le dit tant que l'endroit n'a pas d'issue. */
  sorti?: { x: number; y: number; par: 'fenetre' | 'mur' | 'haie' };
  /** Son chemin enjambe une clôture basse, faute de mieux. */
  enjambe?: true;
  /** Ce qu'il fait parmi ceux du même ouvrage. */
  poste?: PosteTenu;
  /** Il est monté : `x`, `y` restent au pied de l'échelle, le voici là-haut. */
  perche?: Perche;
  /** La bête qu'il mène ou qu'il monte. */
  mene?: Mene;
  /** La bête et la charrette que le joueur lui a confiées (`confier`). Ne compte que pour un transporteur ou un charretier à sa solde. */
  confie?: { readonly bete: string; readonly charrette?: string };
  /** Le cheval vers lequel il marche, pour le monter. */
  monture?: string;
  /** Minutes passées à attendre son tour devant une porte. */
  file?: number;
  /** Minutes passées sans avancer, en route pour son ouvrage. */
  plante?: number;
  /** Mètres parcourus (repart de zéro tous les mille) : pour que les jambes suivent le sol. */
  metres?: number;
  /** À la solde du joueur. */
  contrat?: ContratOuvrier;
  /** Ses heures debout des derniers jours, et celles où il ne faisait rien (`temps-perdu.ts`). */
  eveil?: { heures: number; rien: number };
  /** Journalier : il arrive, attend qu'on lui parle, ou s'en va. */
  venue?: Venue;
  /** Le marchand ambulant : il arrive, tient son étal, ou s'en va. */
  etal?: Etal;
  /** Son lit ou sa hutte : on y revient chaque soir, et les autres le lui laissent. */
  lit?: string;
  /** Le lit que le joueur lui a donné, fini ou en chantier : gardé pour lui même vide, et il y dort dès qu'il est en place. Absent : le premier libre, puis toujours le même (`lit`). */
  litReserve?: string;
  /** De passage : le messager du seigneur. `etape` : vers le joueur (ou il l'attend), face à lui, puis il repart au bord du pays. */
  visite?: { lettreId: string; etape: 'aller' | 'remettre' | 'repartir'; sortie: Vec; depuis: number };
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
  /** 1 : en pleine forme ; `A_BOUT.plancher` : à bout, il garde le lit. Jamais moins, et personne ne meurt d'un manque. */
  sante: number;
  activite: Activite;
  /** Points qui restent à parcourir. */
  chemin: readonly Vec[];
  /** −1 à −5 sous la montagne. Absent : à la surface, ou à −1 si sa case y est creusée. */
  etage?: number;
  /** Le niveau de la maison où il est (`modele/etages-maison.ts`) : en haut, ou au sous-sol. Absent : en bas, ou dehors. Rien à voir avec `etage`. */
  auNiveau?: number;
  /** Sa place « Lumière » : la lanterne ou la torche, toujours inscrite dans `ranges`, qui s'allume quand il descend (`lanternes.ts`). */
  lumiere?: string;
  /** Les bougies qu'il a sur lui pour sa lanterne, sans celle qui brûle : cinq au plus (`bougies.ts`). */
  bougies?: number;
  /** Elle est allumée en ce moment : au sous-sol, ou dehors la nuit. */
  eclaire?: true;
  /** « Au sous-sol seulement » : elle reste éteinte dehors, la nuit. Choisi par le joueur, ou par ses gens quand ils l'ont prise seuls. */
  lumiereEnBas?: true;
  /** Sous terre, sans aucune lumière : il va lentement. */
  noir?: true;
  /** Entre deux étages. */
  echelle?: AEchelle;
  /** Heures d'ouvrage par métier (`Simulation.metiersNouveaux`) : la plus longue fait sa spécialité. */
  heures?: Readonly<Partial<Record<IdMetier, number>>>;
  /** Chapitre 5, partie B : naissance, visage, ce qu'il apprend (`lignee-etat.ts`). Absent tant que le joueur n'a pas fondé de famille. */
  vie?: Vie;
  /** Le métier dont il porte le tablier : celui de son dernier vrai ouvrage. Absent : sa vocation. */
  tenue?: IdMetier;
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
  /** Place de ce sac, en unités de vivres et de graines. Absent : 40, comme dans les parties d'avant. */
  place?: number;
  /** Le chargement de cette charrette dételée : il l'attend dessus, bâché. Attelée, il est dans `porte` de celui qui la mène. */
  charrette?: string;
  /** −2 à −5. Absent : à la surface, ou au premier étage de la mine. */
  etage?: number;
  /** Un tas posé à l'étage ou au sous-sol d'une maison. Absent : en bas, ou dehors. La réserve d'un meuble suit le niveau de son meuble. */
  auNiveau?: number;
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
  /** Un arbre : l'instant où il a été mis en terre, en minutes du calendrier (`src/modele/croissance.ts`). Absent : adulte. */
  plante?: number;
  /** Payé au prix d'aujourd'hui. Absent, pour ce dont le prix a changé : à l'ancien (`ANCIENS_PRIX`). */
  tarif?: 2;
  /** Le joueur l'a enlevé à ce pas ; il a quelques heures pour changer d'avis (`DELAI_DEMOLITION`). */
  enTrop?: number;
  /** Un meuble qui sort de la réserve, tel qu'il y était : enlevé ou annulé, il y retourne au lieu d'être démoli. */
  sorti?: Pick<MeubleRange, 'modele' | 'graine' | 'teinte' | 'l' | 'h' | 'richesse'>;
}
/** Ce qui est bâti d'une maison, en quantités : « murs/mur/bois » → mètres. Le reste du plan est à faire. */
export interface BatiMaison {
  id: string;
  /** Pièces de la maison : elles gardent leur identifiant quand des maisons se réunissent ou se coupent. */
  pieces: readonly string[];
  x: number;
  y: number;
  /** Où étaient ses coins : déplacée d'un bloc, elle est à rebâtir. */
  reperes?: Readonly<Record<string, Vec>>;
  /** La maison telle qu'elle était finie pour la dernière fois : pendant qu'on l'agrandit, c'est elle qui tient debout (`agrandir.ts`). Absent : jamais finie. */
  debout?: PlanMaison;
  /** L'ancienne place de cette maison, déplacée depuis, en attendant qu'on la démolisse. */
  de?: string;
  /**
   * Des pièces ôtées d'une maison (`pieces`) : les coins de leur contour, dans le monde (`pieces-otees.ts`). `debout` est alors la maison d'avant : ce qui
   * revient à sa place retrouve ce qui en était bâti ; le reste sera démoli.
   */
  ote?: readonly Vec[];
  postes: Readonly<Record<string, number>>;
  /** Part des postes bâtie quand c'était gratuit : démolie, elle ne rend rien. */
  offerts?: Readonly<Record<string, number>>;
  /** Pas depuis lequel il y a plus de bâti que le plan n'en veut. */
  enTrop?: number;
}
/**
 * Un morceau bâti de mur libre, de clôture, de portail, de porte d'enclos ou de pont, là où il est vraiment (mètres, dans le monde). Il ne dépend
 * d'aucun identifiant : couper, prolonger ou réunir des murs n'y change rien. `cle` dit ce que c'est (voir `troncons.ts`) : « mur/plein/pierre »,
 * « trace/palissade », « portail/lattes », « porte/portillon_lattes », « pont/bois/2 », « tablier/gravier/2 ».
 */
export interface Bout {
  cle: string;
  a: Vec;
  b: Vec;
  /** Bâti quand c'était gratuit : démoli, il ne rend rien. */
  offert?: true;
  /** Pas depuis lequel le plan n'en veut plus. */
  enTrop?: number;
  /** Haie : pas auquel elle a été plantée, tant qu'elle n'a pas fini de pousser. Elle n'arrête encore personne. Vigne : début de l'année (`vigne.ts`) où ce bout a été planté, tant qu'il ne donne rien. */
  plante?: number;
}
/** Tout le sol d'un même matériau réellement posé dehors, en cases de `COTE_DALLE`. */
export interface SolBati {
  /** Le matériau. */
  id: string;
  cases: Masque;
  /** Cases posées quand c'était gratuit. */
  offerts?: Masque;
  enTrop?: number;
}
export type FormeRoche = 'carriere' | 'galerie' | 'salle';
/** Un ouvrage pour le four à soufflets. */
export type OuvrageLegende = { genre: 'four' } | { genre: 'fondre' | 'outil'; metal: Metal } | { genre: 'finition'; metal: Metal; meubleId: string } | { genre: 'objet'; objet: string };
export interface CommandeLegende {
  id: string;
  quoi: OuvrageLegende;
  /** Heures déjà faites. Dès la première, la matière est au feu : elle ne se reprend plus. */
  fait: number;
}
/** Une case de montagne ouverte. */
export interface CaseCreusee {
  x: number;
  y: number;
  forme: FormeRoche;
  depuis: number;
  /** −2 à −5. Absent : −1. La même case peut être creusée à plusieurs étages. */
  etage?: number;
}
/** Ce qu'on a demandé de creuser. Son chantier porte le même identifiant. */
export interface ProjetRoche {
  id: string;
  forme: FormeRoche;
  /** Dans l'ordre où on les ouvre : chacune touche une case ouverte. */
  cases: readonly { x: number; y: number }[];
  /** La première case d'une demeure neuve comprend sa porte. */
  porte?: true;
  /** −2 à −5. Absent : −1. */
  etage?: number;
  /** Non pas une galerie, mais un puits et son échelle, à percer dans le plancher de cet étage : une seule case, déjà creusée. */
  puits?: true;
}
/** Pièces toutes faites de la caravane : mètres de mur, mètres carrés de plancher et de toit, porte, fenêtres, lit. */
export interface Pieces {
  mur: number;
  plancher: number;
  toit: number;
  porte: number;
  fenetre: number;
  lit: number;
}
/** Ce qu'une maison doit à la caravane. */
export interface MaisonMontee {
  id: string;
  /** Ses salles : les pièces les suivent quand des maisons se réunissent ou se coupent. */
  salles: readonly string[];
  pris: Readonly<Partial<Record<Exclude<keyof Pieces, 'lit'>, number>>>;
  /** Déjà monté, par poste (« murs/mur/bois »). */
  montes: Readonly<Record<string, number>>;
}
export interface Caravane {
  /** Son objet posé, que le joueur peut pousser plus loin ou enlever. */
  objetId: string;
  /** Où elle est, ou était. */
  x: number;
  y: number;
  lot: Pieces;
  maisons: readonly MaisonMontee[];
  /** Lits qui en viennent. */
  lits: readonly string[];
}
/** Un meuble rangé sous un toit : il a quitté le plan, mais il existe toujours. */
export interface MeubleRange {
  /** Le même identifiant que lorsqu'il était posé. */
  id: string;
  type: string;
  modele: number;
  graine: number;
  teinte?: string;
  /** Taille libre (tapis). */
  l?: number;
  h?: number;
  finition: IdFinition;
  qualite: number;
  offert?: true;
  /** Maison qui le garde, sous son toit. */
  maisonId: string;
  /** Pas auquel on l'a rangé, et sa place d'avant : « annuler » dans la foulée l'y remet sans travail. */
  depuis: number;
  avant?: { x: number; y: number; angle: number };
  /** Il a déjà été sorti, puis il est revenu (`Fait.sorti`). */
  revenu?: true;
  /** Sa richesse (`MeublePose.richesse`). Absent : simple. */
  richesse?: number;
}
/** Un meuble sur la charrette du marchand. */
export interface MeubleEtal {
  id: string;
  type: string;
  modele: number;
  graine: number;
  finition: IdFinition;
  qualite: number;
  /** Ce qu'il en demande. */
  prix: number;
  teinte?: string;
  l?: number;
  h?: number;
}
/** Un ouvrage en cours. Il porte l'identifiant de la maison, du meuble, de l'objet ou du tracé. */
export interface Chantier {
  id: string;
  /** Au mètre ou au mètre carré : `mur` (« <maison ou enceinte>/murs »), `trace`, `pont`, et `sol` (« sol/<matériau>/<x>/<y> », sa case de départ). `fait` compte alors les heures du seul morceau en cours. */
  genre: 'maison' | 'meuble' | 'exterieur' | 'trace' | 'amelioration' | 'mur' | 'pont' | 'sol' | 'roche';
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
  /** Comme `Fait.tarif`. */
  tarif?: 2;
  /** Pas auquel ce qu'on bâtissait a disparu du plan : abandonné après `DELAI_DEMOLITION`. */
  absent?: number;
  /** Amélioration : finition visée. Absente : c'est le palier suivant d'un rangement à cases, et `type` dit lequel (`PALIERS`). */
  vers?: IdFinition;
}

/** Une lettre reçue. Son texte se compose à la lecture (`lettres`). */
export interface Lettre {
  id: string;
  genre: 'bon_terrain' | 'moisson' | 'maison' | 'rang';
  /** Le rang proposé (`rang`), 2 à 6. */
  rang?: number;
  /** Mètres carrés offerts (`bon_terrain`), sinon 0. */
  surface: number;
  /** Pas auquel elle a été remise ; absent : en route. */
  recue?: number;
  lue?: true;
}

export type GenreTache = 'arracher_souche' | 'abattre' | 'enlever_rocher' | 'deplacer_rocher' | 'debroussailler' | 'glaner' | 'prospecter' | 'pecher' | 'poser_collet' | 'relever_collet' | 'reparer';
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
  /** Pêche, collets, réparations (`nature.ts`) : le coin de berge, le collet, ou ce qu'on répare (« toit:<maison> », « cloture:<tracé> », « degat:<id> »). */
  objetId?: string;
  /** Réparation : ce qu'il faut en tout, et charges déjà prises à la réserve. */
  besoin?: Contenu;
  voyages?: number;
}

/** L'eau d'un arbre planté qui grandit encore (`arbres-eau.ts`). */
export interface JeuneEau {
  id: string;
  /** Sa terre est humide jusqu'à cet instant, en minutes du calendrier ; ensuite, il a soif. */
  mouille: number;
  /** Minutes de croissance perdues par la soif, comptées la dernière fois qu'il a eu de l'eau. */
  retard: number;
  /** L'année (0 : la première) où il est resté trop longtemps assoiffé pour porter des fruits. */
  sec?: number;
}
/** Un arbre tombé, que l'on débite ou que l'on a laissé là (`entames.ts`). */
export interface ArbreEntame {
  /** L'arbre, sauvage ou planté. */
  id: string;
  /** Heures de travail en tout, et déjà faites. */
  heures: number;
  fait: number;
  /** Bûches en tout, et déjà données. */
  bois: number;
  donne: number;
  /** Un arbre planté qui grandissait encore : l'instant où il est tombé, en minutes du calendrier. Il ne grandit plus. */
  tombe?: number;
}

/** Le blé et les légumes de toujours ; les autres avec `activerCultures`. Fiches : `donnees/cultures.ts`. */
export type IdCulture = 'ble' | 'legumes' | 'raves' | 'choux' | 'pois' | 'oignons' | 'seigle' | 'orge' | 'avoine' | 'herbes' | 'lin' | 'riz';
export type PhaseParcelle = 'friche' | 'bechee' | 'pousse' | 'mure';
/** Un champ redevenu friche : moissonné, tué par le gel, ou laissé mûr trop longtemps. */
export type OrigineFriche = 'moisson' | 'gel' | 'perdue';
/** Un champ tracé, ou un potager posé (`exterieurId`, alors sans cases). */
export interface Parcelle {
  id: string;
  culture: IdCulture;
  priorite: Priorite;
  exterieurId?: string;
  /** Cases de 1 m, dans l'ordre où on les travaille. D'un seul tenant (`lots.ts`), sauf des miettes. */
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
  /** Cases couvertes par un chemin, un objet ou une maison : elles reviennent si on les dégage. */
  cachees?: readonly Vec[];
  /** De la terre l'a relié à un voisin de même semence, qui n'en est pas au même point : ils se réuniront dès que ce sera le cas (`lots.ts`). */
  aReunir?: true;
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
  /** Période sèche : 0..1, il jaunit. Absent : il a assez d'eau. */
  soif?: number;
  /** Pas jusqu'auquel la terre reste humide après un arrosage. */
  arrose?: number;
  /** Part du champ ouverte à l'araire : la récolte suivante en est plus généreuse. */
  araire?: number;
  /** Ce qu'on y a récolté la fois d'avant : alterner donne un peu plus. */
  avant?: IdCulture;
  /** Le joueur veut qu'on y mette du fumier avant chaque récolte ; heures déjà faites ; et c'est fait : la récolte suivante en est plus généreuse. */
  fumer?: true;
  epandu?: number;
  fume?: true;
  /** Mûr : on récolte d'abord, puis c'est cela qu'on y sèmera. */
  ensuite?: IdCulture;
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
  /** L'arbre qui était là, pour « Replanter ». Absent : on ne l'a pas noté. */
  arbre?: string;
  /** Heures déjà passées à y replanter. */
  fait?: number;
  /** On a remis un arbre pour celui-là. */
  replante?: true;
}

/** Un endroit où l'on a ramassé : il se regarnit tout seul après quelques jours (`REGARNIR`). */
export interface EndroitRamasse {
  id: string;
  ressource: IdRessource;
  /** L'arbre, le rocher ou le buisson au pied duquel on a ramassé. */
  sauvageId?: string;
  /** Le même, posé par le joueur. */
  exterieurId?: string;
  x: number;
  y: number;
  /** Ce qu'on y a pris. */
  pris: number;
  /** Pas de la dernière prise. */
  depuis: number;
}

/** Travaux dont le joueur règle l'importance d'un coup. */
export type GenreTravail = 'soigner' | GenreTache | 'creuser_terre' | 'remblayer' | 'becher' | 'semer' | 'desherber' | 'recolter' | 'cueillir' | 'creuser' | 'tailler' | 'forger' | 'scier' | 'ranger' | 'garnir_feu' | 'apporter_graines' | 'apporter_materiaux' | 'batir' | 'poser' | 'fabriquer_outil' | 'forger_outil' | 'entretenir_outil' | 'apprendre' | 'afficher' | 'lire_avis' | 'cuisiner' | 'arroser' | 'conserver'
  // Premier lot du chapitre 4 : remplir la cruche ou l'outre ; frapper un filon ; mener une fournée ; faire effondrer une mine ; dégrossir les pierres brutes.
  | 'puiser' | 'extraire' | 'fondre' | 'effondrer' | 'trier'
  // Chapitre 5 : le foin. Donner le grain et ramasser les œufs se comptent avec `soigner`.
  | 'faucher_foin' | 'botteler' | 'tondre' | 'boucherie' | 'fumer_champ'
  // Ses ateliers : la cuve, le rouet, l'égouttoir, le moule à chandelles ; et les ruches.
  | 'ouvrager' | 'recolter_ruche'
  // La chasse (`chasse.ts`) : une partie, l'équipement que l'on fait, le chien que l'on dresse.
  | 'chasser' | 'equiper' | 'dresser'
  // Les transporteurs : regarnir un entrepôt.
  | 'approvisionner'
  | 'replanter'
  // La météo : couvrir un champ de paille avant une gelée.
  | 'pailler'
  // La vigne : la taille de l'hiver, la vendange de l'automne.
  | 'tailler_vigne' | 'vendanger';
/** Pourquoi une ressource est entrée ou sortie : rien ne se crée ni ne disparaît autrement. */
export type Cause = 'depart' | 'recolte' | 'fabrique' | 'rendu' | 'mange' | 'brule' | 'utilise' | 'use' | 'perdu' | 'vendu' | 'achete';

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
  /** Jour du dernier passage du marchand. */
  marche?: number;
  /** Ce que le marchand doit au joueur, pour un meuble payé en plusieurs fois, et ce qu'il en rend à chaque passage. Absent : rien. Une seule dette à la fois. */
  marchandDoit?: { readonly reste: number; readonly part: number };
  /** RÉGLAGE (`activerVisiteurs`). Présent : des journaliers cherchent du travail, le marchand passe, on affiche des avis au babillard. Absent : seul le messager du seigneur entre dans le pays. */
  visiteurs?: true;
  /** Journaliers déjà venus, et pas de la dernière arrivée. */
  venus?: { nombre: number; pas: number; /** Repartis sans avoir été engagés, d'affilée. */ refus?: number };
  /** Personne de confiance qui tient chaque babillard, par identifiant d'objet ; sans elle, c'est le personnage du joueur. */
  intendants?: Readonly<Record<string, string>>;
  parcelles: readonly Parcelle[];
  fruitiers: readonly Fruitier[];
  marques: readonly MarqueSol[];
  /** Importance de chaque sorte de travail : 0 jamais, 1 basse, 2 normale (par défaut), 3 haute. */
  importances: Readonly<Partial<Record<GenreTravail, 0 | Priorite>>>;
  /** Ce qu'on n'a pas su atteindre à pied, et le pas auquel on réessaiera. */
  inaccessibles: Readonly<Record<string, number>>;
  /** Un premier champ a été moissonné jusqu'au bout : le seigneur l'apprendra. */
  moissonne?: true;
  /** Jusqu'à ce pas, ni la faim ni le froid n'affaiblissent : on arrive d'un palier sans besoins, peut-être sans abri. */
  grace?: number;
  /** Pourquoi, pour chacun. */
  motifs?: Readonly<Record<string, Motif>>;
  /** Le dernier tas remis à portée parce qu'un mur l'avait pris : on le dit une demi-journée. */
  tasDegage?: { readonly pas: number; readonly x: number; readonly y: number };
  /** Pour chaque chantier : où il en est, et depuis quand (pas) il en est là. */
  avancees?: Readonly<Record<string, { readonly ou: string; readonly pas: number }>>;
  /** Absent : nulle part. */
  ramasses?: readonly EndroitRamasse[];
  /** Arbres tombés mais pas encore débités : ce qu'ils ont déjà donné. Absent : aucun. */
  entames?: readonly ArbreEntame[];
  /** L'eau des arbres plantés qui grandissent. Absent : aucun, ou ni cultures ni météo ; personne n'a soif. */
  jeunes?: readonly JeuneEau[];
  pistes?: readonly PisteGens[];
  trajets?: readonly TrajetFoule[];
  /** Objets d'extérieur (arbres plantés) enlevés par le travail : « annuler » ne les ramène pas. */
  enleves: readonly string[];
  bilan: Readonly<Record<Cause, Contenu>>;
  /** Meubles, objets et tracés qui existent pour de bon. Absent : partie d'avant les chantiers, tout existe. */
  faits?: readonly Fait[];
  batis?: readonly BatiMaison[];
  /** RÉGLAGE (`activerOuvrages`). Présent : murs libres, clôtures, ponts, portails et sols peints se bâtissent, et voici ce qui l'est. Absent : ils sont immédiats et gratuits. */
  ouvrages?: { readonly bouts: readonly Bout[]; readonly sols: readonly SolBati[] };
  /** RÉGLAGE (`activerMontagne`). Présent : on creuse la montagne. Ses étages (`activerEtages`) : `etages-etat.ts`. */
  montagne?: {
    readonly creusees: readonly CaseCreusee[];
    readonly projets: readonly ProjetRoche[];
    /** Gisements trouvés : leur rang dans `Carte.gisements`. */
    readonly connus: readonly number[];
    /** Dernier sondage, ou dernier filon rencontré. */
    readonly trouve?: { readonly pas: number; readonly gisements: readonly number[]; readonly x: number; readonly y: number };
    /** Blocs taillés à garder en réserve, et heures faites sur les prochains. */
    readonly taille?: { readonly voulus: number; readonly fait: number };
    /** Copie des meubles posés dans la roche : en relisant une partie, le modèle les écarte, car il n'y connaît que la montagne. */
    readonly meubles?: readonly MeublePose[];
    /** Partie tout juste relue : ces meubles sont à remettre. */
    readonly aRendre?: true;
  } & EtatEtages;
  /** RÉGLAGE (`activerTerrassement`). Présent : on creuse et l'on remblaie la terre ; voici ce qui l'est (`terrassement-etat.ts`). */
  terrassement?: Terrassement;
  /** RÉGLAGE (`activerLegendes`). Présent : le mithril et la runite existent dans ce pays. */
  legendes?: {
    readonly four?: { readonly x: number; readonly y: number; /** Absent : on le bâtit encore. */ readonly fini?: true };
    /** Dans l'ordre où on les fait. */
    readonly commandes: readonly CommandeLegende[];
    /** Outils en service, parmi les outils, et heures d'usage de celui qui est entamé. */
    readonly outils: Readonly<Record<Metal, { readonly nombre: number; readonly usure: number }>>;
    /** Meubles qui en portent les ferrures. */
    readonly finitions: Readonly<Record<string, Metal>>;
    /** Objets de prestige forgés, par identifiant de `PRESTIGE`. */
    readonly objets: Readonly<Record<string, number>>;
  };
  /** Ce que le joueur a choisi pour chaque case de ses rangements à cases, par identifiant d'objet (`cases.ts`). Absent, ou sans son entrée : toutes libres. */
  cases?: Readonly<Record<string, ChoixCases>>;
  /** Le personnage du joueur ne range plus de lui-même ce qui traîne (`reglerRangementAuto`). Absent : il le fait quand il n'a rien d'autre à faire. */
  rangeSeul?: false;
  /** Le personnage du joueur ne prend plus de lui-même le travail qui attend : champs, chantiers, coupes (`reglerTravailAuto`). Absent : il le prend. */
  travailSeul?: false;
  /** À qui sont les choses (`terres.ts`) : les zones peintes par le joueur. `maison` : sa première maison est déjà sortie du commun. Absent : tout est à tous. */
  terres?: { readonly liste: readonly Terre[]; readonly maison?: true };
  /** Les listes de travaux de ceux qui sont partis, à donner à un autre (`listes-laissees.ts`). Absent : aucune. */
  listesLaissees?: readonly ListeLaissee[];
  /** Ceux de ses gens qui ne vont pas, d'eux-mêmes, ramasser dehors le bois mort, les pierres et la paille qui manquent (`collecte.ts`). Absent : tous y vont. */
  collecte?: { readonly non: readonly string[] };
  /** Qui fabrique ce qui manque aux entrepôts sans qu'on le lui ait confié (`reglerFabrication`) : le personnage du joueur s'il l'a coché, et ceux de ses gens que nomme `oui`. Absent : personne. Un travail de la liste de quelqu'un n'en dépend pas (`chargeDe`). */
  fabrication?: { readonly joueur?: true; readonly oui?: readonly string[] };
  /** La triche, pour essayer (`triche-etat.ts`). Absente : on n'y a jamais touché dans ce pays. */
  triche?: EtatTriche;
  /** RÉGLAGE (`activerAttelage`). Présent : l'âne et la charrette travaillent. */
  attelage?: Attelage;
  /** La caravane du départ, et ce qu'on en a pris. Absente : ce pays n'en a pas reçu. */
  caravane?: Caravane;
  /** RÉGLAGE (`activerPeche`). Présent : on pêche à la ligne et l'on tend des collets. */
  peche?: EtatPeche;
  /** RÉGLAGE (`activerUsure`). Présent : les toits et les clôtures légères vieillissent, une tempête passe parfois. */
  usure?: EtatUsure;
  /** RÉGLAGE (`activerMobilier`). Présent : on range, vend et achète des meubles, et voici ceux qui sont rangés. */
  ranges?: readonly MeubleRange[];
  /** RÉGLAGE (`activerCultures`). Présent : cultures nouvelles, cuisine par paliers, périodes sèches et arrosage. */
  cuisine?: Cuisine;
  chantiers: readonly Chantier[];
  /** RÉGLAGE (`activerOutils`). Présent : hache, pelle, faux, pioche et marteau, un par un ; `outillage` ne sert plus qu'au sciage. */
  outils?: EtatOutils;
  /** RÉGLAGE (`activerNiveaux`). Présent : l'avoir, les trente niveaux et les rangs. */
  richesse?: EtatRichesse;
  /** RÉGLAGE (`activerSoif`). Présent : on boit, chaque jour. */
  soif?: EtatSoif;
  /** RÉGLAGE (`activerFours`). Présent : meules et fours à minerai. */
  fours?: EtatFours;
  /** RÉGLAGE (`activerElevage`). Présent : enclos, basse-cour et prés à foin (`elevage-etat.ts`). */
  elevage?: EtatElevage;
  /** RÉGLAGE (`activerFamilles`). Présent : des familles viennent vivre dans le pays (`familles-etat.ts`). */
  familles?: EtatFamilles;
  /** Ce que le joueur a emprunté (`prets.ts`). Absent : il n'a jamais emprunté. */
  prets?: EtatPrets;
  /**
   * La famille du joueur et sa chronique (chapitre 5, partie B, `lignee-etat.ts`). Absente tant qu'il n'a pas commencé de cour.
   */
  lignee?: EtatLignee;
  /** La chasse (`chasse-etat.ts`). ABSENT tant que personne n'a chassé ni rien fabriqué pour chasser : un tel pays s'enregistre comme avant. */
  chasse?: EtatChasse;
  /** RÉGLAGE (`activerMeteo`). Présent : pluie, orage, vent, neige et gelée, annoncés la veille (`meteo-etat.ts`). */
  meteo?: EtatMeteo;
  /** RÉGLAGE (`activerDemeures`). Présent : étages, sous-sols, et maisons qui vieillissent (`demeures-etat.ts`). */
  demeures?: EtatDemeures;
  /** RÉGLAGE (`activerRoles`). Présent : chaque meuble a son rôle (`roles-etat.ts`). */
  roles?: EtatRoles;
  /** Les quantités à garder, bâtiment par bâtiment (`entrepots-etat.ts`). Absent : aucune n'est réglée. */
  entrepots?: readonly Entrepot[] | undefined;
  /** Les lieux : leurs numéros, une fois que l'un d'eux s'en est allé (`noms-lieux-etat.ts`). Absent : ils se lisent dans l'ordre des listes. */
  lieux?: EtatLieux;
  /** Le vin à table (`vin-etat.ts`). ABSENT tant qu'on n'en a ni pressé ni acheté : personne n'en réclame, et la partie est la même qu'avant. */
  vin?: EtatVin;
  /** Les ceps en terre, et ce qui en est taillé et vendangé, par mètre de terrain (`treilles-etat.ts`). Absent : pas un rang de vigne. */
  treilles?: EtatTreilles;
  /** RÉGLAGE (`activerSentiers`). Présent : les gens tracent des sentiers dans l'herbe. */
  sentiers?: EtatSentiers;
  /** RÉGLAGE (`activerMetiers`). Présent : les métiers du chapitre 4 aident, se comptent et se présentent. */
  metiersNouveaux?: true;
  /** Les métiers que le joueur apprend d'un autre (`lecons.ts`). Absent : aucun. */
  lecons?: EtatLecons;
  /** Outils de fortune, en bois, parmi les outils ; et heures d'usage de l'outil entamé de chaque sorte. */
  outillage: { fortune: number; usureFer: number; usureFortune: number; /** Heures déjà passées à tailler le prochain outil de bois. */ taille: number; /** Et à scier les prochaines planches. */ sciage?: number };
  /** Le jour où le joueur s'est installé (première maison couverte), et cette maison. Sert à la première lettre ; absent : pas encore, ou lettre reçue avant cette règle. */
  installe?: { readonly jour: number; readonly maisonId?: string };
  lettres: readonly Lettre[];
  /** Mètres carrés que les bons de terrain donnent encore. */
  terrainOffert: number;
  /** Compteur des identifiants de la simulation. */
  numero: number;
}
