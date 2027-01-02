import type { IdFinition } from './finitions';
import type { IdMetier } from './metiers';
import type { IdRessource } from './ressources';
import { RECETTES_RICHES } from './richesses-meubles';
import { ABRIS, RECETTES_OBJETS } from '../simulation/donnees/chantiers';

/**
 * Toutes les recettes : ce qu'il faut de matériaux et de travail pour fabriquer ou construire.
 * Aucun prix ici : le coût se calcule (`src/economie/couts.ts`). Les nombres sont des propositions,
 * à valider par le créateur du jeu à l'étape 3.
 */
export type Quantites = Readonly<Partial<Record<IdRessource, number>>>;

export interface Recette {
  materiaux: Quantites;
  /** Jours de travail d'un artisan. */
  jours: number;
  metier: IdMetier;
}

/** Recette d'une ressource fabriquée. */
export interface Transformation extends Recette {
  /** Nombre d'unités obtenues. */
  produit: number;
  /** Lieu de fabrication ; simple texte tant que les ateliers n'existent pas. */
  atelier: string;
  /** Objets du dehors dont un au moins doit être posé d'abord (clés de `RECETTES_EXTERIEUR`), du plus modeste au plus grand. */
  objets?: readonly string[];
}

/**
 * Travail qui donne plusieurs ressources à la fois. Règle de partage : chaque coproduit porte une PART FIXE du coût total
 * (matériaux + travail), et les parts font 1. Le coût d'une unité vaut donc coût total × part ÷ quantité obtenue :
 * tout ce qui est dépensé se retrouve dans les produits, ni plus ni moins.
 */
export interface Coproduction extends Recette {
  nom: string;
  atelier: string;
  produits: Readonly<Partial<Record<IdRessource, { quantite: number; part: number }>>>;
}

export interface RecetteMeuble extends Recette {
  /** Absent : à la pièce. Sinon la recette vaut pour un mètre carré. */
  par?: 'metre_carre';
  /**
   * Part d'ouvrage : la quantité de bois, de métal et d'étoffe à reprendre pour changer la finition ou poser une garniture, 1 valant un coffre.
   * Absent : le meuble ne s'améliore pas (objets de fortune du niveau 1, la plupart des décors), ou il a déjà la finition la plus riche.
   */
  ouvrage?: number;
}

export interface RecetteExterieur extends Recette {
  /** Par objet posé, ou par mètre tracé. */
  par: 'objet' | 'metre';
}

/** Part des matériaux rendue par une démolition. */
export const TAUX_DEMOLITION = 0.5;
/** Part de son coût (travail compris) que rend un meuble d'occasion vendu au marché. Vendre vaut donc mieux que démolir. */
export const TAUX_REVENTE = 0.5;
/**
 * Ce que compte un meuble amélioré, comparé à 1 pour un meuble neuf du même niveau, quand la maison cherche à monter de niveau.
 * Décision du créateur : « un peu moins » ; il faut donc acheter au moins quelques meubles neufs. Servira à l'étape 4.
 */
export const POIDS_MEUBLE_AMELIORE = 0.75;
/** Ouvriers sur un chantier quand rien n'est précisé. */
export const OUVRIERS_HABITUELS = 2;

// ---------------------------------------------------------------- Chaînes de transformation

export const COPRODUCTIONS: Readonly<Record<string, Coproduction>> = {
  moisson: {
    nom: 'La moisson', atelier: 'Champ', materiaux: {}, jours: 1, metier: 'paysan',
    produits: { ble: { quantite: 4, part: 0.8 }, paille: { quantite: 4, part: 0.2 } },
  },
  // Une bête nourrie, abattue, et sa viande salée pour se garder.
  abattage: {
    nom: 'L’abattage d’une bête', atelier: 'Boucherie', materiaux: { fourrage: 18, ble: 3, sel: 1 }, jours: 1.5, metier: 'eleveur',
    produits: { viande: { quantite: 4, part: 0.72 }, suif: { quantite: 2, part: 0.1 }, peaux: { quantite: 1, part: 0.18 } },
  },
  // Les ruches sont en paille tressée.
  rucher: {
    nom: 'La récolte des ruches', atelier: 'Rucher', materiaux: { paille: 4 }, jours: 1.5, metier: 'apiculteur',
    produits: { cire: { quantite: 2, part: 0.5 }, miel: { quantite: 4, part: 0.5 } },
  },
};

const transformations = {
  planches: { materiaux: { bois: 2 }, jours: 0.25, metier: 'menuisier', produit: 4, atelier: 'Scierie' },
  briques: { materiaux: { argile: 2, bois: 1 }, jours: 0.25, metier: 'potier', produit: 2, atelier: 'Four à briques' },
  tuiles: { materiaux: { argile: 3, bois: 2 }, jours: 0.5, metier: 'potier', produit: 3, atelier: 'Four à briques' },
  verre: { materiaux: { sable: 3, charbon: 2 }, jours: 0.5, metier: 'verrier', produit: 2, atelier: 'Verrerie' },
  pierre_taillee: { materiaux: { pierre: 3 }, jours: 0.5, metier: 'tailleur_pierre', produit: 3, atelier: 'Atelier de taille' },
  marbre_poli: { materiaux: { marbre: 1 }, jours: 1, metier: 'tailleur_pierre', produit: 2, atelier: 'Atelier de taille' },
  clous: { materiaux: { fer: 1, charbon: 1 }, jours: 0.5, metier: 'forgeron', produit: 6, atelier: 'Forge' },
  chaux: { materiaux: { pierre: 4, charbon: 2 }, jours: 0.5, metier: 'macon', produit: 4, atelier: 'Four à chaux' },
  // Quatre parts de cuivre pour une d'étain. L'acier est du fer recuit longtemps dans le charbon, puis battu.
  bronze: { materiaux: { cuivre: 4, etain: 1, charbon: 1 }, jours: 0.5, metier: 'fondeur', produit: 5, atelier: 'Fonderie' },
  acier: { materiaux: { fer: 3, charbon: 4 }, jours: 1, metier: 'forgeron', produit: 3, atelier: 'Forge' },

  farine: { materiaux: { ble: 4 }, jours: 0.25, metier: 'meunier', produit: 1, atelier: 'Moulin' },
  pain: { materiaux: { farine: 1, bois: 1 }, jours: 0.5, metier: 'boulanger', produit: 10, atelier: 'Boulangerie' },
  fromage: { materiaux: { lait: 3 }, jours: 0.25, metier: 'eleveur', produit: 1, atelier: 'Laiterie' },
  biere: { materiaux: { ble: 3, bois: 1 }, jours: 0.5, metier: 'brasseur', produit: 2, atelier: 'Brasserie' },
  vin: { materiaux: { raisin: 4 }, jours: 0.5, metier: 'vigneron', produit: 2, atelier: 'Pressoir' },
  vin_bouteille: { materiaux: { vin: 1, bouteilles: 4 }, jours: 0.15, metier: 'vigneron', produit: 4, atelier: 'Pressoir' },
  poisson_fume: { materiaux: { poisson: 2, bois: 1, sel: 0.5 }, jours: 0.25, metier: 'pecheur', produit: 2, atelier: 'Fumoir' },
  // Graines, chauffage et vitres à remplacer.
  legumes_serre: { materiaux: { graines_plants: 2, charbon: 1, verre: 0.1 }, jours: 1, metier: 'jardinier', produit: 4, atelier: 'Serre', objets: ['petite_serre', 'grande_serre'] },

  // Élevage : le fourrage nourrit les bêtes, aucune ressource ne représente l'animal lui-même.
  lait: { materiaux: { fourrage: 4 }, jours: 0.5, metier: 'eleveur', produit: 3, atelier: 'Étable' },
  laine: { materiaux: { fourrage: 9 }, jours: 1, metier: 'eleveur', produit: 4, atelier: 'Bergerie' },
  plumes: { materiaux: { ble: 2, fourrage: 2 }, jours: 0.5, metier: 'eleveur', produit: 2, atelier: 'Basse-cour' },

  outils: { materiaux: { bois: 1, fer: 1, charbon: 1 }, jours: 0.5, metier: 'forgeron', produit: 1, atelier: 'Forge' },
  tissu: { materiaux: { laine: 2 }, jours: 0.5, metier: 'tisserand', produit: 2, atelier: 'Tissage' },
  vetements: { materiaux: { tissu: 2 }, jours: 1, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  habits_paysan: { materiaux: { tissu: 2, laine: 2 }, jours: 1.25, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  habits_chauds: { materiaux: { peaux: 2, laine: 3, tissu: 1 }, jours: 1.5, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  habits_metier: { materiaux: { tissu: 3, cuir: 1, teinture: 1 }, jours: 1.5, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  beaux_habits: { materiaux: { tissu: 4, laine: 1, teinture: 2 }, jours: 2.5, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  habits_noblesse: { materiaux: { tissu: 5, teinture: 2, fourrures: 2 }, jours: 4, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  habits_cour: { materiaux: { tissu: 6, teinture: 4, fourrures: 3, or: 1 }, jours: 6, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  manteaux: { materiaux: { fourrures: 2 }, jours: 1, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  capuchons: { materiaux: { tissu: 1, laine: 1 }, jours: 0.5, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  chapeaux: { materiaux: { laine: 3 }, jours: 0.75, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  chaperons: { materiaux: { tissu: 2, teinture: 1 }, jours: 0.75, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  cuir: { materiaux: { peaux: 2 }, jours: 0.5, metier: 'tanneur', produit: 2, atelier: 'Tannerie' },
  tapis: { materiaux: { tissu: 3, laine: 3, teinture: 1 }, jours: 2, metier: 'tisserand', produit: 3, atelier: 'Tissage' },
  meubles: { materiaux: { planches: 6, clous: 1 }, jours: 1.5, metier: 'menuisier', produit: 1, atelier: 'Menuiserie' },
  poterie: { materiaux: { argile: 2, bois: 1 }, jours: 0.5, metier: 'potier', produit: 4, atelier: 'Poterie' },
  // Le même sable et le même feu que le verre à vitres, soufflé à la canne. Pour le vin et les flacons.
  bouteilles: { materiaux: { sable: 3, charbon: 2 }, jours: 0.5, metier: 'verrier', produit: 8, atelier: 'Verrerie' },
  // Chandelles de suif avec une mèche de laine. Les bougies de cire se font avec le chandelier qui les porte.
  bougies: { materiaux: { suif: 4, laine: 1 }, jours: 0.25, metier: 'cirier', produit: 8, atelier: 'Chandellerie' },
  // Deux peaux grattées font les feuilles de parchemin, une pièce de cuir la reliure.
  livres: { materiaux: { peaux: 2, cuir: 1 }, jours: 4, metier: 'copiste', produit: 1, atelier: 'Atelier d’écriture' },
} satisfies Partial<Record<IdRessource, Transformation>>;

/**
 * Les bijoux de l'orfèvre, du moins cher au plus cher : une ressource chacun, dont la clé s'écrit dans les sauvegardes. La forme dit à quoi il excelle : l'anneau à la cour, le bracelet
 * auprès des familles, le collier et le diadème à la maison et en dot, la couronne à tout (`COUR.bijoux`, `FOIS_BIJOU`, `BIJOUX_CHEZ_SOI`, `DOT_BIJOU`).
 */
export type FormeBijou = 'anneau' | 'bracelet' | 'collier' | 'diademe' | 'couronne';
export const BIJOUX = {
  bijoux_anneau_cuivre: { nom: 'Anneau de cuivre', forme: 'anneau', niveau: 4, materiaux: { cuivre: 1 }, jours: 0.5, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_bracelet_cuivre: { nom: 'Bracelet de cuivre', forme: 'bracelet', niveau: 4, materiaux: { cuivre: 2 }, jours: 1, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_argent: { nom: 'Anneau d’argent', forme: 'anneau', niveau: 6, materiaux: { argent: 1 }, jours: 1, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_bracelet_argent: { nom: 'Bracelet d’argent', forme: 'bracelet', niveau: 6, materiaux: { argent: 2 }, jours: 1.5, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_anneau_or: { nom: 'Anneau d’or', forme: 'anneau', niveau: 7, materiaux: { or: 1 }, jours: 1, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_collier_argent: { nom: 'Collier d’argent', forme: 'collier', niveau: 6, materiaux: { argent: 3 }, jours: 2, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_diademe_lapis: { nom: 'Diadème au lapis-lazuli', forme: 'diademe', niveau: 7, materiaux: { argent: 2, lapis_lazuli: 1 }, jours: 2.5, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux: { nom: 'Anneau au lapis-lazuli', forme: 'anneau', niveau: 7, materiaux: { or: 1, lapis_lazuli: 1 }, jours: 2, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_bracelet_or: { nom: 'Bracelet d’or', forme: 'bracelet', niveau: 7, materiaux: { or: 2 }, jours: 2, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_emeraude: { nom: 'Collier à l’émeraude', forme: 'collier', niveau: 7, materiaux: { or: 1, emeraude: 1 }, jours: 3, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_collier_lapis: { nom: 'Collier de lapis-lazuli', forme: 'collier', niveau: 7, materiaux: { or: 2, lapis_lazuli: 2 }, jours: 3, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_bracelet_emeraude: { nom: 'Bracelet à l’émeraude', forme: 'bracelet', niveau: 7, materiaux: { or: 2, emeraude: 1 }, jours: 3, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_diamant: { nom: 'Diadème au diamant', forme: 'diademe', niveau: 8, materiaux: { or: 1, diamant: 1 }, jours: 5, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  bijoux_couronne: { nom: 'Couronne à l’émeraude', forme: 'couronne', niveau: 8, materiaux: { or: 3, emeraude: 2 }, jours: 6, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
} as const satisfies Partial<Record<IdRessource, Transformation & { nom: string; forme: FormeBijou; niveau: number }>>;
/**
 * Les montures : la part de métal d'un bijou à pierre, faite d'abord. Une pièce vaut son métal et son travail ; le prix d'un bijou, lui, reste celui de `BIJOUX`, qui compte déjà les deux.
 * Combien il en faut pour chacun : `MONTAGES` (`src/simulation/donnees/fours.ts`).
 */
export const MONTURES = {
  monture_cercle_argent: { nom: 'Cercle d’argent', materiaux: { argent: 2 }, jours: 0.8, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  monture_anneau: { nom: 'Monture d’anneau', materiaux: { or: 1 }, jours: 0.8, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  monture_chaine: { nom: 'Chaîne d’or', materiaux: { or: 1 }, jours: 1, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  monture_cercle_or: { nom: 'Cercle d’or', materiaux: { or: 1 }, jours: 0.8, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
} as const satisfies Readonly<Partial<Record<IdRessource, Transformation & { nom: string }>>>;
export type IdMonture = keyof typeof MONTURES;
export const IDS_MONTURES = Object.keys(MONTURES) as readonly IdMonture[];
export type IdBijou = keyof typeof BIJOUX;
export const IDS_BIJOUX = Object.keys(BIJOUX) as readonly IdBijou[];
/** Les chefs-d'œuvre d'orfèvre : des meubles, bâtis comme les autres, que l'on expose chez soi. */
export const CHEFS_D_OEUVRE = ['coffret_etoiles', 'arbre_oiseaux', 'oeuf_nid', 'couronne_fete'] as const;
export const estBijou = (r: unknown): r is IdBijou => typeof r === 'string' && Object.hasOwn(BIJOUX, r);

/** Une recette par ressource fabriquée seule. */
export const TRANSFORMATIONS: Readonly<Record<keyof typeof transformations | IdBijou | IdMonture, Transformation>> = { ...transformations, ...BIJOUX, ...MONTURES };

// ---------------------------------------------------------------- Serres

/**
 * Hypothèses d'une serre bien tenue, petite ou grande, saison par saison. Sa surface est son emprise au sol (`mobilier.ts`).
 * PROPOSITIONS à valider à l'étape 3, quand les prix suivront l'offre et la demande.
 * Le salaire du jardinier (`metiers.ts`) et ses jours de travail sont déjà dans la recette `legumes_serre`.
 */
export const CULTURE_SERRE: Readonly<Record<string, {
  nom: string;
  /** Paniers récoltés par mètre carré de serre pendant la saison. */
  rendement: number;
  /** Prix de vente d'un panier de serre : combien de fois la valeur d'un panier des champs. */
  prixVente: number;
}>> = {
  printemps: { nom: 'Printemps', rendement: 3, prixVente: 2.25 },
  // Les champs donnent à plein : la serre couvre à peine ses frais.
  ete: { nom: 'Été', rendement: 3, prixVente: 1.7 },
  automne: { nom: 'Automne', rendement: 2.5, prixVente: 2 },
  // Les champs ne donnent rien : moins de paniers, mais bien plus chers.
  hiver: { nom: 'Hiver', rendement: 2, prixVente: 3.5 },
};

// ---------------------------------------------------------------- Meubles (les modèles d'un meuble partagent sa recette)

/** Un meuble demande souvent plusieurs artisans : la recette retient celui qui fait l'essentiel du travail. */
export const RECETTES_MEUBLES: Readonly<Record<string, RecetteMeuble>> = {
  paillasse: { materiaux: { paille: 12, bois: 3 }, jours: 1.5, metier: 'paysan' },
  grande_paillasse: { materiaux: { paille: 20, bois: 5 }, jours: 2, metier: 'paysan' },
  berceau: { materiaux: { bois: 6, paille: 2 }, jours: 1, metier: 'paysan' },
  lit_planches: { materiaux: { planches: 10, clous: 2, tissu: 1, paille: 8 }, jours: 2.5, metier: 'menuisier', ouvrage: 2.5 },
  lit_bois: { materiaux: { planches: 16, clous: 3, tissu: 4, laine: 6, teinture: 1 }, jours: 5.5, metier: 'menuisier', ouvrage: 3.2 },
  lit_sculpte: { materiaux: { planches: 22, clous: 4, tissu: 8, laine: 4, plumes: 6, teinture: 3 }, jours: 11, metier: 'menuisier', ouvrage: 3.5 },
  lit_colonnes: { materiaux: { planches: 40, clous: 6, cuivre: 2, cire: 4, tissu: 14, teinture: 4, laine: 6, plumes: 10 }, jours: 16, metier: 'menuisier', ouvrage: 4.5 },
  lit_rideaux: { materiaux: { planches: 44, clous: 8, cuivre: 4, cire: 4, tissu: 28, teinture: 8, plumes: 14 }, jours: 24, metier: 'ebeniste', ouvrage: 4.8 },
  lit_courtines: { materiaux: { planches: 50, bois_precieux: 6, clous: 8, cuivre: 6, cire: 5, tissu: 44, teinture: 16, plumes: 20 }, jours: 41, metier: 'ebeniste', ouvrage: 5 },
  baldaquin: { materiaux: { planches: 55, bois_precieux: 6, clous: 10, cire: 5, tissu: 56, teinture: 24, plumes: 26, or: 8 }, jours: 64, metier: 'doreur', ouvrage: 5.2 },
  // Les peaux sont la bordure d'hermine.
  baldaquin_dore: { materiaux: { planches: 60, bois_precieux: 8, clous: 10, tissu: 64, teinture: 30, plumes: 32, peaux: 8, or: 22, lapis_lazuli: 8, emeraude: 4, diamant: 2 }, jours: 58, metier: 'orfevre' },

  panier: { materiaux: { osier: 4 }, jours: 0.5, metier: 'vannier' },
  coffre: { materiaux: { planches: 6, clous: 2, fer: 1 }, jours: 1.5, metier: 'menuisier', ouvrage: 1 },
  tonneau: { materiaux: { planches: 6, fer: 1 }, jours: 1.5, metier: 'menuisier', ouvrage: 1 },
  etagere: { materiaux: { planches: 10, clous: 2, poterie: 3 }, jours: 2.25, metier: 'menuisier', ouvrage: 1.5 },
  armoire: { materiaux: { planches: 20, clous: 4, bronze: 1 }, jours: 6, metier: 'menuisier', ouvrage: 1.7 },
  // Avec sa vaisselle d'étain.
  buffet: { materiaux: { planches: 26, clous: 5, cuivre: 2, etain: 2, cire: 2 }, jours: 10, metier: 'menuisier', ouvrage: 2.2 },
  commode: { materiaux: { planches: 30, clous: 5, cuivre: 3, argent: 1, cire: 3 }, jours: 14, metier: 'ebeniste', ouvrage: 2.4 },
  cabinet_tiroirs: { materiaux: { planches: 36, bois_precieux: 8, clous: 6, cuivre: 6, cire: 4 }, jours: 24, metier: 'ebeniste', ouvrage: 2.6 },
  armoire_marquetee: { materiaux: { planches: 44, bois_precieux: 14, clous: 8, cuivre: 4, cire: 4, or: 5 }, jours: 34, metier: 'ebeniste', ouvrage: 2.8 },
  armoire_joyaux: { materiaux: { planches: 50, bois_precieux: 8, clous: 8, tissu: 4, teinture: 2, or: 12, lapis_lazuli: 5, emeraude: 4, diamant: 2 }, jours: 32, metier: 'orfevre' },

  foyer: { materiaux: { pierre: 5, bois: 3 }, jours: 0.5, metier: 'paysan' },
  atre_pierre: { materiaux: { pierre: 20, argile: 6, fer: 1 }, jours: 2.5, metier: 'macon', ouvrage: 2 },
  four_pain: { materiaux: { pierre: 14, briques: 10, chaux: 3 }, jours: 4, metier: 'macon', ouvrage: 2.5 },
  four_double: { materiaux: { pierre: 20, briques: 20, chaux: 6, fer: 2 }, jours: 7, metier: 'macon', ouvrage: 2.6 },
  fourneau_brique: { materiaux: { briques: 36, gres: 8, chaux: 8, fer: 4, cuivre: 2 }, jours: 10, metier: 'macon', ouvrage: 3.5 },
  cuisiniere_pierre: { materiaux: { pierre_taillee: 30, gres: 16, briques: 12, chaux: 10, fer: 6, cuivre: 6 }, jours: 17.5, metier: 'tailleur_pierre', ouvrage: 3.2 },
  cheminee_tournebroche: { materiaux: { pierre_taillee: 44, calcaire: 26, briques: 16, chaux: 14, fer: 8, acier: 4, charbon: 4, cuivre: 8 }, jours: 34, metier: 'tailleur_pierre', ouvrage: 3.5 },
  grande_cheminee: { materiaux: { marbre_poli: 36, pierre_taillee: 30, chaux: 14, fer: 8, or: 4 }, jours: 50, metier: 'marbrier', ouvrage: 3.6 },
  cuisine_marbre: { materiaux: { marbre_poli: 60, pierre_taillee: 20, chaux: 16, fer: 8, cuivre: 10, or: 12, lapis_lazuli: 4, emeraude: 3 }, jours: 94, metier: 'marbrier' },

  souche: { materiaux: { bois: 2 }, jours: 0.25, metier: 'bucheron' },
  treteaux: { materiaux: { planches: 6, clous: 1 }, jours: 1, metier: 'menuisier', ouvrage: 1.2 },
  table_bois: { materiaux: { planches: 10, clous: 2 }, jours: 3, metier: 'menuisier', ouvrage: 1.2 },
  table_ciree: { materiaux: { planches: 14, clous: 3, cire: 2 }, jours: 5.5, metier: 'menuisier', ouvrage: 1.25 },
  table_ronde: { materiaux: { planches: 20, clous: 4, cuivre: 1, cire: 3 }, jours: 8.5, metier: 'menuisier', ouvrage: 2 },
  table_sculptee: { materiaux: { planches: 28, clous: 4, cuivre: 1, argent: 2, cire: 3 }, jours: 9, metier: 'ebeniste', ouvrage: 2.2 },
  table_marquetee: { materiaux: { planches: 32, bois_precieux: 7, clous: 4, cuivre: 3, argent: 3, cire: 4 }, jours: 16.5, metier: 'ebeniste', ouvrage: 2.4 },
  table_marbre: { materiaux: { marbre_poli: 20, planches: 12, chaux: 2, or: 5 }, jours: 35, metier: 'marbrier', ouvrage: 2.6 },
  table_banquet: { materiaux: { planches: 50, tissu: 14, teinture: 8, cire: 4, argent: 1, or: 14, lapis_lazuli: 5, emeraude: 3 }, jours: 37, metier: 'orfevre' },

  buche: { materiaux: { bois: 1 }, jours: 0.1, metier: 'bucheron' },
  tabouret: { materiaux: { planches: 2 }, jours: 0.5, metier: 'menuisier', ouvrage: 0.5 },
  banc: { materiaux: { planches: 4, clous: 1 }, jours: 0.75, metier: 'menuisier', ouvrage: 0.6 },
  chaise: { materiaux: { planches: 4, clous: 1, paille: 2 }, jours: 1.25, metier: 'menuisier', ouvrage: 0.9 },
  banc_coussins: { materiaux: { planches: 8, clous: 2, tissu: 3, laine: 3, teinture: 1 }, jours: 2.25, metier: 'menuisier', ouvrage: 0.95 },
  chaise_haut_dossier: { materiaux: { planches: 8, clous: 3, cuivre: 1, cire: 1, cuir: 2, laine: 2 }, jours: 5.5, metier: 'menuisier', ouvrage: 1.2 },
  fauteuil: { materiaux: { planches: 12, clous: 4, cuivre: 1, cire: 1, tissu: 4, teinture: 2, laine: 4, plumes: 4 }, jours: 8.5, metier: 'tapissier', ouvrage: 1.6 },
  canape: { materiaux: { planches: 22, bois_precieux: 2, clous: 8, cuivre: 3, cire: 2, tissu: 14, teinture: 6, laine: 8, plumes: 10 }, jours: 14.5, metier: 'tapissier', ouvrage: 2 },
  // L'or passe en fil dans la broderie et en feuille sur le bois.
  fauteuil_brode: { materiaux: { planches: 14, clous: 6, tissu: 10, teinture: 6, plumes: 10, or: 5 }, jours: 31, metier: 'brodeur', ouvrage: 1.8 },
  // Sur une estrade de marbre, bordé d'hermine.
  trone: { materiaux: { marbre_poli: 8, planches: 14, tissu: 8, teinture: 4, plumes: 6, peaux: 2, or: 14, lapis_lazuli: 3, emeraude: 2, diamant: 1 }, jours: 25, metier: 'orfevre' },

  tablette: { materiaux: { bois: 2 }, jours: 0.5, metier: 'paysan' },
  ecritoire: { materiaux: { planches: 4, clous: 1 }, jours: 1.25, metier: 'menuisier', ouvrage: 1 },
  bureau_simple: { materiaux: { planches: 10, clous: 2 }, jours: 3.25, metier: 'menuisier', ouvrage: 1.3 },
  // Avec ses mesures d'étain.
  comptoir: { materiaux: { planches: 18, clous: 4, etain: 1 }, jours: 5, metier: 'menuisier', ouvrage: 1.4 },
  bureau_casiers: { materiaux: { planches: 26, clous: 5, cuivre: 2, cire: 2 }, jours: 9, metier: 'menuisier', ouvrage: 2.2 },
  secretaire: { materiaux: { planches: 30, clous: 5, cuivre: 2, argent: 2, cire: 3, cuir: 3 }, jours: 10, metier: 'ebeniste', ouvrage: 2.4 },
  // Avec sa longue-vue ou sa mappemonde.
  table_ecriture: { materiaux: { planches: 32, bois_precieux: 7, clous: 4, cuivre: 6, cire: 4, verre: 1, teinture: 1 }, jours: 23, metier: 'ebeniste', ouvrage: 2.4 },
  bureau_marbre: { materiaux: { marbre_poli: 18, planches: 16, cire: 2, or: 5 }, jours: 37, metier: 'marbrier', ouvrage: 2.6 },
  cabinet_royal: { materiaux: { planches: 50, bois_precieux: 10, clous: 8, cire: 4, cuir: 4, or: 13, lapis_lazuli: 8, emeraude: 3 }, jours: 37.5, metier: 'orfevre' },

  seau: { materiaux: { bois: 2 }, jours: 0.5, metier: 'menuisier' },
  bassine: { materiaux: { planches: 4, fer: 1 }, jours: 0.75, metier: 'menuisier', ouvrage: 0.8 },
  baquet: { materiaux: { planches: 10, fer: 2, tissu: 1 }, jours: 2, metier: 'menuisier', ouvrage: 1.4 },
  baignoire_bois: { materiaux: { planches: 18, fer: 4, tissu: 2 }, jours: 5, metier: 'menuisier', ouvrage: 1.5 },
  cuve_drap: { materiaux: { planches: 24, fer: 5, cire: 2, tissu: 5, teinture: 1 }, jours: 7.5, metier: 'menuisier', ouvrage: 2.2 },
  baignoire_cuivre: { materiaux: { cuivre: 28, plomb: 3, charbon: 8 }, jours: 13, metier: 'fondeur', ouvrage: 2.4 },
  // Avec son guéridon d'argent.
  baignoire_etain: { materiaux: { etain: 36, argent: 3, charbon: 10 }, jours: 23, metier: 'fondeur', ouvrage: 2.6 },
  // Le plomb sert aux conduites d'eau.
  bain_pierre: { materiaux: { pierre_taillee: 56, calcaire: 40, chaux: 20, plomb: 8, cuivre: 4, or: 4 }, jours: 48, metier: 'marbrier', ouvrage: 3 },
  bassin_marbre: { materiaux: { marbre_poli: 70, pierre_taillee: 20, chaux: 20, plomb: 10, or: 10, lapis_lazuli: 10, emeraude: 3 }, jours: 58, metier: 'marbrier' },

  // Au niveau 1, une mèche de fortune : paille et bois résineux.
  bougie: { materiaux: { bois: 1, paille: 1 }, jours: 0.25, metier: 'paysan' },
  torche: { materiaux: { bois: 1, fer: 1, suif: 1 }, jours: 0.25, metier: 'forgeron', ouvrage: 0.35 },
  lanterne: { materiaux: { fer: 1, verre: 1, bougies: 1 }, jours: 0.75, metier: 'forgeron', ouvrage: 0.62 },
  // Bougies de cire comprises.
  chandelier: { materiaux: { bronze: 1.5, cire: 3 }, jours: 2, metier: 'forgeron', ouvrage: 0.6 },
  // L'huile est du suif fondu.
  lampe_huile: { materiaux: { bronze: 3, verre: 1, suif: 1 }, jours: 2.25, metier: 'fondeur', ouvrage: 0.6 },
  // Bougies de cire comprises, ici et sur les lustres.
  candelabre: { materiaux: { bronze: 6, cire: 5 }, jours: 4, metier: 'fondeur', ouvrage: 0.9 },
  // Vasque de bronze rehaussée d'argent.
  torchere: { materiaux: { bronze: 12, argent: 1, bois: 4 }, jours: 8, metier: 'fondeur', ouvrage: 1.1 },
  lustre: { materiaux: { bronze: 9, fer: 4, cire: 8, or: 4 }, jours: 13, metier: 'fondeur', ouvrage: 1.6 },
  lustre_diamants: { materiaux: { cuivre: 8, fer: 4, cire: 12, or: 10, diamant: 4 }, jours: 18, metier: 'orfevre' },

  // Trésor : le prix est celui du meuble vide, jamais celui de l'or qu'il garde.
  pot_cache: { materiaux: { argile: 1, bois: 1 }, jours: 0.4, metier: 'paysan' },
  // Le cuir tanné n'est débloqué qu'au niveau 4 : une simple peau.
  bourse_cuir: { materiaux: { planches: 3, clous: 0.5, peaux: 0.5 }, jours: 0.75, metier: 'menuisier', ouvrage: 0.6 },
  cassette: { materiaux: { planches: 4, clous: 1, fer: 2 }, jours: 1.75, metier: 'menuisier', ouvrage: 1.2 },
  coffre_serrure: { materiaux: { planches: 12, clous: 4, fer: 4 }, jours: 4, metier: 'menuisier', ouvrage: 1.6 },
  coffre_cloute: { materiaux: { planches: 18, clous: 10, fer: 2, acier: 2, cuivre: 3, cire: 2 }, jours: 7.5, metier: 'menuisier', ouvrage: 2 },
  // La serrure et les bandes sont d'acier.
  coffre_fort: { materiaux: { fer: 14, acier: 6, charbon: 4, clous: 8, cuivre: 3, planches: 8 }, jours: 15, metier: 'forgeron', ouvrage: 2.4 },
  coffre_fort_scelle: { materiaux: { fer: 22, acier: 11, charbon: 7, clous: 10, cuivre: 10 }, jours: 34, metier: 'forgeron', ouvrage: 2.6 },
  armoire_forte: { materiaux: { fer: 34, acier: 18, charbon: 10, clous: 12, tissu: 4, teinture: 2, or: 4 }, jours: 64, metier: 'forgeron', ouvrage: 3.2 },
  // Le tapis et les trois coffres sertis.
  tresor_royal: { materiaux: { planches: 40, bois_precieux: 6, clous: 8, fer: 4, acier: 4, tissu: 14, teinture: 8, or: 16, lapis_lazuli: 4, emeraude: 4, diamant: 3 }, jours: 35, metier: 'orfevre' },
  
  // Réserves : vides aussi. Les sacs du niveau 1 sont en paille tressée, le tissu venant au niveau 2.
  sacs_grain: { materiaux: { paille: 4, osier: 1 }, jours: 0.7, metier: 'paysan' },
  casier_bois: { materiaux: { planches: 6, clous: 1 }, jours: 1, metier: 'menuisier' },
  rangee_bois: { materiaux: { planches: 26, clous: 4 }, jours: 4, metier: 'menuisier' },
  casier_pierre: { materiaux: { pierre_taillee: 5, chaux: 1 }, jours: 2, metier: 'macon' },
  rangee_pierre: { materiaux: { pierre_taillee: 22, chaux: 4 }, jours: 8, metier: 'macon' },
  casier_marbre: { materiaux: { marbre_poli: 5, pierre_taillee: 2, chaux: 1 }, jours: 4, metier: 'marbrier' },
  rangee_marbre: { materiaux: { marbre_poli: 22, pierre_taillee: 8, chaux: 4 }, jours: 16, metier: 'marbrier' },
  jarre: { materiaux: { argile: 3, bois: 2 }, jours: 0.35, metier: 'potier' },
  caisse: { materiaux: { planches: 4, clous: 1 }, jours: 0.75, metier: 'menuisier', ouvrage: 0.8 },
  huche_pain: { materiaux: { planches: 6, clous: 1 }, jours: 1, metier: 'menuisier', ouvrage: 1 },
  saloir: { materiaux: { planches: 8, fer: 2 }, jours: 1.6, metier: 'menuisier', ouvrage: 1.3 },
  ratelier_outils: { materiaux: { planches: 6, clous: 2, fer: 2 }, jours: 1.75, metier: 'menuisier', ouvrage: 1.3 },
  garde_manger: { materiaux: { planches: 22, clous: 4, fer: 1, tissu: 1 }, jours: 4.25, metier: 'menuisier', ouvrage: 1.7 },
  casier_vin: { materiaux: { planches: 18, clous: 4 }, jours: 4.25, metier: 'menuisier', ouvrage: 1.6 },
  coffre_grain: { materiaux: { planches: 26, clous: 4, fer: 2, cuivre: 1, cire: 2 }, jours: 9, metier: 'menuisier', ouvrage: 2.2 },
  cellier: { materiaux: { planches: 40, clous: 7, cuivre: 2, cire: 3, osier: 3, poterie: 6 }, jours: 13, metier: 'ebeniste', ouvrage: 2.5 },
  perche_peaux: { materiaux: { bois: 3, osier: 1 }, jours: 0.6, metier: 'paysan' },
  armoire_peaux: { materiaux: { planches: 14, clous: 3 }, jours: 2.5, metier: 'menuisier', ouvrage: 1.4 },
  armoire_apparat: { materiaux: { planches: 44, bois_precieux: 14, clous: 8, cuivre: 8, cire: 5, or: 4 }, jours: 40, metier: 'ebeniste', ouvrage: 3.2 },
  armoire_etoffes: { materiaux: { planches: 40, bois_precieux: 7, clous: 7, cuivre: 5, cire: 4 }, jours: 24, metier: 'ebeniste', ouvrage: 2.7 },
  sechoir_herbes: { materiaux: { bois: 2, osier: 1 }, jours: 0.4, metier: 'paysan' },
  tonneau_gros: { materiaux: { planches: 12, fer: 2 }, jours: 2.5, metier: 'menuisier' },
  tonneau_robinet: { materiaux: { planches: 16, fer: 3, cuivre: 1 }, jours: 4, metier: 'menuisier' },
  barre_viande: { materiaux: { planches: 2, fer: 1, clous: 1 }, jours: 0.9, metier: 'menuisier' },
  couronne_viande: { materiaux: { fer: 5, clous: 1 }, jours: 1.5, metier: 'forgeron' },
  cordes_viande: { materiaux: { bois: 1, paille: 2 }, jours: 0.5, metier: 'paysan' },
  table_fromages: { materiaux: { planches: 22, clous: 4 }, jours: 4.5, metier: 'menuisier' },
  tas_or: { materiaux: { bois: 1 }, jours: 0.1, metier: 'paysan' },
  ...RECETTES_RICHES,
  sac_pieces: { materiaux: { peaux: 1 }, jours: 0.3, metier: 'paysan' },
  crochets_cheminee: { materiaux: { bois: 1, fer: 2, clous: 1 }, jours: 1, metier: 'forgeron', ouvrage: 1.3 },
  cave_voutee: { materiaux: { pierre: 20, pierre_taillee: 10, planches: 8, chaux: 3, fer: 2, cuivre: 1 }, jours: 9, metier: 'macon', ouvrage: 2 },

  // Préparation : les plans de travail de la cuisine.
  billot: { materiaux: { bois: 2 }, jours: 0.35, metier: 'bucheron' },
  table_cuisine: { materiaux: { planches: 6, clous: 1 }, jours: 1, metier: 'menuisier', ouvrage: 1 },
  etabli_cuisine: { materiaux: { planches: 10, clous: 2, fer: 1 }, jours: 2.75, metier: 'menuisier', ouvrage: 1.3 },
  comptoir_cuisine: { materiaux: { planches: 18, clous: 4, fer: 1 }, jours: 5.5, metier: 'menuisier', ouvrage: 1.4 },
  // Les briques sont les carreaux de terre cuite ; le bord et le bac sont de grès.
  plan_carrele: { materiaux: { planches: 20, gres: 3, clous: 4, briques: 10, chaux: 3, cuivre: 1 }, jours: 8, metier: 'menuisier', ouvrage: 2.2 },
  // Le plomb pour l'évier et son écoulement.
  pierre_eau: { materiaux: { pierre_taillee: 26, gres: 12, planches: 10, chaux: 6, plomb: 2, cuivre: 2 }, jours: 12, metier: 'tailleur_pierre', ouvrage: 2.4 },
  comptoir_patissier: { materiaux: { marbre_poli: 10, planches: 26, bois_precieux: 5, clous: 5, cuivre: 8 }, jours: 20, metier: 'ebeniste', ouvrage: 2.6 },
  comptoir_marbre: { materiaux: { marbre_poli: 28, planches: 12, chaux: 5, argent: 5, or: 4 }, jours: 31.5, metier: 'marbrier', ouvrage: 2.8 },
  // Plats sous cloche d'argent.
  office_royal: { materiaux: { marbre_poli: 36, planches: 20, bois_precieux: 4, chaux: 6, cuivre: 6, argent: 8, or: 12, lapis_lazuli: 4, emeraude: 3 }, jours: 47, metier: 'marbrier' },

  tapis: { par: 'metre_carre', materiaux: { tapis: 1 }, jours: 0.1, metier: 'tisserand' },
  tapis_noue: { materiaux: { tapis: 4, laine: 3, teinture: 2 }, jours: 5, metier: 'tisserand' },
  tapis_haute_laine: { materiaux: { tapis: 6, laine: 7, teinture: 6 }, jours: 11, metier: 'tapissier' },
  tapis_apparat: { materiaux: { tapis: 6, laine: 12, teinture: 12, or: 3 }, jours: 26, metier: 'brodeur' },
  plante_pot: { materiaux: { poterie: 2, graines_plants: 1 }, jours: 0.5, metier: 'jardinier' },

  // Décor : des objets sans lien entre eux, pas une échelle de meubles.
  balai_seau: { materiaux: { bois: 2, paille: 2, osier: 1 }, jours: 0.4, metier: 'menuisier' },
  cruche_bols: { materiaux: { argile: 2, paille: 1 }, jours: 0.35, metier: 'potier' },
  // Adopter une bête : de quoi la nourrir au début, sa litière, et le temps d'aller la chercher (une recette demande toujours du travail).
  chat: { materiaux: { legumes: 1, ble: 1, paille: 1 }, jours: 0.1, metier: 'eleveur' },
  chien: { materiaux: { legumes: 2, ble: 2, paille: 2 }, jours: 0.1, metier: 'eleveur' },
  peau_bete: { materiaux: { peaux: 3, sel: 1 }, jours: 1, metier: 'tanneur' },
  vase_fleurs: { materiaux: { poterie: 2, graines_plants: 3 }, jours: 0.75, metier: 'jardinier' },
  trophee_chasse: { materiaux: { peaux: 2, planches: 3, clous: 1 }, jours: 2.5, metier: 'tanneur' },
  // Les trophées de la chasse : personne ne les fait, la recette ne dit que ce qu'ils valent.
  bois_cerf: { materiaux: { peaux: 1, planches: 2, clous: 1 }, jours: 1.5, metier: 'tanneur' },
  hure_sanglier: { materiaux: { peaux: 2, planches: 2, clous: 1 }, jours: 2, metier: 'tanneur' },
  peau_loup: { materiaux: { fourrures: 5, sel: 1 }, jours: 2.5, metier: 'tanneur' },
  // Ce que prend le métier à tapisser (`RECETTES_FOUR.tapisserie`), pour dire ce qu'elle vaut.
  tapisserie: { materiaux: { fil: 10, teinture: 2 }, jours: 6, metier: 'tapissier' },
  peau_ours: { materiaux: { fourrures: 7, sel: 2 }, jours: 3, metier: 'tanneur' },
  cage_oiseau: { materiaux: { cuivre: 2, planches: 2, osier: 2 }, jours: 1.5, metier: 'forgeron' },
  instrument: { materiaux: { planches: 4, tissu: 1, plumes: 1, cire: 1 }, jours: 7, metier: 'menuisier' },
  // Une glace étamée. Au-delà, les objets de décor qui ont un vrai bâti de bois s'améliorent comme les autres meubles.
  miroir: { materiaux: { verre: 3, etain: 2, planches: 6, cuivre: 2 }, jours: 5, metier: 'menuisier', ouvrage: 0.9 },
  metier_tapisserie: { materiaux: { planches: 14, laine: 12, teinture: 6 }, jours: 13.5, metier: 'tapissier', ouvrage: 1 },
  horloge: { materiaux: { cuivre: 10, or: 1, planches: 8, bois_precieux: 3 }, jours: 25, metier: 'fondeur', ouvrage: 1.1 },
  // Le copiste est aussi enlumineur : c'est lui qui peint.
  portrait: { materiaux: { tissu: 4, teinture: 10, planches: 6, bois_precieux: 4 }, jours: 27, metier: 'copiste', ouvrage: 1.1 },
  armure: { materiaux: { fer: 6, acier: 10, cuir: 4, plumes: 4, marbre_poli: 4, or: 3 }, jours: 62, metier: 'forgeron' },
  buste: { materiaux: { marbre_poli: 16, or: 3, bronze: 6 }, jours: 42, metier: 'marbrier' },
  harpe: { materiaux: { bois_precieux: 16, or: 10, lapis_lazuli: 4, emeraude: 2, tissu: 3 }, jours: 50, metier: 'ebeniste' },
  // Les métaux et les belles pierres.
  garde_feu: { materiaux: { fer: 4, clous: 1 }, jours: 1.5, metier: 'forgeron' },
  chaudron_cuivre: { materiaux: { cuivre: 6, fer: 2, charbon: 2 }, jours: 2.5, metier: 'forgeron' },
  mortier_bronze: { materiaux: { bronze: 3, bois: 2 }, jours: 1.5, metier: 'fondeur' },
  pichets_etain: { materiaux: { etain: 4, planches: 3, clous: 1 }, jours: 2, metier: 'fondeur' },
  vaisselier_etain: { materiaux: { planches: 24, clous: 5, etain: 6, cire: 2 }, jours: 10, metier: 'menuisier', ouvrage: 2.2 },
  // La pierre creusée, et le plomb de son goulot.
  evier_gres: { materiaux: { gres: 20, planches: 10, clous: 2, plomb: 1 }, jours: 9.5, metier: 'tailleur_pierre', ouvrage: 2.2 },
  coutellerie_acier: { materiaux: { acier: 4, planches: 4, cire: 1 }, jours: 4, metier: 'forgeron', ouvrage: 0.88 },
  miroir_argent: { materiaux: { argent: 4, verre: 1, planches: 8, cire: 1 }, jours: 6, metier: 'orfevre', ouvrage: 1 },
  gueridon_marbre: { materiaux: { marbre_poli: 6, planches: 6, cuivre: 1, cire: 2 }, jours: 10, metier: 'marbrier', ouvrage: 2.2 },
  cheminee_calcaire: { materiaux: { calcaire: 50, pierre_taillee: 14, briques: 12, chaux: 12, fer: 6 }, jours: 22, metier: 'tailleur_pierre', ouvrage: 3.2 },
  aiguiere_argent: { materiaux: { argent: 9, planches: 8, bois_precieux: 2, tissu: 1 }, jours: 11, metier: 'orfevre', ouvrage: 1.1 },
  // Coque d'or, voile et vagues d'argent, nappe de velours.
  nef_or: { materiaux: { or: 8, argent: 2, lapis_lazuli: 1, planches: 8, bois_precieux: 2, tissu: 3, teinture: 2 }, jours: 22, metier: 'orfevre', ouvrage: 1.3 },
  // La forge : mêmes recettes que `FORGE` (`src/simulation/donnees/outils.ts`) ; un essai le vérifie.
  enclume: { materiaux: { fer: 3, bois: 2 }, jours: 1, metier: 'paysan' },
  ratelier_barres: { materiaux: { planches: 8, fer: 2 }, jours: 1.5, metier: 'menuisier' },
  ecrin_gemmes: { materiaux: { planches: 2, bois_precieux: 2, tissu: 1, argent: 1, or: 2 }, jours: 7.5, metier: 'ebeniste' },
  pupitre_copiste: { materiaux: { planches: 16, clous: 3, cuivre: 1, cire: 2 }, jours: 7, metier: 'menuisier' },
  bibliotheque: { materiaux: { planches: 30, clous: 6, cuivre: 1, cire: 2 }, jours: 9, metier: 'menuisier', ouvrage: 2.2 },
  etabli_orfevre: { materiaux: { planches: 18, clous: 4, cuir: 1, cuivre: 2, fer: 2 }, jours: 8, metier: 'menuisier' },
  coffret_etoiles: { materiaux: { argent: 6, lapis_lazuli: 2 }, jours: 10, metier: 'orfevre' },
  arbre_oiseaux: { materiaux: { or: 5, emeraude: 2 }, jours: 14, metier: 'orfevre' },
  oeuf_nid: { materiaux: { or: 6, lapis_lazuli: 2, diamant: 2 }, jours: 20, metier: 'orfevre' },
  couronne_fete: { materiaux: { or: 8, emeraude: 2, diamant: 3 }, jours: 25, metier: 'orfevre' },
  rouet: { materiaux: { planches: 6, clous: 1 }, jours: 2, metier: 'menuisier' },
  egouttoir: { materiaux: { planches: 5, osier: 1 }, jours: 1, metier: 'menuisier' },
  moule_chandelles: { materiaux: { planches: 2, fer: 1 }, jours: 0.5, metier: 'menuisier' },
  meule_bras: { materiaux: { pierre: 6, planches: 3 }, jours: 1.5, metier: 'tailleur_pierre' },
  cuve_biere: { materiaux: { briques: 8, cuivre: 4, planches: 4 }, jours: 3, metier: 'menuisier' },
  metier_tisser: { materiaux: { planches: 14, clous: 2 }, jours: 4, metier: 'menuisier' },
  // Les ciseaux et les aiguilles sont de fer.
  table_couture: { materiaux: { planches: 10, clous: 2, fer: 1 }, jours: 2.5, metier: 'menuisier' },
  ratelier_foin: { materiaux: { planches: 4, clous: 1 }, jours: 0.5, metier: 'menuisier' },
  soufflet_forge: { materiaux: { planches: 2, peaux: 1 }, jours: 0.5, metier: 'paysan' },
};

/**
 * Améliorer un meuble : ce qu'il faut pour passer de la finition d'avant à celle-ci, pour UNE part d'ouvrage (`ouvrage`).
 * Pour sauter plusieurs finitions, on paie chaque étape. Le bois brut est le point de départ : il n'a pas de recette.
 */
export const RECETTES_FINITIONS: Readonly<Record<Exclude<IdFinition, 'brut'>, Recette>> = {
  // L'huile de lin se presse avec des graines.
  huile: { materiaux: { graines_plants: 1 }, jours: 0.5, metier: 'menuisier' },
  // Peinture au lait : des pigments liés par du lait caillé.
  peint: { materiaux: { teinture: 1, lait: 1 }, jours: 0.75, metier: 'menuisier' },
  // Le vernis se tire de la résine du bois.
  verni: { materiaux: { teinture: 1, bois: 1 }, jours: 1, metier: 'menuisier' },
  cire: { materiaux: { cire: 2, cuivre: 1 }, jours: 1.5, metier: 'menuisier' },
  sculpte: { materiaux: { cire: 1, cuivre: 1 }, jours: 3.5, metier: 'ebeniste' },
  marquete: { materiaux: { bois_precieux: 2, cire: 1, cuivre: 1 }, jours: 5, metier: 'ebeniste' },
  dore: { materiaux: { or: 2 }, jours: 5, metier: 'doreur' },
  serti: { materiaux: { or: 3, lapis_lazuli: 1, emeraude: 0.5, diamant: 0.25 }, jours: 5.5, metier: 'orfevre' },
};

/** Meubles de pierre ou de métal (`amelioration: 'garniture'`) : on ne refait pas le meuble, on lui ajoute des accessoires. */
export type CranGarniture = 'sculpte' | 'marquete' | 'dore' | 'serti';
export type FamilleGarniture = 'cuisson' | 'bain' | 'lumiere' | 'tresor';
export type RecetteGarniture = Recette & { /** Ce qu'on ajoute, en quelques mots. */ nom: string };

/**
 * Garniture par famille, pour UNE part d'ouvrage. Chaque cran vaut la finition du même nom : même niveau, même place dans l'échelle.
 */
export const RECETTES_GARNITURES: Readonly<Record<FamilleGarniture, Readonly<Record<CranGarniture, RecetteGarniture>>>> = {
  cuisson: {
    sculpte: { nom: 'Ustensiles de fer et de cuivre, torchons, panier à bûches', materiaux: { fer: 2, cuivre: 3, tissu: 1, osier: 1 }, jours: 2.5, metier: 'forgeron' },
    marquete: { nom: 'Batterie de laiton, pots d’épices', materiaux: { cuivre: 5, fer: 2, charbon: 2, poterie: 4 }, jours: 5.5, metier: 'forgeron' },
    dore: { nom: 'Écu, flambeaux et garde-feu dorés', materiaux: { or: 2, fer: 3, cire: 2 }, jours: 6.5, metier: 'forgeron' },
    serti: { nom: 'Cadre d’or serti de pierres', materiaux: { or: 3, lapis_lazuli: 1, emeraude: 0.5, diamant: 0.25 }, jours: 5.5, metier: 'orfevre' },
  },
  bain: {
    sculpte: { nom: 'Linge de bain et flacons', materiaux: { tissu: 4, teinture: 2, verre: 2 }, jours: 2, metier: 'tailleur' },
    marquete: { nom: 'Voile brodé, bougies et bouquets', materiaux: { tissu: 4, teinture: 2, cire: 3, graines_plants: 1 }, jours: 5, metier: 'brodeur' },
    dore: { nom: 'Plateau d’argent à parfums, broderies d’or', materiaux: { or: 2, argent: 1, verre: 3, tissu: 3 }, jours: 2.5, metier: 'brodeur' },
    serti: { nom: 'Bord d’or serti de lapis et d’émeraudes', materiaux: { or: 3, lapis_lazuli: 1, emeraude: 1 }, jours: 5.5, metier: 'orfevre' },
  },
  lumiere: {
    sculpte: { nom: 'Napperon, verres de couleur', materiaux: { verre: 4, teinture: 1, cuivre: 1 }, jours: 2.25, metier: 'verrier' },
    marquete: { nom: 'Filets de laiton, guirlandes de perles de verre', materiaux: { verre: 6, cuivre: 4 }, jours: 4, metier: 'fondeur' },
    dore: { nom: 'Feuilles et pendeloques d’or', materiaux: { or: 2, verre: 3, cire: 2 }, jours: 3, metier: 'orfevre' },
    serti: { nom: 'Pendeloques d’or et de diamant', materiaux: { or: 3, diamant: 0.75 }, jours: 5.5, metier: 'orfevre' },
  },
  tresor: {
    sculpte: { nom: 'Appliques de laiton aux coins', materiaux: { fer: 2, cuivre: 3, charbon: 1 }, jours: 2.5, metier: 'forgeron' },
    marquete: { nom: 'Baguettes de laiton, doublure d’étoffe', materiaux: { fer: 5, cuivre: 5, charbon: 2, tissu: 2, teinture: 1 }, jours: 3, metier: 'forgeron' },
    dore: { nom: 'Fleurons et appliques d’or', materiaux: { or: 2, fer: 5 }, jours: 6, metier: 'forgeron' },
    serti: { nom: 'Pierres serties sur les ferrures', materiaux: { or: 3, lapis_lazuli: 1, emeraude: 0.5, diamant: 0.25 }, jours: 5.5, metier: 'orfevre' },
  },
};

/**
 * Garnitures royales : quatre meubles de niveau 9 reçoivent encore des accessoires, cran après cran (1 à 4 sur le dessin). Ce sont des
 * embellissements de fin de partie : ils ne changent PAS le niveau. Recettes pour le meuble entier, sans part d'ouvrage.
 */
export const RECETTES_GARNITURES_ROYALES: Readonly<Record<string, readonly RecetteGarniture[]>> = {
  cuisine_marbre: [
    { nom: 'Grande batterie de cuivre', materiaux: { cuivre: 40, fer: 10, tissu: 4 }, jours: 20, metier: 'forgeron' },
    { nom: 'Laitons, vaisselle d’argent, pots d’épices', materiaux: { cuivre: 40, argent: 6, poterie: 12 }, jours: 35, metier: 'fondeur' },
    { nom: 'Écu et flambeaux d’or', materiaux: { or: 14, fer: 10, cire: 6 }, jours: 20, metier: 'orfevre' },
    { nom: 'Frise de pierres précieuses', materiaux: { or: 18, lapis_lazuli: 4, emeraude: 3, diamant: 2 }, jours: 20, metier: 'orfevre' },
  ],
  bassin_marbre: [
    { nom: 'Linge brodé, potiches et nénuphars', materiaux: { tissu: 30, teinture: 10, verre: 10, poterie: 8 }, jours: 17, metier: 'brodeur' },
    { nom: 'Voiles, bouquets et bougies', materiaux: { tissu: 24, teinture: 10, cire: 10, graines_plants: 10 }, jours: 42, metier: 'brodeur' },
    { nom: 'Tapis brodé d’or et parfums', materiaux: { tissu: 20, teinture: 8, verre: 8, or: 12 }, jours: 23, metier: 'brodeur' },
    { nom: 'Bord d’or serti, au ras de l’eau', materiaux: { or: 16, lapis_lazuli: 8, emeraude: 4 }, jours: 22, metier: 'orfevre' },
  ],
  lustre_diamants: [
    { nom: 'Guirlande de feuillage et de roses', materiaux: { tissu: 10, teinture: 8, cuivre: 8 }, jours: 12, metier: 'tapissier' },
    { nom: 'Guirlandes de perles de verre', materiaux: { verre: 25, cuivre: 4 }, jours: 26, metier: 'verrier' },
    { nom: 'Pendeloques d’or et de cristal', materiaux: { or: 6, verre: 10, cire: 8 }, jours: 14, metier: 'orfevre' },
    { nom: 'Cascade de diamants', materiaux: { or: 7, diamant: 3 }, jours: 14, metier: 'orfevre' },
  ],
  trone: [
    { nom: 'Coussin de pied à glands d’or', materiaux: { tissu: 8, teinture: 4, plumes: 8, or: 1 }, jours: 12, metier: 'brodeur' },
    { nom: 'Deux grands candélabres', materiaux: { cuivre: 30, cire: 8 }, jours: 25, metier: 'fondeur' },
    { nom: 'Dais aux courtines brodées', materiaux: { tissu: 40, teinture: 16, or: 5 }, jours: 20, metier: 'brodeur' },
    { nom: 'Orbe et sceptre', materiaux: { or: 9, lapis_lazuli: 2, emeraude: 2, diamant: 2 }, jours: 14, metier: 'orfevre' },
  ],
};

// ---------------------------------------------------------------- Extérieur

export const RECETTES_EXTERIEUR: Readonly<Record<string, RecetteExterieur>> = {
  chene: { par: 'objet', materiaux: { graines_plants: 3, bois: 1 }, jours: 1, metier: 'jardinier' },
  arbre_bleu: { par: 'objet', materiaux: { graines_plants: 10, bois: 1 }, jours: 3.5, metier: 'jardinier' },
  buisson: { par: 'objet', materiaux: { graines_plants: 1 }, jours: 0.35, metier: 'jardinier' },
  massif_fleurs: { par: 'objet', materiaux: { graines_plants: 2, pierre: 3 }, jours: 0.5, metier: 'jardinier' },
  lampadaire: { par: 'objet', materiaux: { bois: 3, fer: 1, verre: 1, bougies: 1 }, jours: 1, metier: 'forgeron' },
  cloture_piquets: { par: 'metre', materiaux: { bois: 1.5 }, jours: 0.15, metier: 'charpentier' },
  muret_pierre: { par: 'metre', materiaux: { pierre: 5 }, jours: 0.35, metier: 'macon' },
  // Anciennes routes, qu'on ne bâtit plus (un chemin est un sol peint) : au mètre de long, sur toute leur largeur (3 m, 3,5 m, 4 m).
  route_terre: { par: 'metre', materiaux: { pierre: 0.5 }, jours: 0.35, metier: 'paysan' },
  route_gravier: { par: 'metre', materiaux: { pierre: 5 }, jours: 0.6, metier: 'carrier' },
  route_pavee: { par: 'metre', materiaux: { pierre_taillee: 8, sable: 4 }, jours: 1.5, metier: 'macon' },
  haie: { par: 'metre', materiaux: { graines_plants: 2 }, jours: 0.25, metier: 'jardinier' },

  bouleau: { par: 'objet', materiaux: { graines_plants: 2, bois: 1 }, jours: 1, metier: 'jardinier' },
  sapin: { par: 'objet', materiaux: { graines_plants: 2, bois: 1 }, jours: 1, metier: 'jardinier' },
  hetre: { par: 'objet', materiaux: { graines_plants: 3, bois: 1 }, jours: 1, metier: 'jardinier' },
  pin: { par: 'objet', materiaux: { graines_plants: 2, bois: 1 }, jours: 1, metier: 'jardinier' },
  saule: { par: 'objet', materiaux: { graines_plants: 3, bois: 1 }, jours: 1.25, metier: 'jardinier' },
  pommier: { par: 'objet', materiaux: { graines_plants: 4, bois: 1 }, jours: 1.5, metier: 'jardinier' },
  cerisier: { par: 'objet', materiaux: { graines_plants: 5, bois: 1 }, jours: 2, metier: 'jardinier' },
  olivier: { par: 'objet', materiaux: { graines_plants: 8, bois: 1 }, jours: 2.75, metier: 'jardinier' },
  fougere: { par: 'objet', materiaux: { graines_plants: 1 }, jours: 0.15, metier: 'jardinier' },
  herbes_hautes: { par: 'objet', materiaux: { graines_plants: 1 }, jours: 0.1, metier: 'jardinier' },
  roseaux: { par: 'objet', materiaux: { graines_plants: 1 }, jours: 0.15, metier: 'jardinier' },
  potager: { par: 'objet', materiaux: { graines_plants: 4, bois: 2 }, jours: 1, metier: 'jardinier' },
  bac_fleurs: { par: 'objet', materiaux: { graines_plants: 2, planches: 4, clous: 1 }, jours: 0.5, metier: 'jardinier' },
  rocher: { par: 'objet', materiaux: { pierre: 4 }, jours: 0.5, metier: 'carrier' },
  roses: { par: 'objet', materiaux: { graines_plants: 3 }, jours: 0.75, metier: 'jardinier' },
  lavande: { par: 'objet', materiaux: { graines_plants: 2 }, jours: 0.3, metier: 'jardinier' },
  tulipes: { par: 'objet', materiaux: { graines_plants: 3 }, jours: 0.4, metier: 'jardinier' },
  marguerites: { par: 'objet', materiaux: { graines_plants: 1 }, jours: 0.2, metier: 'jardinier' },
  tournesols: { par: 'objet', materiaux: { graines_plants: 1.5 }, jours: 0.25, metier: 'jardinier' },
  coquelicots: { par: 'objet', materiaux: { graines_plants: 1 }, jours: 0.2, metier: 'jardinier' },
  bordure_fleurs: { par: 'metre', materiaux: { graines_plants: 1, pierre: 1 }, jours: 0.25, metier: 'jardinier' },
  rang_vigne: { par: 'metre', materiaux: { graines_plants: 2, bois: 1 }, jours: 0.3, metier: 'jardinier' },

  // Mobilier urbain et lumières (fiches dans `mobilier.ts`)
  banc_jardin: { par: 'objet', materiaux: { bois: 6 }, jours: 1, metier: 'menuisier' },
  puits: { par: 'objet', materiaux: { pierre: 40, planches: 6, fer: 1 }, jours: 6, metier: 'macon' },
  abreuvoir: { par: 'objet', materiaux: { planches: 8, fer: 1 }, jours: 1.5, metier: 'menuisier' },
  // Cerclés d'osier : ni planches ni fer au niveau 1.
  tonneaux_caisses: { par: 'objet', materiaux: { bois: 10, osier: 3, paille: 1 }, jours: 2.5, metier: 'menuisier' },
  charrette: { par: 'objet', materiaux: { planches: 16, clous: 3, fer: 4 }, jours: 6, metier: 'charpentier' },
  etal: { par: 'objet', materiaux: { planches: 10, clous: 2, tissu: 4, teinture: 2 }, jours: 2, metier: 'menuisier' },
  panneau: { par: 'objet', materiaux: { bois: 2 }, jours: 0.5, metier: 'menuisier' },
  // Pancartes à texte libre
  pancarte_piquet: { par: 'objet', materiaux: { bois: 3 }, jours: 0.75, metier: 'menuisier' },
  pancarte_poteaux: { par: 'objet', materiaux: { bois: 2, planches: 8, clous: 2 }, jours: 1.25, metier: 'menuisier' },
  ecriteau_suspendu: { par: 'objet', materiaux: { bois: 3, planches: 5, clous: 1, fer: 2, teinture: 1 }, jours: 1.75, metier: 'forgeron' },
  // Une plaque de pierre sombre et de la craie : l'ardoise des toits n'est débloquée qu'au niveau 5.
  ardoise_chevalet: { par: 'objet', materiaux: { planches: 4, clous: 1, pierre: 2, chaux: 0.5 }, jours: 1.5, metier: 'menuisier' },
  pierre_gravee: { par: 'objet', materiaux: { pierre_taillee: 3, chaux: 0.5 }, jours: 4.5, metier: 'tailleur_pierre' },
  plaque_bronze: { par: 'objet', materiaux: { bronze: 6, pierre_taillee: 1 }, jours: 6, metier: 'fondeur' },
  banderole: { par: 'metre', materiaux: { bois: 0.5, tissu: 1, teinture: 0.5 }, jours: 0.3, metier: 'tailleur' },
  enseigne: { par: 'objet', materiaux: { planches: 2, fer: 2 }, jours: 1, metier: 'forgeron' },
  fontaine: { par: 'objet', materiaux: { pierre_taillee: 30, chaux: 6, cuivre: 2 }, jours: 15, metier: 'tailleur_pierre' },
  statue: { par: 'objet', materiaux: { pierre_taillee: 10, chaux: 1 }, jours: 25, metier: 'tailleur_pierre' },
  kiosque: { par: 'objet', materiaux: { planches: 40, clous: 10, pierre_taillee: 10, tuiles: 20 }, jours: 20, metier: 'charpentier' },
  // Aiguilles et chiffres argentés : l'or n'est débloqué qu'au niveau 7.
  horloge_publique: { par: 'objet', materiaux: { pierre_taillee: 20, fer: 8, bronze: 6, verre: 2, argent: 1 }, jours: 25, metier: 'forgeron' },
  torche_jardin: { par: 'objet', materiaux: { bois: 2, paille: 2 }, jours: 0.25, metier: 'paysan' },
  brasero: { par: 'objet', materiaux: { fer: 3, charbon: 2 }, jours: 1, metier: 'forgeron' },
  // Volets ajourés dans la pierre : le verre n'est pas débloqué au niveau 2.
  lanterne_jardin: { par: 'objet', materiaux: { pierre: 3, fer: 1, bougies: 1 }, jours: 0.75, metier: 'forgeron' },
  lanterne_murale: { par: 'objet', materiaux: { fer: 1, verre: 1, bougies: 1 }, jours: 0.9, metier: 'forgeron' },
  fanions: { par: 'metre', materiaux: { tissu: 0.5, teinture: 0.25 }, jours: 0.15, metier: 'tailleur' },
  guirlande_lanternes: { par: 'metre', materiaux: { fer: 0.5, verre: 0.5, bougies: 1 }, jours: 0.25, metier: 'forgeron' },
  palissade: { par: 'metre', materiaux: { bois: 4 }, jours: 0.3, metier: 'charpentier' },
  cloture_tressee: { par: 'metre', materiaux: { bois: 1, osier: 2 }, jours: 0.25, metier: 'vannier' },
  grille_fer: { par: 'metre', materiaux: { fer: 4, charbon: 2, pierre_taillee: 2 }, jours: 0.75, metier: 'forgeron' },

  // Ruches et serres
  ruche_paille: { par: 'objet', materiaux: { paille: 6, osier: 3, bois: 2 }, jours: 1, metier: 'vannier' },
  ruche_tronc: { par: 'objet', materiaux: { bois: 5, pierre: 1, osier: 1 }, jours: 1, metier: 'bucheron' },
  rucher_planches: { par: 'objet', materiaux: { planches: 26, clous: 4, teinture: 2 }, jours: 4, metier: 'menuisier' },
  petite_serre: { par: 'objet', materiaux: { verre: 9, planches: 16, pierre: 10, clous: 3, graines_plants: 4 }, jours: 6, metier: 'charpentier' },
  grande_serre: { par: 'objet', materiaux: { verre: 34, fer: 18, plomb: 5, pierre_taillee: 15, graines_plants: 10 }, jours: 20, metier: 'forgeron' },
  // Réserves du dehors : l'abri, le bac ou la perche, jamais ce qu'on y range. La paille de la meule est sa couverture.
  // Écrites une seule fois, avec leurs règles.
  epouvantail: { par: 'objet', ...RECETTES_OBJETS.epouvantail! },
  pierre_souvenir: { par: 'objet', ...RECETTES_OBJETS.pierre_souvenir! },
  meule_affuter: { par: 'objet', ...RECETTES_OBJETS.meule_affuter! },
  babillard: { par: 'objet', ...RECETTES_OBJETS.babillard! },
  fumoir: { par: 'objet', materiaux: { planches: 14, pierre: 8, clous: 2, fer: 1 }, jours: 2.5, metier: 'charpentier' },
  chevalet_sciage: { par: 'objet', materiaux: { bois: 4 }, jours: 0.5, metier: 'paysan' },
  hutte_branches: { par: 'objet', ...ABRIS.hutte_branches!.recette },
  bucher: { par: 'objet', materiaux: { bois: 10, paille: 3 }, jours: 1.5, metier: 'charpentier' },
  meule_foin: { par: 'objet', materiaux: { bois: 3, paille: 4 }, jours: 0.75, metier: 'paysan' },
  // Dix cases d'un coup : des piquets et des lattes, à la portée de n'importe qui dès le premier jour.
  aire_depot: { par: 'objet', materiaux: { bois: 30, planches: 6 }, jours: 1, metier: 'paysan' },
  aire_couverte: { par: 'objet', materiaux: { bois: 18, planches: 14, paille: 8 }, jours: 3, metier: 'charpentier' },
  depot_bois: { par: 'objet', materiaux: { bois: 24, planches: 44, clous: 8 }, jours: 7, metier: 'charpentier' },
  depot_pierre: { par: 'objet', materiaux: { pierre_taillee: 34, chaux: 6, planches: 16, tuiles: 14 }, jours: 14, metier: 'macon' },
  depot_marbre: { par: 'objet', materiaux: { marbre_poli: 30, pierre_taillee: 20, chaux: 8, planches: 16, ardoise: 14 }, jours: 28, metier: 'marbrier' },
  tas_pierres: { par: 'objet', materiaux: { bois: 2 }, jours: 0.5, metier: 'paysan' },
  tas_sable: { par: 'objet', materiaux: { bois: 3 }, jours: 0.5, metier: 'paysan' },
  // Meules et fours. La place, le mât et la terre de la meule : le bois à cuire s'y ajoute à chaque fournée (`src/simulation/donnees/fours.ts`).
  meule_charbon: { par: 'objet', materiaux: { bois: 2 }, jours: 0.25, metier: 'paysan' },
  meule_briques: { par: 'objet', materiaux: { argile: 4, bois: 1 }, jours: 0.25, metier: 'paysan' },
  bas_fourneau: { par: 'objet', materiaux: { argile: 20, pierre: 12 }, jours: 2, metier: 'paysan' },
  four_fondeur: { par: 'objet', materiaux: { briques: 24, argile: 10, pierre: 8, cuir: 1 }, jours: 5, metier: 'macon' },
  appentis_charbon: { par: 'objet', materiaux: { bois: 8, planches: 10, paille: 4 }, jours: 2, metier: 'charpentier' },
  parc_minerai: { par: 'objet', materiaux: { bois: 16 }, jours: 1.5, metier: 'paysan' },
  // Chapitre 5.
  poulailler: { par: 'objet', materiaux: { planches: 10, paille: 4, clous: 1 }, jours: 1, metier: 'menuisier' },
  mangeoire: { par: 'objet', materiaux: { planches: 4, clous: 1 }, jours: 0.5, metier: 'menuisier' },
  cuve_tanneur: { par: 'objet', materiaux: { planches: 12, fer: 2 }, jours: 2, metier: 'menuisier' },
  // Sans chaux, lui non plus : le même échange que pour le four de verrier.
  four_banal: { par: 'objet', materiaux: { pierre: 22, briques: 17 }, jours: 5, metier: 'macon' },
  banc_polisseur: { par: 'objet', materiaux: { pierre_taillee: 6, planches: 8, fer: 2 }, jours: 3, metier: 'tailleur_pierre' },
  pressoir: { par: 'objet', materiaux: { planches: 14, bois: 6, pierre: 6, fer: 2 }, jours: 4, metier: 'charpentier' },
  four_potier: { par: 'objet', materiaux: { pierre: 8, briques: 12, planches: 6 }, jours: 4, metier: 'macon' },
  // Sans chaux (décision du créateur) : un pays sur trois n'a pas de calcaire. Pierre et briques en plus, au même prix.
  four_verrier: { par: 'objet', materiaux: { pierre: 14, briques: 23, fer: 1 }, jours: 6, metier: 'macon' },
  moulin_eau: { par: 'objet', materiaux: { pierre: 50, planches: 50, clous: 10, fer: 6 }, jours: 24, metier: 'charpentier' },
  moulin_vent: { par: 'objet', materiaux: { pierre: 40, planches: 60, clous: 12, fer: 6, tissu: 10 }, jours: 26, metier: 'charpentier' },
  puits_fortune: { par: 'objet', materiaux: { pierre: 20, bois: 6 }, jours: 2.5, metier: 'paysan' },
  grenier_pilotis: { par: 'objet', materiaux: { bois: 20, planches: 30, pierre: 8, paille: 20, clous: 6 }, jours: 10, metier: 'charpentier' },
};

// ---------------------------------------------------------------- Maison

/** Au mètre de mur. Le côté extérieur est épais ; la cloison entre deux pièces est plus mince. */
export const RECETTES_MURS: Readonly<Record<string, { exterieur: Recette; cloison: Recette }>> = {
  bois: {
    exterieur: { materiaux: { bois: 4, pierre: 1 }, jours: 0.4, metier: 'charpentier' },
    cloison: { materiaux: { bois: 3 }, jours: 0.3, metier: 'charpentier' },
  },
  torchis: {
    exterieur: { materiaux: { argile: 3, paille: 2, osier: 2, bois: 1 }, jours: 0.3, metier: 'macon' },
    cloison: { materiaux: { argile: 2, paille: 1, osier: 1 }, jours: 0.25, metier: 'macon' },
  },
  colombages: {
    exterieur: { materiaux: { bois: 5, argile: 2, paille: 1, osier: 1 }, jours: 0.6, metier: 'charpentier' },
    cloison: { materiaux: { bois: 2.5, argile: 1.5, paille: 1, osier: 0.5 }, jours: 0.4, metier: 'charpentier' },
  },
  pierre: {
    exterieur: { materiaux: { pierre: 8, pierre_taillee: 2, chaux: 1 }, jours: 0.75, metier: 'macon' },
    cloison: { materiaux: { bois: 2, planches: 4, chaux: 1 }, jours: 0.5, metier: 'charpentier' },
  },
  brique: {
    exterieur: { materiaux: { briques: 8, pierre_taillee: 1, chaux: 2 }, jours: 0.9, metier: 'macon' },
    cloison: { materiaux: { briques: 4, chaux: 1 }, jours: 0.5, metier: 'macon' },
  },
  pierre_taille: {
    exterieur: { materiaux: { pierre_taillee: 14, chaux: 2.5 }, jours: 1.8, metier: 'macon' },
    cloison: { materiaux: { pierre_taillee: 6, chaux: 1 }, jours: 1, metier: 'macon' },
  },
  marbre: {
    exterieur: { materiaux: { marbre_poli: 10, pierre: 6, chaux: 3, or: 0.15 }, jours: 3, metier: 'tailleur_pierre' },
    cloison: { materiaux: { marbre_poli: 5, chaux: 1.5 }, jours: 1.5, metier: 'tailleur_pierre' },
  },
};

/** Au mètre carré. */
export const RECETTES_SOLS: Readonly<Record<string, Recette>> = {
  terre_battue: { materiaux: {}, jours: 0.1, metier: 'paysan' },
  gravier: { materiaux: { pierre: 1 }, jours: 0.2, metier: 'paysan' },
  bois: { materiaux: { planches: 4, clous: 0.5 }, jours: 0.2, metier: 'charpentier' },
  pierre: { materiaux: { pierre_taillee: 2.5, chaux: 0.5 }, jours: 0.25, metier: 'macon' },
  brique: { materiaux: { briques: 3, chaux: 0.5, sable: 1 }, jours: 0.3, metier: 'macon' },
  paves: { materiaux: { pierre_taillee: 2.5, sable: 2 }, jours: 0.4, metier: 'macon' },
  parquet: { materiaux: { planches: 6, clous: 0.5, cire: 0.5 }, jours: 0.7, metier: 'menuisier' },
  carreaux: { materiaux: { pierre_taillee: 2.5, briques: 2, chaux: 1 }, jours: 0.5, metier: 'macon' },
  damier: { materiaux: { pierre_taillee: 3, ardoise: 2, chaux: 1 }, jours: 1.1, metier: 'macon' },
  // L'émail : sable, plomb et cuivre fondus au four.
  carreaux_emailles: { materiaux: { briques: 2, sable: 1, plomb: 0.5, cuivre: 0.5, charbon: 1, chaux: 1 }, jours: 1.2, metier: 'potier' },
  parquet_panneaux: { materiaux: { planches: 10, clous: 0.5, cire: 1 }, jours: 1.25, metier: 'menuisier' },
  dalles_cabochons: { materiaux: { pierre_taillee: 3, ardoise: 1, chaux: 1 }, jours: 1.4, metier: 'tailleur_pierre' },
  marbre: { materiaux: { marbre_poli: 3, chaux: 1 }, jours: 0.8, metier: 'tailleur_pierre' },
  parquet_marquete: { materiaux: { planches: 5, bois_precieux: 1.5, cire: 1 }, jours: 1.3, metier: 'ebeniste' },
  mosaique_lapis: { materiaux: { lapis_lazuli: 0.8, or: 0.1, marbre_poli: 1, chaux: 1 }, jours: 3, metier: 'tailleur_pierre' },
  parquet_royal: { materiaux: { bois_precieux: 2.5, planches: 4, or: 0.15, cire: 1 }, jours: 2.2, metier: 'ebeniste' },
  marbre_couleurs: { materiaux: { marbre_poli: 4.5, chaux: 1.5, sable: 1 }, jours: 2, metier: 'marbrier' },
};

/** Au mètre carré couvert (mesuré au sol) ; la charpente et le débord sont compris. */
export const RECETTES_TOITS: Readonly<Record<string, Recette>> = {
  chaume: { materiaux: { paille: 6, bois: 0.5 }, jours: 0.2, metier: 'charpentier' },
  bardeaux: { materiaux: { planches: 4, clous: 0.5 }, jours: 0.2, metier: 'charpentier' },
  lauzes: { materiaux: { pierre: 5, bois: 2 }, jours: 0.3, metier: 'charpentier' },
  tuiles: { materiaux: { tuiles: 2, bois: 1, clous: 0.25 }, jours: 0.25, metier: 'charpentier' },
  // Plus de tuiles, cuites plus longtemps (le bois en plus) et posées en rangs serrés.
  tuiles_brunes: { materiaux: { tuiles: 2.75, bois: 2 }, jours: 0.3, metier: 'charpentier' },
  ardoise: { materiaux: { ardoise: 3, planches: 2, clous: 1 }, jours: 0.45, metier: 'charpentier' },
  // Le vernis est à base de plomb et de cuivre.
  tuiles_vernissees: { materiaux: { tuiles: 3, bois: 1.5, plomb: 0.5, cuivre: 0.25 }, jours: 0.5, metier: 'charpentier' },
  plomb: { materiaux: { plomb: 3, planches: 3, clous: 0.5 }, jours: 0.8, metier: 'forgeron' },
  cuivre: { materiaux: { cuivre: 4, planches: 4, clous: 0.5 }, jours: 1, metier: 'forgeron' },
  toit_dore: { materiaux: { ardoise: 4, or: 0.5, cuivre: 1, planches: 3, clous: 1 }, jours: 2, metier: 'charpentier' },
};

/** Portes et fenêtres, à la pièce : un prix par modèle (`style`), quelle que soit la largeur. */
export const RECETTES_OUVERTURES: Readonly<Record<string, Recette>> = {
  porte_planches: { materiaux: { bois: 4 }, jours: 0.75, metier: 'menuisier' },
  porte_cloutee: { materiaux: { planches: 6, clous: 2, fer: 1 }, jours: 1, metier: 'menuisier' },
  porte_chene: { materiaux: { planches: 10, clous: 2, fer: 2, pierre_taillee: 2 }, jours: 2.5, metier: 'menuisier' },
  porte_double: { materiaux: { planches: 18, clous: 4, fer: 2, cuivre: 2, pierre_taillee: 4 }, jours: 7, metier: 'menuisier' },
  porte_ferree: { materiaux: { planches: 22, clous: 4, fer: 4, or: 1, pierre_taillee: 6 }, jours: 10, metier: 'menuisier' },

  // Portillons, pour les murets : à niveau égal, moins cher qu'une porte de maison.
  portillon_lattes: { materiaux: { bois: 3 }, jours: 0.5, metier: 'menuisier' },
  portillon_barreaux: { materiaux: { planches: 6, clous: 1, fer: 1 }, jours: 1.75, metier: 'menuisier' },
  grille_forgee: { materiaux: { fer: 7, charbon: 3, pierre_taillee: 2 }, jours: 4, metier: 'forgeron' },

  volet_bois: { materiaux: { bois: 2 }, jours: 0.4, metier: 'menuisier' },
  toile_ciree: { materiaux: { bois: 2, tissu: 0.5, cire: 0.5 }, jours: 0.5, metier: 'menuisier' },
  fenetre_croisillons: { materiaux: { planches: 3, verre: 1 }, jours: 0.75, metier: 'menuisier' },
  fenetre_losanges: { materiaux: { planches: 3, verre: 2, plomb: 1 }, jours: 1.25, metier: 'verrier' },
  fenetre_saillie: { materiaux: { planches: 10, verre: 4, tuiles: 2, pierre_taillee: 2, tissu: 1, laine: 1, teinture: 0.5 }, jours: 3, metier: 'menuisier' },
  vitrail: { materiaux: { verre: 5, plomb: 4, teinture: 3, fer: 1, pierre_taillee: 4 }, jours: 8, metier: 'verrier' },
};

/**
 * Modèle compté pour une ouverture sans `style`. La fenêtre d'origine est celle à croisillons. La porte d'origine n'est aucun
 * des modèles, mais une porte de planches à un vantail : elle en prend le prix.
 */
export const OUVERTURES_PAR_DEFAUT = { porte: 'porte_planches', fenetre: 'fenetre_croisillons' } as const;

/** Un passage sans porte : le linteau et ses deux montants. Le mur derrière se compte plein, comme pour une porte. */
export const RECETTE_PASSAGE: Recette = { materiaux: { bois: 2 }, jours: 0.25, metier: 'charpentier' };

// ---------------------------------------------------------------- Dehors : murs bas, ponts, portails

/** Part du mur du dehors, dans la même matière, que coûte un mètre de muret (bas et mince, mais fondé) ou de rangée de poteaux. */
export const PART_MURET = 1 / 3;
export const PART_POTEAUX = 0.25;

/** Le pont lui-même, au mètre carré de tablier ; le sol qu'il porte s'ajoute à son prix habituel. */
export const RECETTES_PONTS: Readonly<Record<'bois' | 'pierre', Recette>> = {
  bois: { materiaux: { bois: 3, planches: 3, clous: 0.5 }, jours: 0.4, metier: 'charpentier' },
  pierre: { materiaux: { pierre: 12, pierre_taillee: 3, chaux: 2 }, jours: 1.2, metier: 'macon' },
};

/** Un portail se paie à la pièce, comme une porte : d'après la façon de son battant, quelle que soit sa largeur, poteaux compris. */
export type FaconPortail = 'perches' | 'lattes' | 'planches' | 'barreaux' | 'grille' | 'pieux' | 'claie';
export const RECETTES_PORTAILS: Readonly<Record<FaconPortail, Recette>> = {
  perches: { materiaux: { bois: 2 }, jours: 0.4, metier: 'charpentier' },
  // Les mêmes prix que les portillons de muret de la même façon.
  lattes: RECETTES_OUVERTURES.portillon_lattes!,
  barreaux: RECETTES_OUVERTURES.portillon_barreaux!,
  grille: RECETTES_OUVERTURES.grille_forgee!,
  planches: { materiaux: { planches: 6, clous: 1 }, jours: 0.75, metier: 'menuisier' },
  pieux: { materiaux: { bois: 5 }, jours: 0.6, metier: 'charpentier' },
  claie: { materiaux: { bois: 1, osier: 3 }, jours: 0.4, metier: 'vannier' },
};
/** Les trois façons de portail de chaque clôture, pour chacun de ses modèles : le même tableau que le dessin (`rendu/exterieur/portails.ts`). */
export const FACONS_PORTAIL: Readonly<Record<string, readonly (readonly [FaconPortail, FaconPortail, FaconPortail])[]>> = {
  cloture_piquets: [['perches', 'lattes', 'planches'], ['lattes', 'perches', 'planches']],
  muret_pierre: [['lattes', 'barreaux', 'grille']],
  haie: [['lattes', 'barreaux', 'grille']],
  palissade: [['pieux', 'planches', 'perches'], ['planches', 'pieux', 'perches']],
  cloture_tressee: [['claie', 'lattes', 'perches']],
  grille_fer: [['grille', 'barreaux', 'planches']],
};

// ---------------------------------------------------------------- En attente

/**
 * Recettes écrites avant la fiche de l'objet. Le calcul les connaît déjà ; quand la fiche arrive dans les données,
 * déplacer la recette dans la liste normale. `niveau` et `famille` sont ceux qu'on attend de la fiche.
 */
export const EN_ATTENTE: {
  readonly meubles: Readonly<Record<string, RecetteMeuble & { niveau: number; famille: string }>>;
  readonly exterieur: Readonly<Record<string, RecetteExterieur & { niveau: number }>>;
} = {
  meubles: {},
  exterieur: {},
};
