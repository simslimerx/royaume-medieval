import type { IdMetier } from './metiers';
import type { IdFabriquee, IdRessource } from './ressources';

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
}

export interface RecetteExterieur extends Recette {
  /** Par objet posé, ou par mètre tracé. */
  par: 'objet' | 'metre';
  /** Plantes : le plant ou les graines. Aucune ressource ne les représente, leur valeur est le temps du jardinier qui les élève. */
  plant?: string;
}

/** Part des matériaux rendue par une démolition. */
export const TAUX_DEMOLITION = 0.5;
/** Ouvriers sur un chantier quand rien n'est précisé. */
export const OUVRIERS_HABITUELS = 2;

// ---------------------------------------------------------------- Chaînes de transformation

export const TRANSFORMATIONS: Readonly<Record<IdFabriquee, Transformation>> = {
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
  // Le blé et les légumes nourrissent les bêtes : aucune ressource ne représente l'animal lui-même.
  viande: { materiaux: { ble: 3, legumes: 2 }, jours: 0.5, metier: 'eleveur', produit: 2, atelier: 'Boucherie' },
  poisson_fume: { materiaux: { poisson: 2, bois: 1 }, jours: 0.25, metier: 'pecheur', produit: 2, atelier: 'Fumoir' },

  outils: { materiaux: { bois: 1, fer: 1, charbon: 1 }, jours: 0.5, metier: 'forgeron', produit: 1, atelier: 'Forge' },
  tissu: { materiaux: { laine: 2 }, jours: 0.5, metier: 'tisserand', produit: 2, atelier: 'Tissage' },
  vetements: { materiaux: { tissu: 2 }, jours: 1, metier: 'tailleur', produit: 1, atelier: 'Atelier de couture' },
  cuir: { materiaux: { peaux: 2 }, jours: 0.5, metier: 'tanneur', produit: 2, atelier: 'Tannerie' },
  tapis: { materiaux: { tissu: 2, laine: 2 }, jours: 2, metier: 'tisserand', produit: 1, atelier: 'Tissage' },
  meubles: { materiaux: { planches: 6, clous: 1 }, jours: 1.5, metier: 'menuisier', produit: 1, atelier: 'Menuiserie' },
  poterie: { materiaux: { argile: 2, bois: 1 }, jours: 0.5, metier: 'potier', produit: 4, atelier: 'Poterie' },
  // Chandelles de suif (graisse de la viande) avec une mèche de laine.
  bougies: { materiaux: { viande: 1, laine: 1 }, jours: 0.25, metier: 'cirier', produit: 8, atelier: 'Chandellerie' },
  livres: { materiaux: { cuir: 2 }, jours: 4, metier: 'copiste', produit: 1, atelier: 'Atelier d’écriture' },
  bijoux: { materiaux: { or: 1, emeraude: 1 }, jours: 3, metier: 'orfevre', produit: 1, atelier: 'Orfèvrerie' },
};

// ---------------------------------------------------------------- Meubles (les modèles d'un meuble partagent sa recette)

export const RECETTES_MEUBLES: Readonly<Record<string, Recette>> = {
  paillasse: { materiaux: { ble: 6, bois: 3 }, jours: 1, metier: 'paysan' },
  lit_planches: { materiaux: { planches: 10, clous: 2, tissu: 1, ble: 4 }, jours: 2.5, metier: 'menuisier' },
  lit_bois: { materiaux: { planches: 16, clous: 3, tissu: 4, laine: 6 }, jours: 6, metier: 'menuisier' },
  lit_sculpte: { materiaux: { planches: 22, clous: 4, tissu: 8, laine: 8 }, jours: 11, metier: 'menuisier' },

  panier: { materiaux: { bois: 3 }, jours: 0.5, metier: 'vannier' },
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
  table_ciree: { materiaux: { planches: 14, clous: 3, bougies: 4 }, jours: 5.5, metier: 'menuisier' },

  buche: { materiaux: { bois: 1 }, jours: 0.1, metier: 'bucheron' },
  tabouret: { materiaux: { planches: 2 }, jours: 0.5, metier: 'menuisier' },
  banc: { materiaux: { planches: 4, clous: 1 }, jours: 0.75, metier: 'menuisier' },
  chaise: { materiaux: { planches: 4, clous: 1, ble: 2 }, jours: 1.25, metier: 'menuisier' },
  banc_coussins: { materiaux: { planches: 8, clous: 2, tissu: 3, laine: 3 }, jours: 2.25, metier: 'menuisier' },

  tablette: { materiaux: { bois: 2 }, jours: 0.5, metier: 'paysan' },
  ecritoire: { materiaux: { planches: 4, clous: 1 }, jours: 1.25, metier: 'menuisier' },
  bureau_simple: { materiaux: { planches: 10, clous: 2 }, jours: 3.25, metier: 'menuisier' },
  comptoir: { materiaux: { planches: 18, clous: 4, fer: 1 }, jours: 5, metier: 'menuisier' },

  seau: { materiaux: { bois: 2 }, jours: 0.5, metier: 'menuisier' },
  bassine: { materiaux: { planches: 4, fer: 1 }, jours: 0.75, metier: 'menuisier' },
  baquet: { materiaux: { planches: 10, fer: 2, tissu: 1 }, jours: 2, metier: 'menuisier' },
  baignoire_bois: { materiaux: { planches: 18, fer: 4, tissu: 2 }, jours: 5, metier: 'menuisier' },

  // Mèche de paille et bois résineux : le suif et la laine d'une vraie bougie ne sont pas débloqués au niveau 1.
  bougie: { materiaux: { bois: 1, ble: 1 }, jours: 0.25, metier: 'paysan' },
  torche: { materiaux: { bois: 1, fer: 1 }, jours: 0.25, metier: 'forgeron' },
  lanterne: { materiaux: { fer: 1, verre: 1, bougies: 1 }, jours: 0.75, metier: 'forgeron' },
  chandelier: { materiaux: { cuivre: 2, bougies: 6 }, jours: 2, metier: 'forgeron' },

  tapis: { materiaux: { tapis: 1 }, jours: 0.25, metier: 'tisserand' },
  plante_pot: { materiaux: { poterie: 2 }, jours: 0.5, metier: 'jardinier' },
};

// ---------------------------------------------------------------- Extérieur

export const RECETTES_EXTERIEUR: Readonly<Record<string, RecetteExterieur>> = {
  chene: { par: 'objet', plant: 'jeune chêne', materiaux: { bois: 1 }, jours: 1.5, metier: 'jardinier' },
  arbre_bleu: { par: 'objet', plant: 'jeune arbre bleu', materiaux: { bois: 1 }, jours: 5, metier: 'jardinier' },
  buisson: { par: 'objet', plant: 'jeune buisson', materiaux: {}, jours: 0.5, metier: 'jardinier' },
  massif_fleurs: { par: 'objet', plant: 'graines de fleurs', materiaux: { pierre: 3 }, jours: 0.75, metier: 'jardinier' },
  lampadaire: { par: 'objet', materiaux: { bois: 3, fer: 1, verre: 1, bougies: 1 }, jours: 1, metier: 'forgeron' },
  cloture_piquets: { par: 'metre', materiaux: { bois: 1.5 }, jours: 0.15, metier: 'charpentier' },
  muret_pierre: { par: 'metre', materiaux: { pierre: 5 }, jours: 0.35, metier: 'macon' },
  haie: { par: 'metre', plant: 'plants de haie', materiaux: {}, jours: 0.5, metier: 'jardinier' },

  bouleau: { par: 'objet', plant: 'jeune bouleau', materiaux: { bois: 1 }, jours: 1.25, metier: 'jardinier' },
  sapin: { par: 'objet', plant: 'jeune sapin', materiaux: { bois: 1 }, jours: 1.25, metier: 'jardinier' },
  saule: { par: 'objet', plant: 'jeune saule', materiaux: { bois: 1 }, jours: 1.75, metier: 'jardinier' },
  pommier: { par: 'objet', plant: 'jeune pommier', materiaux: { bois: 1 }, jours: 2.25, metier: 'jardinier' },
  cerisier: { par: 'objet', plant: 'jeune cerisier', materiaux: { bois: 1 }, jours: 2.75, metier: 'jardinier' },
  olivier: { par: 'objet', plant: 'jeune olivier', materiaux: { bois: 1 }, jours: 4, metier: 'jardinier' },
  fougere: { par: 'objet', plant: 'jeune fougère', materiaux: {}, jours: 0.25, metier: 'jardinier' },
  herbes_hautes: { par: 'objet', plant: 'graines d’herbe', materiaux: {}, jours: 0.2, metier: 'jardinier' },
  roseaux: { par: 'objet', plant: 'plants de roseaux', materiaux: {}, jours: 0.25, metier: 'jardinier' },
  potager: { par: 'objet', plant: 'graines potagères', materiaux: { legumes: 1, bois: 2 }, jours: 1, metier: 'jardinier' },
  bac_fleurs: { par: 'objet', plant: 'plants fleuris', materiaux: { planches: 4, clous: 1 }, jours: 0.75, metier: 'jardinier' },
  rocher: { par: 'objet', materiaux: { pierre: 4 }, jours: 0.5, metier: 'carrier' },
  roses: { par: 'objet', plant: 'plants de rosiers', materiaux: {}, jours: 1.25, metier: 'jardinier' },
  lavande: { par: 'objet', plant: 'plants de lavande', materiaux: {}, jours: 0.6, metier: 'jardinier' },
  tulipes: { par: 'objet', plant: 'bulbes de tulipes', materiaux: {}, jours: 0.9, metier: 'jardinier' },
  marguerites: { par: 'objet', plant: 'graines de marguerites', materiaux: {}, jours: 0.3, metier: 'jardinier' },
  tournesols: { par: 'objet', plant: 'graines de tournesols', materiaux: {}, jours: 0.5, metier: 'jardinier' },
  coquelicots: { par: 'objet', plant: 'graines de coquelicots', materiaux: {}, jours: 0.3, metier: 'jardinier' },
  bordure_fleurs: { par: 'metre', plant: 'plants fleuris', materiaux: { pierre: 1 }, jours: 0.4, metier: 'jardinier' },
  rang_vigne: { par: 'metre', plant: 'plants de vigne', materiaux: { bois: 1 }, jours: 0.5, metier: 'jardinier' },

  // Mobilier urbain et lumières (fiches dans `mobilier.ts`)
  banc_jardin: { par: 'objet', materiaux: { bois: 6 }, jours: 1, metier: 'menuisier' },
  puits: { par: 'objet', materiaux: { pierre: 40, planches: 6, fer: 1 }, jours: 6, metier: 'macon' },
  abreuvoir: { par: 'objet', materiaux: { planches: 8, fer: 1 }, jours: 1.5, metier: 'menuisier' },
  // Tout en bois, cerclé d'osier : ni planches ni fer au niveau 1.
  tonneaux_caisses: { par: 'objet', materiaux: { bois: 12 }, jours: 2.5, metier: 'menuisier' },
  charrette: { par: 'objet', materiaux: { planches: 16, clous: 3, fer: 4 }, jours: 6, metier: 'charpentier' },
  etal: { par: 'objet', materiaux: { planches: 10, clous: 2, tissu: 4 }, jours: 2, metier: 'menuisier' },
  panneau: { par: 'objet', materiaux: { bois: 2 }, jours: 0.5, metier: 'menuisier' },
  enseigne: { par: 'objet', materiaux: { planches: 2, fer: 2 }, jours: 1, metier: 'forgeron' },
  fontaine: { par: 'objet', materiaux: { pierre_taillee: 30, chaux: 6, cuivre: 2 }, jours: 15, metier: 'tailleur_pierre' },
  statue: { par: 'objet', materiaux: { pierre_taillee: 10, chaux: 1 }, jours: 25, metier: 'tailleur_pierre' },
  kiosque: { par: 'objet', materiaux: { planches: 40, clous: 10, pierre_taillee: 10, tuiles: 20 }, jours: 20, metier: 'charpentier' },
  horloge_publique: { par: 'objet', materiaux: { pierre_taillee: 20, fer: 8, cuivre: 6, verre: 2 }, jours: 25, metier: 'forgeron' },
  torche_jardin: { par: 'objet', materiaux: { bois: 2, ble: 1 }, jours: 0.25, metier: 'paysan' },
  brasero: { par: 'objet', materiaux: { fer: 3, charbon: 2 }, jours: 1, metier: 'forgeron' },
  // Volets ajourés dans la pierre : le verre n'est pas débloqué au niveau 2.
  lanterne_jardin: { par: 'objet', materiaux: { pierre: 3, fer: 1, bougies: 1 }, jours: 0.75, metier: 'forgeron' },
  lanterne_murale: { par: 'objet', materiaux: { fer: 1, verre: 1, bougies: 1 }, jours: 0.9, metier: 'forgeron' },
  fanions: { par: 'metre', materiaux: { tissu: 0.5 }, jours: 0.15, metier: 'tailleur' },
  guirlande_lanternes: { par: 'metre', materiaux: { fer: 0.5, verre: 0.5, bougies: 1 }, jours: 0.25, metier: 'forgeron' },
  palissade: { par: 'metre', materiaux: { bois: 4 }, jours: 0.3, metier: 'charpentier' },
  cloture_tressee: { par: 'metre', materiaux: { bois: 2 }, jours: 0.25, metier: 'vannier' },
  grille_fer: { par: 'metre', materiaux: { fer: 4, charbon: 2, pierre_taillee: 2 }, jours: 0.75, metier: 'forgeron' },
};

// ---------------------------------------------------------------- Maison

/** Au mètre de mur. Le côté extérieur est épais ; la cloison entre deux pièces est plus mince. */
export const RECETTES_MURS: Readonly<Record<string, { exterieur: Recette; cloison: Recette }>> = {
  bois: {
    exterieur: { materiaux: { bois: 4, pierre: 1 }, jours: 0.4, metier: 'charpentier' },
    cloison: { materiaux: { bois: 3 }, jours: 0.3, metier: 'charpentier' },
  },
  pierre: {
    exterieur: { materiaux: { pierre: 8, pierre_taillee: 2, chaux: 2 }, jours: 1, metier: 'macon' },
    cloison: { materiaux: { bois: 2, planches: 4, chaux: 1 }, jours: 0.5, metier: 'charpentier' },
  },
};

/** Au mètre carré. */
export const RECETTES_SOLS: Readonly<Record<string, Recette>> = {
  terre_battue: { materiaux: {}, jours: 0.1, metier: 'paysan' },
  bois: { materiaux: { planches: 4, clous: 0.5 }, jours: 0.2, metier: 'charpentier' },
  pierre: { materiaux: { pierre_taillee: 2.5, chaux: 0.5 }, jours: 0.25, metier: 'macon' },
  brique: { materiaux: { briques: 2, chaux: 0.5, sable: 1 }, jours: 0.3, metier: 'macon' },
  carreaux: { materiaux: { pierre_taillee: 2, briques: 1.5, chaux: 1 }, jours: 0.4, metier: 'macon' },
};

/** Au mètre carré couvert (mesuré au sol) ; la charpente et le débord sont compris. */
export const RECETTES_TOITS: Readonly<Record<string, Recette>> = {
  chaume: { materiaux: { ble: 2, bois: 0.5 }, jours: 0.15, metier: 'charpentier' },
  bardeaux: { materiaux: { planches: 4, clous: 0.5 }, jours: 0.2, metier: 'charpentier' },
  tuiles: { materiaux: { tuiles: 2, bois: 1, clous: 0.25 }, jours: 0.2, metier: 'charpentier' },
  // L'ardoise n'est pas une ressource : c'est de la pierre fendue par le tailleur de pierre.
  ardoise: { materiaux: { pierre_taillee: 3, planches: 2, clous: 0.5 }, jours: 0.35, metier: 'charpentier' },
};

/** À la pièce, quelle que soit la largeur. */
export const RECETTES_OUVERTURES: Readonly<Record<'porte' | 'fenetre', Recette>> = {
  porte: { materiaux: { bois: 4 }, jours: 0.75, metier: 'menuisier' },
  fenetre: { materiaux: { bois: 2, verre: 1 }, jours: 0.5, metier: 'menuisier' },
};

// ---------------------------------------------------------------- En attente

/**
 * Recettes écrites avant la fiche de l'objet. Le calcul les connaît déjà ; quand la fiche arrive dans les données,
 * déplacer la recette dans la liste normale. `niveau` et `famille` sont ceux qu'on attend de la fiche.
 */
export const EN_ATTENTE: {
  readonly meubles: Readonly<Record<string, Recette & { niveau: number; famille: string }>>;
  readonly exterieur: Readonly<Record<string, RecetteExterieur & { niveau: number }>>;
} = {
  meubles: {},
  exterieur: {},
};
