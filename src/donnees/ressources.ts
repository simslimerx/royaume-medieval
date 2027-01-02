import { FICHES_LEGENDE, type IdLegende } from './legendes';
import type { IdMetier } from './metiers';

/**
 * Les ressources (cahier des charges, section 8). Aucune logique ici.
 * Seules les ressources simplement RÉCOLTÉES ont une valeur écrite : elle représente le travail de récolte.
 * Les ressources IMPORTÉES ne se trouvent ni ne se fabriquent au village : on les achète aux caravanes, et leur valeur écrite est ce prix d'achat.
 * La valeur des autres se calcule avec leur recette (`recettes.ts`), y compris celle des primaires qui sortent d'un travail
 * commun (blé et paille) ou de bêtes à nourrir (lait, laine, peaux, plumes).
 */
export type GroupeRessource = 'primaire' | 'importee' | 'construction' | 'nourriture' | 'bien';

export const GROUPES: Readonly<Record<GroupeRessource, string>> = {
  primaire: 'Ressources primaires',
  importee: 'Ressources importées',
  construction: 'Matériaux de construction',
  nourriture: 'Nourriture et boissons',
  bien: 'Biens et outils',
};

/** Terrains qui produisent les ressources primaires (section 3). */
export type Terrain = 'plaine' | 'humide' | 'coteau' | 'foret' | 'rive' | 'montagne';

export const TERRAINS: Readonly<Record<Terrain, string>> = {
  plaine: 'plaine',
  humide: 'terrain humide',
  coteau: 'coteau',
  foret: 'forêt',
  rive: 'rive et côte',
  montagne: 'montagne',
};

export interface FicheRessource {
  id: string;
  /** Nom français montré au joueur. */
  nom: string;
  groupe: GroupeRessource;
  /** Ce que représente « 1 » de cette ressource. */
  unite: string;
  /** Pour écrire une quantité : [au singulier, au pluriel]. */
  compte: readonly [string, string];
  /** Niveau de richesse (1 à 9) à partir duquel la ressource se débloque. */
  niveau: number;
  /** Primaires seulement. */
  terrain?: Terrain;
  /** Ressources récoltées seulement : qui la récolte. */
  metier?: IdMetier;
  /** Valeur de base d'une unité, en pièces : travail de récolte, ou prix d'achat d'une ressource importée. Absente : une recette la fabrique. */
  valeur?: number;
  /** Rien ne la donne encore : le catalogue n'en parle pas. Plus aucune ressource n'attend, mais une à venir pourra. */
  attend?: true;
}

type Recoltee = Omit<Required<FicheRessource>, 'id' | 'groupe' | 'attend'>;
/** Achetée aux caravanes : ni terrain, ni récolteur, ni recette. */
type Importee = Omit<Recoltee, 'terrain' | 'metier'>;
/** Primaire qui a une recette : son coût se calcule. */
type Produite = Omit<Recoltee, 'metier' | 'valeur'>;
type Fabriquee = Omit<FicheRessource, 'id' | 'groupe' | 'terrain' | 'metier' | 'valeur'>;

const PRIMAIRES = {
  bois: { nom: 'Bois', unite: 'bûche', compte: ['bûche', 'bûches'], niveau: 1, terrain: 'foret', metier: 'bucheron', valeur: 2 },
  pierre: { nom: 'Pierre', unite: 'bloc', compte: ['bloc de pierre', 'blocs de pierre'], niveau: 1, terrain: 'montagne', metier: 'carrier', valeur: 2 },
  argile: { nom: 'Argile', unite: 'panier', compte: ['panier d’argile', 'paniers d’argile'], niveau: 1, terrain: 'rive', metier: 'paysan', valeur: 2 },
  sable: { nom: 'Sable', unite: 'seau', compte: ['seau de sable', 'seaux de sable'], niveau: 3, terrain: 'rive', metier: 'paysan', valeur: 1 },
  charbon: { nom: 'Charbon', unite: 'panier', compte: ['panier de charbon', 'paniers de charbon'], niveau: 2, terrain: 'montagne', metier: 'mineur', valeur: 3 },
  fer: { nom: 'Fer', unite: 'barre', compte: ['barre de fer', 'barres de fer'], niveau: 2, terrain: 'montagne', metier: 'mineur', valeur: 8 },
  cuivre: { nom: 'Cuivre', unite: 'barre', compte: ['barre de cuivre', 'barres de cuivre'], niveau: 4, terrain: 'montagne', metier: 'mineur', valeur: 12 },
  // Débloqué avec l'argenterie du bourgeois (secrétaire, commode, table sculptée).
  argent: { nom: 'Argent', unite: 'barre', compte: ['barre d’argent', 'barres d’argent'], niveau: 6, terrain: 'montagne', metier: 'mineur', valeur: 45 },
  or: { nom: 'Or', unite: 'pépite', compte: ['pépite d’or', 'pépites d’or'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 120 },
  marbre: { nom: 'Marbre', unite: 'bloc', compte: ['bloc de marbre', 'blocs de marbre'], niveau: 6, terrain: 'montagne', metier: 'carrier', valeur: 25 },
  lapis_lazuli: { nom: 'Lapis-lazuli', unite: 'pierre', compte: ['pierre de lapis-lazuli', 'pierres de lapis-lazuli'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 90 },
  emeraude: { nom: 'Émeraude', unite: 'gemme', compte: ['émeraude', 'émeraudes'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 180 },
  diamant: { nom: 'Diamant', unite: 'gemme', compte: ['diamant', 'diamants'], niveau: 8, terrain: 'montagne', metier: 'mineur', valeur: 350 },
  ble: { nom: 'Blé', unite: 'gerbe', compte: ['gerbe de blé', 'gerbes de blé'], niveau: 1, terrain: 'plaine' },
  riz: { nom: 'Riz', unite: 'sac', compte: ['sac de riz', 'sacs de riz'], niveau: 3, terrain: 'humide', metier: 'paysan', valeur: 5 },
  legumes: { nom: 'Légumes', unite: 'panier', compte: ['panier de légumes', 'paniers de légumes'], niveau: 1, terrain: 'plaine', metier: 'paysan', valeur: 3 },
  fruits: { nom: 'Fruits', unite: 'panier', compte: ['panier de fruits', 'paniers de fruits'], niveau: 2, terrain: 'coteau', metier: 'paysan', valeur: 4 },
  laine: { nom: 'Laine', unite: 'toison', compte: ['toison de laine', 'toisons de laine'], niveau: 2, terrain: 'plaine' },
  lait: { nom: 'Lait', unite: 'seau', compte: ['seau de lait', 'seaux de lait'], niveau: 2, terrain: 'plaine' },
  poisson: { nom: 'Poisson', unite: 'panier', compte: ['panier de poisson', 'paniers de poisson'], niveau: 2, terrain: 'rive', metier: 'pecheur', valeur: 5 },
  peaux: { nom: 'Peaux', unite: 'peau', compte: ['peau', 'peaux'], niveau: 2, terrain: 'plaine' },

  // Ajoutées par le créateur.
  fourrage: { nom: 'Fourrage', unite: 'botte', compte: ['botte de fourrage', 'bottes de fourrage'], niveau: 2, terrain: 'plaine', metier: 'paysan', valeur: 1 },
  graines_plants: { nom: 'Graines et plants', unite: 'lot', compte: ['lot de graines et plants', 'lots de graines et plants'], niveau: 1, terrain: 'plaine', metier: 'jardinier', valeur: 2 },
  paille: { nom: 'Paille', unite: 'botte', compte: ['botte de paille', 'bottes de paille'], niveau: 1, terrain: 'plaine' },
  osier: { nom: 'Osier', unite: 'fagot', compte: ['fagot d’osier', 'fagots d’osier'], niveau: 1, terrain: 'rive', metier: 'vannier', valeur: 1 },
  plomb: { nom: 'Plomb', unite: 'barre', compte: ['barre de plomb', 'barres de plomb'], niveau: 4, terrain: 'montagne', metier: 'mineur', valeur: 10 },
  // Débloqué en même temps que le cuivre, avec qui il fait le bronze ; plus rare que lui.
  etain: { nom: 'Étain', unite: 'barre', compte: ['barre d’étain', 'barres d’étain'], niveau: 4, terrain: 'montagne', metier: 'mineur', valeur: 14 },
  ardoise: { nom: 'Ardoise', unite: 'pile', compte: ['pile d’ardoises', 'piles d’ardoises'], niveau: 5, terrain: 'montagne', metier: 'carrier', valeur: 4 },
  // Le massif où l'on ouvre une carrière décide de la pierre qu'on y trouve. Le grès tient au feu et à l'eau, le calcaire se sculpte.
  gres: { nom: 'Grès', unite: 'bloc', compte: ['bloc de grès', 'blocs de grès'], niveau: 5, terrain: 'montagne', metier: 'carrier', valeur: 3 },
  calcaire: { nom: 'Calcaire', unite: 'bloc', compte: ['bloc de calcaire', 'blocs de calcaire'], niveau: 5, terrain: 'montagne', metier: 'carrier', valeur: 3 },
  // Garance, guède, gaude : des plantes de coteau.
  teinture: { nom: 'Teinture', unite: 'pot', compte: ['pot de teinture', 'pots de teinture'], niveau: 2, terrain: 'coteau', metier: 'paysan', valeur: 6 },
  plumes: { nom: 'Plumes', unite: 'sac', compte: ['sac de plumes', 'sacs de plumes'], niveau: 4, terrain: 'plaine' },
  // Chapitre 5. À la pièce : un poulailler de huit poules en donne cinq par jour à la belle saison.
  oeufs: { nom: 'Œufs', unite: 'œuf', compte: ['œuf', 'œufs'], niveau: 2, terrain: 'plaine', metier: 'eleveur', valeur: 0.4 },
  sel: { nom: 'Sel', unite: 'sac', compte: ['sac de sel', 'sacs de sel'], niveau: 2, terrain: 'rive', metier: 'pecheur', valeur: 3 },
} satisfies Record<string, Recoltee | Produite>;

/**
 * Ce que donne un coup de pioche sous la montagne (chapitre 4) : un morceau de minerai, à fondre, ou de pierre brute, à tailler. Leur valeur suit
 * ce qu'il en faut (3 pour une barre de fer, 12 pour une pépite d'or, 23 pour un diamant) ; celle des barres et des pierres finies ne change pas.
 */
const BRUTES = {
  minerai_fer: { nom: 'Minerai de fer', unite: 'morceau', compte: ['morceau de minerai de fer', 'morceaux de minerai de fer'], niveau: 2, terrain: 'montagne', metier: 'mineur', valeur: 1.5 },
  minerai_cuivre: { nom: 'Minerai de cuivre', unite: 'morceau', compte: ['morceau de minerai de cuivre', 'morceaux de minerai de cuivre'], niveau: 4, terrain: 'montagne', metier: 'mineur', valeur: 2.5 },
  minerai_etain: { nom: 'Minerai d’étain', unite: 'morceau', compte: ['morceau de minerai d’étain', 'morceaux de minerai d’étain'], niveau: 4, terrain: 'montagne', metier: 'mineur', valeur: 2.5 },
  minerai_plomb: { nom: 'Minerai de plomb', unite: 'morceau', compte: ['morceau de minerai de plomb', 'morceaux de minerai de plomb'], niveau: 4, terrain: 'montagne', metier: 'mineur', valeur: 2 },
  minerai_argent: { nom: 'Minerai d’argent', unite: 'morceau', compte: ['morceau de minerai d’argent', 'morceaux de minerai d’argent'], niveau: 6, terrain: 'montagne', metier: 'mineur', valeur: 5 },
  minerai_or: { nom: 'Minerai d’or', unite: 'morceau', compte: ['morceau de minerai d’or', 'morceaux de minerai d’or'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 9 },
  lapis_brut: { nom: 'Lapis-lazuli brut', unite: 'morceau', compte: ['morceau de lapis-lazuli brut', 'morceaux de lapis-lazuli brut'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 15 },
  emeraude_brute: { nom: 'Émeraude brute', unite: 'morceau', compte: ['morceau d’émeraude brute', 'morceaux d’émeraude brute'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 15 },
  diamant_brut: { nom: 'Diamant brut', unite: 'morceau', compte: ['morceau de diamant brut', 'morceaux de diamant brut'], niveau: 8, terrain: 'montagne', metier: 'mineur', valeur: 15 },
  // Cuit en meule. Il chauffe deux fois moins que celui de la mine, et vaut deux fois moins.
  charbon_bois: { nom: 'Charbon de bois', unite: 'panier', compte: ['panier de charbon de bois', 'paniers de charbon de bois'], niveau: 2, terrain: 'foret', metier: 'charbonnier', valeur: 1.5 },
} satisfies Record<string, Recoltee>;

/** Chapitres 5 et 6 : le fil, que donne le rouet, le lin à filer, que l'on moissonne quand on a un métier à tisser, la fourrure du renard, du loup et de l'ours, et le raisin de la vigne. */
const A_VENIR = {
  fil: { nom: 'Fil de laine', unite: 'pelote', compte: ['pelote de fil', 'pelotes de fil'], niveau: 2, terrain: 'plaine', metier: 'fileuse', valeur: 5 },
  lin: { nom: 'Lin à filer', unite: 'botte', compte: ['botte de lin', 'bottes de lin'], niveau: 2, terrain: 'plaine', metier: 'paysan', valeur: 5 },
  fourrures: { nom: 'Fourrures', unite: 'fourrure', compte: ['fourrure', 'fourrures'], niveau: 3, terrain: 'foret', metier: 'chasseur', valeur: 12 },
  // Chapitre 6 : ce que donne la vigne. Il se presse, on n'en fait pas son repas. Il vaut autant qu'un panier de fruits : le prix du vin n'a pas bougé.
  raisin: { nom: 'Raisin', unite: 'panier', compte: ['panier de raisin', 'paniers de raisin'], niveau: 3, terrain: 'coteau', metier: 'vigneron', valeur: 4 },
} satisfies Record<string, Recoltee>;

const IMPORTEES = {
  // Noyer, ébène, citronnier : ils ne poussent pas ici. Débloqué avec les premiers meubles marquetés (notable).
  bois_precieux: { nom: 'Bois précieux', unite: 'planche', compte: ['planche de bois précieux', 'planches de bois précieux'], niveau: 7, valeur: 30 },
} satisfies Record<string, Importee>;

const CONSTRUCTION = {
  planches: { nom: 'Planches', unite: 'planche', compte: ['planche', 'planches'], niveau: 2 },
  briques: { nom: 'Briques', unite: 'pile', compte: ['pile de briques', 'piles de briques'], niveau: 3 },
  tuiles: { nom: 'Tuiles', unite: 'pile', compte: ['pile de tuiles', 'piles de tuiles'], niveau: 3 },
  verre: { nom: 'Verre', unite: 'plaque', compte: ['plaque de verre', 'plaques de verre'], niveau: 3 },
  pierre_taillee: { nom: 'Pierre taillée', unite: 'bloc', compte: ['bloc de pierre taillée', 'blocs de pierre taillée'], niveau: 3 },
  marbre_poli: { nom: 'Marbre poli', unite: 'dalle', compte: ['dalle de marbre poli', 'dalles de marbre poli'], niveau: 6 },
  clous: { nom: 'Clous', unite: 'poignée', compte: ['poignée de clous', 'poignées de clous'], niveau: 2 },
  chaux: { nom: 'Chaux', unite: 'sac', compte: ['sac de chaux', 'sacs de chaux'], niveau: 3 },
  bronze: { nom: 'Bronze', unite: 'barre', compte: ['barre de bronze', 'barres de bronze'], niveau: 4 },
  acier: { nom: 'Acier', unite: 'barre', compte: ['barre d’acier', 'barres d’acier'], niveau: 5 },
} satisfies Record<string, Fabriquee>;

const NOURRITURE = {
  farine: { nom: 'Farine', unite: 'sac', compte: ['sac de farine', 'sacs de farine'], niveau: 2 },
  pain: { nom: 'Pain', unite: 'miche', compte: ['miche de pain', 'miches de pain'], niveau: 2 },
  fromage: { nom: 'Fromage', unite: 'meule', compte: ['meule de fromage', 'meules de fromage'], niveau: 2 },
  biere: { nom: 'Bière', unite: 'tonnelet', compte: ['tonnelet de bière', 'tonnelets de bière'], niveau: 3 },
  vin: { nom: 'Vin', unite: 'tonnelet', compte: ['tonnelet de vin', 'tonnelets de vin'], niveau: 4 },
  // Chapitre 6 : le vin que l'on garde (`vin_bouteille`, `vin.ts`). Un tonnelet en remplit quatre.
  vin_bouteille: { nom: 'Vin en bouteilles', unite: 'bouteille', compte: ['bouteille de vin', 'bouteilles de vin'], niveau: 4 },
  viande: { nom: 'Viande', unite: 'quartier', compte: ['quartier de viande', 'quartiers de viande'], niveau: 2 },
  poisson_fume: { nom: 'Poisson fumé', unite: 'panier', compte: ['panier de poisson fumé', 'paniers de poisson fumé'], niveau: 3 },
  legumes_serre: { nom: 'Légumes de serre', unite: 'panier', compte: ['panier de légumes de serre', 'paniers de légumes de serre'], niveau: 5 },
  miel: { nom: 'Miel', unite: 'pot', compte: ['pot de miel', 'pots de miel'], niveau: 2 },
} satisfies Record<string, Fabriquee>;

const BIENS = {
  outils: { nom: 'Outils', unite: 'outil', compte: ['outil', 'outils'], niveau: 2 },
  tissu: { nom: 'Tissu', unite: 'coupon', compte: ['coupon de tissu', 'coupons de tissu'], niveau: 2 },
  vetements: { nom: 'Vêtements', unite: 'habit', compte: ['habit', 'habits'], niveau: 3 },
  // Chapitre 6 : de la table de couture, comme les vêtements : un par catégorie de gens, et le chaud. Ils ne s'usent pas (`src/simulation/habits.ts`).
  habits_paysan: { nom: 'Habits de paysan libre', unite: 'habit de paysan libre', compte: ['habit de paysan libre', 'habits de paysan libre'], niveau: 3 },
  habits_chauds: { nom: 'Habits chauds', unite: 'habit chaud', compte: ['habit chaud', 'habits chauds'], niveau: 3 },
  habits_metier: { nom: 'Habits de gens de métier', unite: 'habit de gens de métier', compte: ['habit de gens de métier', 'habits de gens de métier'], niveau: 4 },
  beaux_habits: { nom: 'Habits de bourgeois', unite: 'habit de bourgeois', compte: ['habit de bourgeois', 'habits de bourgeois'], niveau: 3 },
  habits_noblesse: { nom: 'Habits de petite noblesse', unite: 'habit de petite noblesse', compte: ['habit de petite noblesse', 'habits de petite noblesse'], niveau: 5 },
  habits_cour: { nom: 'Habits de haute noblesse', unite: 'habit de haute noblesse', compte: ['habit de haute noblesse', 'habits de haute noblesse'], niveau: 7 },
  manteaux: { nom: 'Manteaux de fourrure', unite: 'manteau de fourrure', compte: ['manteau de fourrure', 'manteaux de fourrure'], niveau: 3 },
  // Ce qui se met sur la tête, cousu à la même table.
  capuchons: { nom: 'Capuchons', unite: 'capuchon', compte: ['capuchon', 'capuchons'], niveau: 3 },
  chapeaux: { nom: 'Chapeaux de feutre', unite: 'chapeau de feutre', compte: ['chapeau de feutre', 'chapeaux de feutre'], niveau: 3 },
  chaperons: { nom: 'Chaperons', unite: 'chaperon', compte: ['chaperon', 'chaperons'], niveau: 3 },
  cuir: { nom: 'Cuir', unite: 'pièce', compte: ['pièce de cuir', 'pièces de cuir'], niveau: 4 },
  tapis: { nom: 'Tapis', unite: 'mètre carré', compte: ['m² de tapis', 'm² de tapis'], niveau: 2 },
  meubles: { nom: 'Meubles', unite: 'meuble', compte: ['meuble', 'meubles'], niveau: 3 },
  poterie: { nom: 'Poterie', unite: 'pot', compte: ['pot en terre cuite', 'pots en terre cuite'], niveau: 2 },
  bouteilles: { nom: 'Bouteilles et flacons', unite: 'bouteille', compte: ['bouteille', 'bouteilles'], niveau: 3 },
  bougies: { nom: 'Bougies', unite: 'bougie', compte: ['bougie', 'bougies'], niveau: 2 },
  livres: { nom: 'Livres', unite: 'livre', compte: ['livre', 'livres'], niveau: 5 },
  bijoux_anneau_cuivre: { nom: 'Anneaux de cuivre', unite: 'anneau', compte: ['anneau de cuivre', 'anneaux de cuivre'], niveau: 4 },
  bijoux_bracelet_cuivre: { nom: 'Bracelets de cuivre', unite: 'bracelet', compte: ['bracelet de cuivre', 'bracelets de cuivre'], niveau: 4 },
  bijoux_argent: { nom: 'Anneaux d’argent', unite: 'anneau', compte: ['anneau d’argent', 'anneaux d’argent'], niveau: 6 },
  bijoux_bracelet_argent: { nom: 'Bracelets d’argent', unite: 'bracelet', compte: ['bracelet d’argent', 'bracelets d’argent'], niveau: 6 },
  bijoux_anneau_or: { nom: 'Anneaux d’or', unite: 'anneau', compte: ['anneau d’or', 'anneaux d’or'], niveau: 7 },
  bijoux_collier_argent: { nom: 'Colliers d’argent', unite: 'collier', compte: ['collier d’argent', 'colliers d’argent'], niveau: 6 },
  bijoux_diademe_lapis: { nom: 'Diadèmes au lapis-lazuli', unite: 'diadème', compte: ['diadème au lapis-lazuli', 'diadèmes au lapis-lazuli'], niveau: 7 },
  bijoux: { nom: 'Anneaux au lapis-lazuli', unite: 'anneau', compte: ['anneau au lapis-lazuli', 'anneaux au lapis-lazuli'], niveau: 7 },
  bijoux_bracelet_or: { nom: 'Bracelets d’or', unite: 'bracelet', compte: ['bracelet d’or', 'bracelets d’or'], niveau: 7 },
  bijoux_emeraude: { nom: 'Colliers à l’émeraude', unite: 'collier', compte: ['collier à l’émeraude', 'colliers à l’émeraude'], niveau: 7 },
  bijoux_collier_lapis: { nom: 'Colliers de lapis-lazuli', unite: 'collier', compte: ['collier de lapis-lazuli', 'colliers de lapis-lazuli'], niveau: 7 },
  bijoux_bracelet_emeraude: { nom: 'Bracelets à l’émeraude', unite: 'bracelet', compte: ['bracelet à l’émeraude', 'bracelets à l’émeraude'], niveau: 7 },
  bijoux_diamant: { nom: 'Diadèmes au diamant', unite: 'diadème', compte: ['diadème au diamant', 'diadèmes au diamant'], niveau: 8 },
  bijoux_couronne: { nom: 'Couronnes à l’émeraude', unite: 'couronne', compte: ['couronne à l’émeraude', 'couronnes à l’émeraude'], niveau: 8 },
  // Les montures : l'orfèvre les fait d'abord, puis y sertit la pierre (`MONTURES`, `recettes.ts`). Ce ne sont pas des bijoux : on ne les porte ni ne les offre.
  monture_cercle_argent: { nom: 'Cercles d’argent', unite: 'cercle', compte: ['cercle d’argent', 'cercles d’argent'], niveau: 6 },
  monture_anneau: { nom: 'Montures d’anneau', unite: 'monture', compte: ['monture d’anneau', 'montures d’anneau'], niveau: 7 },
  monture_chaine: { nom: 'Chaînes d’or', unite: 'chaîne', compte: ['chaîne d’or', 'chaînes d’or'], niveau: 7 },
  monture_cercle_or: { nom: 'Cercles d’or', unite: 'cercle', compte: ['cercle d’or', 'cercles d’or'], niveau: 7 },
  suif: { nom: 'Suif', unite: 'pain', compte: ['pain de suif', 'pains de suif'], niveau: 2 },
  cire: { nom: 'Cire', unite: 'pain', compte: ['pain de cire', 'pains de cire'], niveau: 2 },
} satisfies Record<string, Fabriquee>;

export type IdBrute = keyof typeof BRUTES;
/** Les minerais, les pierres brutes et le charbon de bois : sans les fours ni les étages de la mine, un pays n'en parle pas. */
export const estBrute = (r: IdRessource): r is IdBrute => Object.hasOwn(BRUTES, r);
export type IdPrimaire = keyof typeof PRIMAIRES | IdBrute | keyof typeof A_VENIR;
export type IdImportee = keyof typeof IMPORTEES;
/** Ce qui a un prix de marché propre, au bout de toutes les chaînes. */
export type IdDeBase = IdPrimaire | IdImportee;
export type IdFabriquee = keyof typeof CONSTRUCTION | keyof typeof NOURRITURE | keyof typeof BIENS;
/** Le lingot d'or (mise à jour des maisons) : ce qu'il vaut, en pièces, à la fonte comme à la vente. LE seul endroit où ce nombre s'écrit. */
export const PIECES_DU_LINGOT = 1000;
export type IdRessource = IdDeBase | IdFabriquee | IdLegende | 'lingot_or';

const ranger = (groupe: GroupeRessource, fiches: Record<string, Recoltee | Importee | Produite | Fabriquee>): [string, FicheRessource][] =>
  Object.entries(fiches).map(([id, f]) => [id, { ...f, id, groupe }]);

export const RESSOURCES = Object.fromEntries([
  ...ranger('primaire', PRIMAIRES),
  ...ranger('primaire', BRUTES),
  ...ranger('primaire', A_VENIR),
  ...ranger('importee', IMPORTEES),
  ...ranger('construction', CONSTRUCTION),
  ...ranger('nourriture', NOURRITURE),
  ...ranger('bien', BIENS),
]) as Readonly<Record<IdRessource, FicheRessource>>;
// Métaux de légende : on peut les lire par leur identifiant, mais aucune liste ne les montre.
for (const [id, f] of Object.entries(FICHES_LEGENDE)) Object.defineProperty(RESSOURCES, id, { value: { ...f, id }, enumerable: false });
// Le lingot d'or de même : maisons éteintes, aucune liste ne le connaît. Allumées : `ressourcesDuPays` (`simulation/lingots.ts`).
const LINGOT: FicheRessource = { id: 'lingot_or', nom: 'Lingots d’or', groupe: 'bien', unite: 'lingot', compte: ['lingot d’or', 'lingots d’or'], niveau: 7, valeur: PIECES_DU_LINGOT };
Object.defineProperty(RESSOURCES, LINGOT.id, { value: LINGOT, enumerable: false });
