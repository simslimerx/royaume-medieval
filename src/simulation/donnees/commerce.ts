import type { Saison } from '../../carte/contrat';
import { CHEFS_D_OEUVRE, IDS_BIJOUX } from '../../donnees/recettes';
import type { IdRessource } from '../../donnees/ressources';
import type { EspeceElevage } from './elevage';

/** Le marchand ambulant, seul acheteur avant les familles et les villes (étape 4). Aucune logique ici. */
export const MARCHAND = {
  nom: 'Le marchand ambulant',
  /** Jours de chaque saison où il passe. L'hiver, il ne prend pas la route. */
  jours: [4, 10],
  saisons: ['printemps', 'ete', 'automne'] as readonly Saison[],
  /** Heures où il tient son étal, près du babillard, sinon près du joueur ; et heure où il entre dans le pays. */
  /** Il reste au moins tant d'heures une fois installé, mais jamais au-delà de `tard`. */
  reste: 3,
  tard: 21,
  heures: [9, 17] as const,
  depart: 4,
  /** Pièces dans sa bourse à chaque passage : il ne peut pas acheter davantage. La même quoi que l'on possède ; pour un bijou mis en vente, voir `peutPayer`. */
  bourse: 120,
  /**
   * Un chef-d'œuvre, un décor (`SE_VENDENT`) ou un habit qui vaut plus que ce qu'il a sur lui, il le paie en six passages au plus (`simulation.marchandDoit`) : toute sa bourse ce jour-là, puis, à chaque passage et EN PLUS
   * de sa bourse, une part du reste sur `passages` (une année en compte six ; moins pour qui est mal vu au loin), jamais moins de `versement` pièces.
   */
  passages: 6,
  versement: 80,
  /** Il achète aux trois quarts de la valeur, et vend un quart plus cher : c'est ainsi qu'il vit. */
  achat: 0.75,
  vente: 1.25,
  /** Ce que personne ne sait encore faire au pays (`COFFRE_ATTENDU`) : tant de fois la valeur, et tant de sortes à chaque passage. */
  cher: 2,
  attendues: 2,
  /** Au-delà de tant d'unités de la même chose, à un même passage, il ne paie plus que cette part. */
  abondance: 20,
  part: 0.5,
  /** Il n'achète que ce qui est débloqué jusqu'à ce niveau de richesse. */
  niveau: 3,
  /** Et ces choses de prix, qu'il revend à la ville : il les prend toujours. Les habits, tous (décision du créateur) : ceux-ci sont au-dessus de son niveau. */
  prix: ['livres', 'habits_metier', 'habits_noblesse', 'habits_cour', ...IDS_BIJOUX] as readonly IdRessource[],
  /** Combien de sortes de choses il apporte. */
  sortes: 6,
  /** Jours de nourriture sous lesquels on prévient qu'une vente en prend trop. */
  vivres: 6,
} as const;
/**
 * La place de sa halte (charrette, âne, toile) autour de son centre, où il se tient et où s'arrête un client, en mètres. Les nombres du
 * `reduite` : la toile seule, dans un pays où la charrette ne tient nulle part ; elle reste alors à l'entrée du pays. Nombres du
 * dessin (`src/rendu/chantiers/marchand.ts`) : un essai vérifie qu'ils restent pareils, sans que les règles chargent les dessins.
 */
export const HALTE = { emprise: { x0: -2.1, y0: -2.8, x1: 2.7, y1: 2 }, marchand: { x: 0.3, y: -0.22 }, client: { x: 0.1, y: 1.62 }, loin: 30, reduite: { x0: -1.75, y0: -0.65, x1: 1.05, y1: 2 } } as const;
/** Ce qu'il peut apporter, et combien. */
export const COFFRE: readonly (readonly [IdRessource, number])[] = [
  ['outils', 2], ['clous', 12], ['graines_plants', 12], ['pain', 16], ['sel', 6], ['fer', 4], ['tissu', 4], ['poterie', 3], ['planches', 20], ['bougies', 8], ['fromage', 5], ['charbon', 10],
];

/** Avec les vrais outils : à chaque passage, un outil de fer, du métal et le charbon qu'il faut pour le forger, en plus de `sortes` autres choses. */
export const COFFRE_METAL: readonly (readonly [IdRessource, number])[] = [['outils', 1], ['fer', 4], ['cuivre', 4], ['etain', 2], ['charbon', 6]];

/**
 * Ce que personne ne fait au pays, en plus de ses `sortes` choses : une fois par saison chacun, l'un à son premier passage, l'autre au second.
 * Fours allumés seulement (`activerFours`) ; et, avec les trente niveaux, seulement à qui peut s'en servir (bois précieux : dès le niveau 16, deux avant que l'écrin à gemmes se montre). Le
 * bois précieux fait l'écrin et les beaux meubles ; le cuir, les soufflets du four de fondeur et du grand four. La chaux, dès le niveau du four de verrier : un pays sur trois
 * n'a pas de calcaire, et ne pourrait pas en bâtir un seul ; il y en a pour deux fours.
 */
export const COFFRE_RARE: readonly (readonly [IdRessource, number])[] = [['bois_precieux', 6], ['cuir', 4], ['chaux', 8]];
/** Ce qu'il n'apporte qu'à qui peut poser cet objet. Les autres suivent `matiere/…` (`NIVEAUX_OBJETS`). */
export const APPORTE_AVEC: Readonly<Partial<Record<IdRessource, string>>> = { chaux: 'dehors/four_verrier' };

/**
 * Ce dont un métier attend son chapitre (berger, verrier, apiculteur…), et que rien d'autre ne donne. Le marchand en apporte `attendues` sortes à
 * chaque passage, à tour de rôle ; d'abord ce qui manque aux chantiers. Fours allumés seulement. Pour chacune : à partir de quel niveau 1 à 30, et
 * combien. Elle vient quand un objet que l'on voit à ce niveau en demande, et il y en a assez pour le plus gourmand d'entre eux (12 m² d'un toit ou
 * d'un sol) ; seuls les murs de marbre en veulent davantage. Un essai le vérifie sur toutes les recettes.
 */
export const COFFRE_ATTENDU: readonly (readonly [IdRessource, readonly (readonly [niveau: number, quantite: number])[]])[] = [
  ['verre', [[1, 6], [14, 12], [21, 34]]],
  ['tapis', [[1, 6]]],
  ['teinture', [[1, 4], [7, 8], [15, 16], [19, 30]]],
  ['lait', [[1, 4]]],
  ['suif', [[1, 4]]],
  ['cire', [[1, 3], [8, 8], [13, 14]]],
  ['laine', [[7, 6], [15, 12]]],
  ['plumes', [[11, 10], [15, 20], [19, 32]]],
  ['ardoise', [[16, 36], [26, 48]]],
  ['marbre_poli', [[17, 18], [20, 36], [22, 70]]],
];
export const ATTENDUES: ReadonlySet<IdRessource> = new Set(COFFRE_ATTENDU.map(([r]) => r));

/**
 * Parmi elles, ce que l'élevage sait donner, et les bêtes qui le donnent : elles quittent l'étal après la première récolte du joueur, TANT QU'IL A ASSEZ DE CES BÊTES (`quittees`,
 * `commerce.ts`). Qui les perd ou les vend les retrouve au passage suivant. Une poule ne compte pas pour les plumes : il en faut vingt pour un sac.
 */
export const PRODUITES_ICI: Readonly<Partial<Record<IdRessource, readonly EspeceElevage[]>>> = { plumes: ['oie'], laine: ['mouton'], lait: ['vache', 'chevre'], suif: ['mouton', 'chevre', 'cochon', 'vache'] };

/**
 * Ce que la page Commerce propose de vendre au marchand, sous les ressources : les chefs-d'œuvre, et le décor qui ne fait que se regarder ou s'écouter. Jamais un lit, un
 * siège, une table, un feu, un rangement, un atelier ni un trophée de chasse : on ne vide pas une maison par mégarde.
 */
export const SE_VENDENT: readonly string[] = [
  ...CHEFS_D_OEUVRE, 'tapis', 'tapis_noue', 'tapis_haute_laine', 'tapis_apparat', 'tapisserie', 'portrait', 'buste', 'armure', 'horloge', 'miroir', 'miroir_argent', 'aiguiere_argent', 'nef_or', 'instrument', 'harpe', 'cage_oiseau', 'vase_fleurs',
];

/** Ranger, vendre et acheter des meubles (`activerMobilier`). */
export const MOBILIER = {
  /** Un meuble rangé prend sa place au sol ; un toit en garde tant de mètres carrés, par mètre carré couvert. */
  grenier: 0.35,
  /** Place que prend au moins un petit objet (m²). */
  encombrement: 0.1,
  /** Ce qui ne se met pas sous un toit : bâti sur place, ou vivant. */
  fixes: ['cuisson'] as readonly string[],
  /** Il n'en vend pas : c'est de l'étable et de ses ateliers, ou un trophée de chasse. L'y mettre changerait ce qu'il apporte dans les pays déjà commencés. */
  ailleurs: ['ratelier_foin', 'rouet', 'egouttoir', 'moule_chandelles', 'meule_bras', 'cuve_biere', 'metier_tisser', 'table_couture', 'tapis_noue', 'tapis_haute_laine', 'tapis_apparat', 'grande_paillasse', 'berceau', 'bois_cerf', 'hure_sanglier', 'peau_loup', 'peau_ours', 'tapisserie', 'perche_peaux', 'armoire_peaux', 'armoire_apparat', 'pupitre_copiste', 'bibliotheque', 'etabli_orfevre', ...CHEFS_D_OEUVRE] as readonly string[],
  vivants: ['chat', 'chien'] as readonly string[],
  /** Part du prix que donne le marchand pour un meuble d'occasion, quand il est parfait. Mal fait, il perd jusqu'à la moitié de cela. */
  occasion: 0.5,
  /** Un meuble neuf coûte plus cher chez lui que fait chez soi. */
  neuf: 1.3,
  /** Combien il en apporte. */
  nombre: 3,
  /** Il apporte des meubles de ce niveau et du précédent : valeur du domaine à partir de laquelle il monte d'un niveau, depuis le niveau 2. */
  richesse: [400, 1200, 3000, 8000, 20000, 50000, 120000] as readonly number[],
  /** Ce qui se vend surtout à chaque saison : ces sortes-là passent devant. */
  saisons: {
    printemps: ['table', 'siege', 'preparation'], ete: ['bain', 'decor', 'bureau'], automne: ['reserve', 'rangement', 'lit', 'lumiere'], hiver: [],
  } as Readonly<Record<Saison, readonly string[]>>,
  faveur: 0.45,
} as const;
