import type { IdMetier } from './metiers';
import type { IdRessource } from './ressources';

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
  /** Bâtiment à construire d'abord (clé de `BATIMENTS`). */
  batiment?: string;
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
}

export interface RecetteExterieur extends Recette {
  /** Par objet posé, ou par mètre tracé. */
  par: 'objet' | 'metre';
}

/** Part des matériaux rendue par une démolition. */
export const TAUX_DEMOLITION = 0.5;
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

  farine: { materiaux: { ble: 4 }, jours: 0.25, metier: 'meunier', produit: 1, atelier: 'Moulin' },
  pain: { materiaux: { farine: 1, bois: 1 }, jours: 0.5, metier: 'boulanger', produit: 10, atelier: 'Boulangerie' },
  fromage: { materiaux: { lait: 3 }, jours: 0.25, metier: 'eleveur', produit: 1, atelier: 'Laiterie' },
  biere: { materiaux: { ble: 3, bois: 1 }, jours: 0.5, metier: 'brasseur', produit: 2, atelier: 'Brasserie' },
  vin: { materiaux: { fruits: 4 }, jours: 0.5, metier: 'vigneron', produit: 2, atelier: 'Pressoir' },
  poisson_fume: { materiaux: { poisson: 2, bois: 1, sel: 0.5 }, jours: 0.25, metier: 'pecheur', produit: 2, atelier: 'Fumoir' },
  // Graines, chauffage et vitres à remplacer.
  legumes_serre: { materiaux: { graines_plants: 2, charbon: 1, verre: 0.25 }, jours: 1, metier: 'jardinier', produit: 2, atelier: 'Serre', batiment: 'serre' },

  // Élevage : le fourrage nourrit les bêtes, aucune ressource ne représente l'animal lui-même.
  lait: { materiaux: { fourrage: 4 }, jours: 0.5, metier: 'eleveur', produit: 3, atelier: 'Étable' },
  laine: { materiaux: { fourrage: 9 }, jours: 1, metier: 'eleveur', produit: 4, atelier: 'Bergerie' },
  plumes: { materiaux: { ble: 2, fourrage: 2 }, jours: 0.5, metier: 'eleveur', produit: 2, atelier: 'Basse-cour' },

  outils: { materiaux: { bois: 1, fer: 1, charbon: 1 }, jours: 0.5, metier: 'forgeron', produit: 1, atelier: 'Forge' },
  tissu: { materiaux: { laine: 2 }, jours: 0.5, metier: 'tisserand', produit: 2, atelier: 'Tissage' },
  vetements: { materiaux: { tissu: 2 }, jours: 1, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  cuir: { materiaux: { peaux: 2 }, jours: 0.5, metier: 'tanneur', produit: 2, atelier: 'Tannerie' },
  tapis: { materiaux: { tissu: 3, laine: 3, teinture: 1 }, jours: 2, metier: 'tisserand', produit: 3, atelier: 'Tissage' },
  meubles: { materiaux: { planches: 6, clous: 1 }, jours: 1.5, metier: 'menuisier', produit: 1, atelier: 'Menuiserie' },
  poterie: { materiaux: { argile: 2, bois: 1 }, jours: 0.5, metier: 'potier', produit: 4, atelier: 'Poterie' },
  // Chandelles de suif avec une mèche de laine. Les bougies de cire se font avec le chandelier qui les porte.
  bougies: { materiaux: { suif: 4, laine: 1 }, jours: 0.25, metier: 'cirier', produit: 8, atelier: 'Chandellerie' },
  livres: { materiaux: { cuir: 2 }, jours: 4, metier: 'copiste', produit: 1, atelier: 'Atelier d’écriture' },
} satisfies Partial<Record<IdRessource, Transformation>>;

/** Les trois sortes de bijoux, de la moins chère à la plus chère. */
export const SORTES_BIJOUX = {
  lapis_lazuli: { nom: 'Bijou au lapis-lazuli', niveau: 7, materiaux: { or: 1, lapis_lazuli: 1 }, jours: 2, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  emeraude: { nom: 'Bijou à l’émeraude', niveau: 7, materiaux: { or: 1, emeraude: 1 }, jours: 3, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
  diamant: { nom: 'Bijou au diamant', niveau: 8, materiaux: { or: 1, diamant: 1 }, jours: 5, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
} as const satisfies Record<string, Transformation & { nom: string; niveau: number }>;

/** Une recette par ressource fabriquée seule. La ressource « bijoux », sans précision, vaut la sorte la moins chère. */
export const TRANSFORMATIONS: Readonly<Record<keyof typeof transformations | 'bijoux', Transformation>> = { ...transformations, bijoux: SORTES_BIJOUX.lapis_lazuli };

// ---------------------------------------------------------------- Bâtiments de production

/** Bâtiments qui ne se dessinent pas pièce par pièce : une recette pour l'ensemble. */
export const BATIMENTS: Readonly<Record<string, Recette & { nom: string; niveau: number; /** En mètres carrés. */ surface: number }>> = {
  serre: { nom: 'Serre', niveau: 5, surface: 20, materiaux: { verre: 60, plomb: 12, planches: 40, clous: 8, pierre_taillee: 20, chaux: 6 }, jours: 30, metier: 'charpentier' },
};

// ---------------------------------------------------------------- Meubles (les modèles d'un meuble partagent sa recette)

export const RECETTES_MEUBLES: Readonly<Record<string, RecetteMeuble>> = {
  paillasse: { materiaux: { paille: 12, bois: 3 }, jours: 1.5, metier: 'paysan' },
  lit_planches: { materiaux: { planches: 10, clous: 2, tissu: 1, paille: 8 }, jours: 2.5, metier: 'menuisier' },
  lit_bois: { materiaux: { planches: 16, clous: 3, tissu: 4, laine: 6, teinture: 1 }, jours: 5.5, metier: 'menuisier' },
  lit_sculpte: { materiaux: { planches: 22, clous: 4, tissu: 8, laine: 4, plumes: 6, teinture: 3 }, jours: 11, metier: 'menuisier' },

  panier: { materiaux: { osier: 4 }, jours: 0.5, metier: 'vannier' },
  coffre: { materiaux: { planches: 6, clous: 2, fer: 1 }, jours: 1.5, metier: 'menuisier' },
  tonneau: { materiaux: { planches: 6, fer: 1 }, jours: 1.5, metier: 'menuisier' },
  etagere: { materiaux: { planches: 10, clous: 2, poterie: 3 }, jours: 2.25, metier: 'menuisier' },
  armoire: { materiaux: { planches: 20, clous: 4, fer: 2 }, jours: 6, metier: 'menuisier' },

  foyer: { materiaux: { pierre: 5, bois: 3 }, jours: 0.5, metier: 'paysan' },
  atre_pierre: { materiaux: { pierre: 20, argile: 6, fer: 1 }, jours: 2.5, metier: 'macon' },
  four_pain: { materiaux: { pierre: 14, briques: 10, chaux: 3 }, jours: 4, metier: 'macon' },
  four_double: { materiaux: { pierre: 20, briques: 20, chaux: 6, fer: 2 }, jours: 7, metier: 'macon' },

  souche: { materiaux: { bois: 2 }, jours: 0.25, metier: 'bucheron' },
  treteaux: { materiaux: { planches: 6, clous: 1 }, jours: 1, metier: 'menuisier' },
  table_bois: { materiaux: { planches: 10, clous: 2 }, jours: 3, metier: 'menuisier' },
  table_ciree: { materiaux: { planches: 14, clous: 3, cire: 2 }, jours: 5.5, metier: 'menuisier' },

  buche: { materiaux: { bois: 1 }, jours: 0.1, metier: 'bucheron' },
  tabouret: { materiaux: { planches: 2 }, jours: 0.5, metier: 'menuisier' },
  banc: { materiaux: { planches: 4, clous: 1 }, jours: 0.75, metier: 'menuisier' },
  chaise: { materiaux: { planches: 4, clous: 1, paille: 2 }, jours: 1.25, metier: 'menuisier' },
  banc_coussins: { materiaux: { planches: 8, clous: 2, tissu: 3, laine: 3, teinture: 1 }, jours: 2.25, metier: 'menuisier' },

  tablette: { materiaux: { bois: 2 }, jours: 0.5, metier: 'paysan' },
  ecritoire: { materiaux: { planches: 4, clous: 1 }, jours: 1.25, metier: 'menuisier' },
  bureau_simple: { materiaux: { planches: 10, clous: 2 }, jours: 3.25, metier: 'menuisier' },
  comptoir: { materiaux: { planches: 18, clous: 4, fer: 1 }, jours: 5, metier: 'menuisier' },

  seau: { materiaux: { bois: 2 }, jours: 0.5, metier: 'menuisier' },
  bassine: { materiaux: { planches: 4, fer: 1 }, jours: 0.75, metier: 'menuisier' },
  baquet: { materiaux: { planches: 10, fer: 2, tissu: 1 }, jours: 2, metier: 'menuisier' },
  baignoire_bois: { materiaux: { planches: 18, fer: 4, tissu: 2 }, jours: 5, metier: 'menuisier' },

  // Au niveau 1, une mèche de fortune : paille et bois résineux.
  bougie: { materiaux: { bois: 1, paille: 1 }, jours: 0.25, metier: 'paysan' },
  torche: { materiaux: { bois: 1, fer: 1, suif: 1 }, jours: 0.25, metier: 'forgeron' },
  lanterne: { materiaux: { fer: 1, verre: 1, bougies: 1 }, jours: 0.75, metier: 'forgeron' },
  // Bougies de cire comprises.
  chandelier: { materiaux: { cuivre: 2, cire: 3 }, jours: 2, metier: 'forgeron' },

  tapis: { par: 'metre_carre', materiaux: { tapis: 1 }, jours: 0.1, metier: 'tisserand' },
  plante_pot: { materiaux: { poterie: 2, graines_plants: 1 }, jours: 0.5, metier: 'jardinier' },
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
  haie: { par: 'metre', materiaux: { graines_plants: 2 }, jours: 0.25, metier: 'jardinier' },

  bouleau: { par: 'objet', materiaux: { graines_plants: 2, bois: 1 }, jours: 1, metier: 'jardinier' },
  sapin: { par: 'objet', materiaux: { graines_plants: 2, bois: 1 }, jours: 1, metier: 'jardinier' },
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
  enseigne: { par: 'objet', materiaux: { planches: 2, fer: 2 }, jours: 1, metier: 'forgeron' },
  fontaine: { par: 'objet', materiaux: { pierre_taillee: 30, chaux: 6, cuivre: 2 }, jours: 15, metier: 'tailleur_pierre' },
  statue: { par: 'objet', materiaux: { pierre_taillee: 10, chaux: 1 }, jours: 25, metier: 'tailleur_pierre' },
  kiosque: { par: 'objet', materiaux: { planches: 40, clous: 10, pierre_taillee: 10, tuiles: 20 }, jours: 20, metier: 'charpentier' },
  horloge_publique: { par: 'objet', materiaux: { pierre_taillee: 20, fer: 8, cuivre: 6, verre: 2, or: 0.5 }, jours: 25, metier: 'forgeron' },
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
    exterieur: { materiaux: { pierre: 8, pierre_taillee: 2, chaux: 2 }, jours: 1, metier: 'macon' },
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
  bois: { materiaux: { planches: 4, clous: 0.5 }, jours: 0.2, metier: 'charpentier' },
  pierre: { materiaux: { pierre_taillee: 2.5, chaux: 0.5 }, jours: 0.25, metier: 'macon' },
  brique: { materiaux: { briques: 3, chaux: 0.5, sable: 1 }, jours: 0.3, metier: 'macon' },
  parquet: { materiaux: { planches: 6, clous: 0.5, cire: 0.5 }, jours: 0.7, metier: 'menuisier' },
  carreaux: { materiaux: { pierre_taillee: 2.5, briques: 2, chaux: 1 }, jours: 0.5, metier: 'macon' },
  damier: { materiaux: { pierre_taillee: 3, ardoise: 2, chaux: 1 }, jours: 1.1, metier: 'macon' },
  // L'émail : sable, plomb et cuivre fondus au four.
  carreaux_emailles: { materiaux: { briques: 2, sable: 1, plomb: 0.5, cuivre: 0.5, charbon: 1, chaux: 1 }, jours: 1.2, metier: 'potier' },
  marbre: { materiaux: { marbre_poli: 3, chaux: 1 }, jours: 0.8, metier: 'tailleur_pierre' },
  mosaique_lapis: { materiaux: { lapis_lazuli: 0.8, or: 0.1, marbre_poli: 1, chaux: 1 }, jours: 3, metier: 'tailleur_pierre' },
};

/** Au mètre carré couvert (mesuré au sol) ; la charpente et le débord sont compris. */
export const RECETTES_TOITS: Readonly<Record<string, Recette>> = {
  chaume: { materiaux: { paille: 6, bois: 0.5 }, jours: 0.2, metier: 'charpentier' },
  bardeaux: { materiaux: { planches: 4, clous: 0.5 }, jours: 0.2, metier: 'charpentier' },
  tuiles_brunes: { materiaux: { tuiles: 1.5, bois: 1.5 }, jours: 0.25, metier: 'charpentier' },
  lauzes: { materiaux: { pierre: 5, bois: 2 }, jours: 0.3, metier: 'charpentier' },
  tuiles: { materiaux: { tuiles: 2.5, bois: 1, clous: 0.25 }, jours: 0.25, metier: 'charpentier' },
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
