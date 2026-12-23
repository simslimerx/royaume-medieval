import type { IdMetier } from './metiers';

/**
 * Les 46 ressources (cahier des charges, section 8). Aucune logique ici.
 * Seules les ressources PRIMAIRES ont une valeur écrite : elle représente le travail de récolte.
 * La valeur des autres se calcule avec leur recette (`recettes.ts`).
 */
export type GroupeRessource = 'primaire' | 'construction' | 'nourriture' | 'bien';

export const GROUPES: Readonly<Record<GroupeRessource, string>> = {
  primaire: 'Ressources primaires',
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
  /** Primaires seulement : qui la récolte. */
  metier?: IdMetier;
  /** Primaires seulement : valeur de base d'une unité, en pièces. */
  valeur?: number;
}

type Recoltee = Omit<Required<FicheRessource>, 'id' | 'groupe'>;
type Fabriquee = Omit<FicheRessource, 'id' | 'groupe' | 'terrain' | 'metier' | 'valeur'>;

const PRIMAIRES = {
  bois: { nom: 'Bois', unite: 'bûche', compte: ['bûche', 'bûches'], niveau: 1, terrain: 'foret', metier: 'bucheron', valeur: 2 },
  pierre: { nom: 'Pierre', unite: 'bloc', compte: ['bloc de pierre', 'blocs de pierre'], niveau: 1, terrain: 'montagne', metier: 'carrier', valeur: 2 },
  argile: { nom: 'Argile', unite: 'panier', compte: ['panier d’argile', 'paniers d’argile'], niveau: 2, terrain: 'rive', metier: 'paysan', valeur: 2 },
  sable: { nom: 'Sable', unite: 'seau', compte: ['seau de sable', 'seaux de sable'], niveau: 3, terrain: 'rive', metier: 'paysan', valeur: 1 },
  charbon: { nom: 'Charbon', unite: 'panier', compte: ['panier de charbon', 'paniers de charbon'], niveau: 2, terrain: 'montagne', metier: 'mineur', valeur: 3 },
  fer: { nom: 'Fer', unite: 'barre', compte: ['barre de fer', 'barres de fer'], niveau: 2, terrain: 'montagne', metier: 'mineur', valeur: 8 },
  cuivre: { nom: 'Cuivre', unite: 'barre', compte: ['barre de cuivre', 'barres de cuivre'], niveau: 4, terrain: 'montagne', metier: 'mineur', valeur: 12 },
  or: { nom: 'Or', unite: 'pépite', compte: ['pépite d’or', 'pépites d’or'], niveau: 6, terrain: 'montagne', metier: 'mineur', valeur: 120 },
  marbre: { nom: 'Marbre', unite: 'bloc', compte: ['bloc de marbre', 'blocs de marbre'], niveau: 6, terrain: 'montagne', metier: 'carrier', valeur: 25 },
  lapis_lazuli: { nom: 'Lapis-lazuli', unite: 'pierre', compte: ['pierre de lapis-lazuli', 'pierres de lapis-lazuli'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 90 },
  emeraude: { nom: 'Émeraude', unite: 'gemme', compte: ['émeraude', 'émeraudes'], niveau: 7, terrain: 'montagne', metier: 'mineur', valeur: 180 },
  diamant: { nom: 'Diamant', unite: 'gemme', compte: ['diamant', 'diamants'], niveau: 8, terrain: 'montagne', metier: 'mineur', valeur: 350 },
  ble: { nom: 'Blé', unite: 'gerbe', compte: ['gerbe de blé', 'gerbes de blé'], niveau: 1, terrain: 'plaine', metier: 'paysan', valeur: 2 },
  riz: { nom: 'Riz', unite: 'sac', compte: ['sac de riz', 'sacs de riz'], niveau: 3, terrain: 'humide', metier: 'paysan', valeur: 5 },
  legumes: { nom: 'Légumes', unite: 'panier', compte: ['panier de légumes', 'paniers de légumes'], niveau: 1, terrain: 'plaine', metier: 'paysan', valeur: 3 },
  // Rangés par le cahier des charges avec les primaires : la serre (en verre) est un bâtiment, pas un ingrédient.
  legumes_serre: { nom: 'Légumes de serre', unite: 'panier', compte: ['panier de légumes de serre', 'paniers de légumes de serre'], niveau: 5, terrain: 'plaine', metier: 'jardinier', valeur: 10 },
  fruits: { nom: 'Fruits', unite: 'panier', compte: ['panier de fruits', 'paniers de fruits'], niveau: 2, terrain: 'coteau', metier: 'paysan', valeur: 4 },
  laine: { nom: 'Laine', unite: 'toison', compte: ['toison de laine', 'toisons de laine'], niveau: 2, terrain: 'plaine', metier: 'eleveur', valeur: 5 },
  lait: { nom: 'Lait', unite: 'seau', compte: ['seau de lait', 'seaux de lait'], niveau: 2, terrain: 'plaine', metier: 'eleveur', valeur: 3 },
  poisson: { nom: 'Poisson', unite: 'panier', compte: ['panier de poisson', 'paniers de poisson'], niveau: 2, terrain: 'rive', metier: 'pecheur', valeur: 5 },
  peaux: { nom: 'Peaux', unite: 'peau', compte: ['peau', 'peaux'], niveau: 2, terrain: 'plaine', metier: 'eleveur', valeur: 8 },
} satisfies Record<string, Recoltee>;

const CONSTRUCTION = {
  planches: { nom: 'Planches', unite: 'planche', compte: ['planche', 'planches'], niveau: 2 },
  briques: { nom: 'Briques', unite: 'pile', compte: ['pile de briques', 'piles de briques'], niveau: 3 },
  tuiles: { nom: 'Tuiles', unite: 'pile', compte: ['pile de tuiles', 'piles de tuiles'], niveau: 3 },
  verre: { nom: 'Verre', unite: 'plaque', compte: ['plaque de verre', 'plaques de verre'], niveau: 3 },
  pierre_taillee: { nom: 'Pierre taillée', unite: 'bloc', compte: ['bloc de pierre taillée', 'blocs de pierre taillée'], niveau: 3 },
  marbre_poli: { nom: 'Marbre poli', unite: 'dalle', compte: ['dalle de marbre poli', 'dalles de marbre poli'], niveau: 6 },
  clous: { nom: 'Clous', unite: 'poignée', compte: ['poignée de clous', 'poignées de clous'], niveau: 2 },
  chaux: { nom: 'Chaux', unite: 'sac', compte: ['sac de chaux', 'sacs de chaux'], niveau: 3 },
} satisfies Record<string, Fabriquee>;

const NOURRITURE = {
  farine: { nom: 'Farine', unite: 'sac', compte: ['sac de farine', 'sacs de farine'], niveau: 2 },
  pain: { nom: 'Pain', unite: 'miche', compte: ['miche de pain', 'miches de pain'], niveau: 2 },
  fromage: { nom: 'Fromage', unite: 'meule', compte: ['meule de fromage', 'meules de fromage'], niveau: 2 },
  biere: { nom: 'Bière', unite: 'tonnelet', compte: ['tonnelet de bière', 'tonnelets de bière'], niveau: 3 },
  vin: { nom: 'Vin', unite: 'tonnelet', compte: ['tonnelet de vin', 'tonnelets de vin'], niveau: 4 },
  viande: { nom: 'Viande', unite: 'quartier', compte: ['quartier de viande', 'quartiers de viande'], niveau: 2 },
  poisson_fume: { nom: 'Poisson fumé', unite: 'panier', compte: ['panier de poisson fumé', 'paniers de poisson fumé'], niveau: 3 },
} satisfies Record<string, Fabriquee>;

const BIENS = {
  outils: { nom: 'Outils', unite: 'outil', compte: ['outil', 'outils'], niveau: 2 },
  tissu: { nom: 'Tissu', unite: 'coupon', compte: ['coupon de tissu', 'coupons de tissu'], niveau: 2 },
  vetements: { nom: 'Vêtements', unite: 'habit', compte: ['habit', 'habits'], niveau: 3 },
  cuir: { nom: 'Cuir', unite: 'pièce', compte: ['pièce de cuir', 'pièces de cuir'], niveau: 4 },
  tapis: { nom: 'Tapis', unite: 'tapis', compte: ['tapis tissé', 'tapis tissés'], niveau: 2 },
  meubles: { nom: 'Meubles', unite: 'meuble', compte: ['meuble', 'meubles'], niveau: 3 },
  poterie: { nom: 'Poterie', unite: 'pot', compte: ['pot en terre cuite', 'pots en terre cuite'], niveau: 2 },
  bougies: { nom: 'Bougies', unite: 'bougie', compte: ['bougie', 'bougies'], niveau: 2 },
  livres: { nom: 'Livres', unite: 'livre', compte: ['livre', 'livres'], niveau: 5 },
  bijoux: { nom: 'Bijoux', unite: 'bijou', compte: ['bijou', 'bijoux'], niveau: 7 },
} satisfies Record<string, Fabriquee>;

export type IdPrimaire = keyof typeof PRIMAIRES;
export type IdFabriquee = keyof typeof CONSTRUCTION | keyof typeof NOURRITURE | keyof typeof BIENS;
export type IdRessource = IdPrimaire | IdFabriquee;

const ranger = (groupe: GroupeRessource, fiches: Record<string, Recoltee | Fabriquee>): [string, FicheRessource][] =>
  Object.entries(fiches).map(([id, f]) => [id, { ...f, id, groupe }]);

export const RESSOURCES = Object.fromEntries([
  ...ranger('primaire', PRIMAIRES),
  ...ranger('construction', CONSTRUCTION),
  ...ranger('nourriture', NOURRITURE),
  ...ranger('bien', BIENS),
]) as Readonly<Record<IdRessource, FicheRessource>>;
