import type { IdRessource } from '../../donnees/ressources';
import type { IdCulture } from '../contrat';

/** La cuisine : paliers, recettes, atouts, et le métier de cuisinier. Aucune logique ici. Allumée avec les cultures (`activerCultures`). */

export type Palier = 1 | 2 | 3 | 4 | 5;
/** Ce qu'un repas change, tant qu'il fait effet. Les parts sont en plus ou en moins de l'ordinaire. */
export interface Atouts {
  /** Heures pendant lesquelles il dure. */
  heures: number;
  /** Froid ôté à table (0..1), puis part du froid qui n'entre plus. */
  rechauffe: number;
  abrite: number;
  /** Ouvrage en plus. */
  ouvrage: number;
  /** Fatigue en moins. */
  endurance: number;
  /** Santé qui revient plus vite. */
  sante: number;
  /** Entrain gagné d'un coup. */
  bonheur: number;
}
export const PALIERS: Readonly<Record<Palier, { nom: string; gout: number; atouts: Atouts; phrase: string }>> = {
  1: { nom: 'Cru et cueillette', gout: 0.4, phrase: 'Il cale, sans plus.', atouts: { heures: 0, rechauffe: 0, abrite: 0, ouvrage: 0, endurance: 0, sante: 0, bonheur: 0 } },
  2: { nom: 'Bouillie, soupe et pain noir', gout: 0.6, phrase: 'Il réchauffe pour quatre heures.', atouts: { heures: 4, rechauffe: 0.15, abrite: 0.25, ouvrage: 0, endurance: 0, sante: 0, bonheur: 0 } },
  3: { nom: 'Pain blanc, potée et fromage', gout: 0.75, phrase: 'Il réchauffe et donne du cœur à l’ouvrage pour six heures.', atouts: { heures: 6, rechauffe: 0.15, abrite: 0.25, ouvrage: 0.04, endurance: 0, sante: 0, bonheur: 0 } },
  4: { nom: 'Plats cuisinés', gout: 0.88, phrase: 'On travaille mieux, on se fatigue moins et l’on guérit plus vite pendant dix heures.', atouts: { heures: 10, rechauffe: 0.2, abrite: 0.3, ouvrage: 0.06, endurance: 0.2, sante: 0.5, bonheur: 0 } },
  5: { nom: 'Table riche', gout: 1, phrase: 'Tout le monde en parle : grande joie, belle ardeur et prestige pour douze heures.', atouts: { heures: 12, rechauffe: 0.2, abrite: 0.3, ouvrage: 0.08, endurance: 0.25, sante: 0.5, bonheur: 0.12 } },
};

/** Ce qu'il faut pour cuire : n'importe quel feu, un âtre, un four ou un fourneau de cuisine. */
export type SorteFeu = 'aucun' | 'feu' | 'atre' | 'four' | 'fourneau';
export const NOMS_FEU: Readonly<Record<Exclude<SorteFeu, 'aucun'>, string>> = { feu: 'un foyer', atre: 'un âtre', four: 'un four à pain', fourneau: 'un fourneau de cuisine' };
const COMPLET = ['feu', 'atre', 'four', 'fourneau'] as const;
/** Ce que sait faire chaque meuble de cuisson. */
export const FEUX: Readonly<Record<string, readonly SorteFeu[]>> = {
  cheminee_calcaire: ['feu', 'atre'],
  foyer: ['feu'], atre_pierre: ['feu', 'atre'], four_pain: ['feu', 'four'], four_double: ['feu', 'four'], fourneau_brique: COMPLET, cuisiniere_pierre: COMPLET, cheminee_tournebroche: ['feu', 'atre', 'fourneau'], grande_cheminee: ['feu', 'atre', 'fourneau'], cuisine_marbre: COMPLET,
};

/** Un ingrédient : une ressource, une culture précise, ou une famille (`legume` : tout légume ; `grain` : tout grain ; `froment` : le blé seul). */
export type Ingredient = IdRessource | Exclude<IdCulture, 'ble' | 'legumes'> | 'legume' | 'grain' | 'froment';
export const NOMS_INGREDIENTS: Readonly<Partial<Record<Ingredient, string>>> = {
  legume: 'des légumes', grain: 'du grain', froment: 'du blé', raves: 'des raves', choux: 'des choux', pois: 'des pois', oignons: 'des oignons', herbes: 'des herbes', seigle: 'du seigle', orge: 'de l’orge', avoine: 'de l’avoine', riz: 'du riz',
  viande: 'de la viande', poisson: 'du poisson', poisson_fume: 'du poisson fumé', fromage: 'du fromage', pain: 'du pain', fruits: 'des fruits', miel: 'du miel', vin: 'du vin', vin_bouteille: 'du vin en bouteilles', biere: 'de la bière', farine: 'de la farine', lait: 'du lait', oeufs: 'des œufs',
};
export interface LigneRecette {
  /** Au choix, le premier qu'on a en assez grande quantité. */
  choix: readonly Ingredient[];
  /** Part des rations que cet ingrédient apporte (les parts font 1) ; ou, pour ce qui donne seulement du goût, unités par ration. */
  part?: number;
  parRation?: number;
}
export interface RecetteCuisine {
  nom: string;
  palier: Palier;
  feu: SorteFeu;
  /** Heures pour quatre rations, d'une main ordinaire. */
  heures: number;
  ingredients: readonly LigneRecette[];
}
const recettes = {
  cru: { nom: 'Repas froid', palier: 1, feu: 'aucun', heures: 0, ingredients: [] },
  soupe: { nom: 'Soupe de légumes', palier: 2, feu: 'feu', heures: 0.8, ingredients: [{ choix: ['legume'], part: 1 }] },
  bouillie: { nom: 'Bouillie', palier: 2, feu: 'feu', heures: 0.7, ingredients: [{ choix: ['avoine', 'orge', 'grain'], part: 1 }] },
  riz_legumes: { nom: 'Riz aux légumes', palier: 2, feu: 'feu', heures: 0.8, ingredients: [{ choix: ['riz'], part: 0.6 }, { choix: ['legume'], part: 0.4 }] },
  pain_noir: { nom: 'Pain noir', palier: 2, feu: 'feu', heures: 1, ingredients: [{ choix: ['seigle'], part: 1 }] },
  pain_blanc: { nom: 'Pain blanc', palier: 3, feu: 'four', heures: 1.5, ingredients: [{ choix: ['farine', 'froment'], part: 1 }] },
  potee: { nom: 'Potée', palier: 3, feu: 'feu', heures: 1.6, ingredients: [{ choix: ['choux'], part: 0.5 }, { choix: ['viande', 'pois'], part: 0.3 }, { choix: ['oignons', 'raves', 'legume'], part: 0.2 }] },
  omelette: { nom: 'Omelette aux légumes', palier: 3, feu: 'feu', heures: 0.6, ingredients: [{ choix: ['oeufs'], part: 0.6 }, { choix: ['legume'], part: 0.4 }] },
  poisson_grille: { nom: 'Poisson grillé', palier: 3, feu: 'feu', heures: 0.8, ingredients: [{ choix: ['poisson'], part: 0.7 }, { choix: ['legume'], part: 0.3 }] },
  assiette_fromage: { nom: 'Pain et fromage', palier: 3, feu: 'aucun', heures: 0.2, ingredients: [{ choix: ['fromage'], part: 0.5 }, { choix: ['pain'], part: 0.5 }] },
  tourte: { nom: 'Tourte aux herbes', palier: 4, feu: 'four', heures: 2.4, ingredients: [{ choix: ['farine', 'froment'], part: 0.4 }, { choix: ['viande', 'poisson', 'legume'], part: 0.6 }, { choix: ['herbes', 'oignons'], parRation: 0.06 }] },
  roti: { nom: 'Rôti aux oignons', palier: 4, feu: 'atre', heures: 2.4, ingredients: [{ choix: ['viande'], part: 0.7 }, { choix: ['oignons'], part: 0.3 }] },
  ragout: { nom: 'Ragoût aux herbes', palier: 4, feu: 'atre', heures: 2.4, ingredients: [{ choix: ['viande', 'poisson', 'pois'], part: 0.4 }, { choix: ['raves', 'choux', 'legume'], part: 0.6 }, { choix: ['herbes'], parRation: 0.06 }] },
  festin: { nom: 'Festin', palier: 5, feu: 'fourneau', heures: 4, ingredients: [{ choix: ['viande', 'poisson'], part: 0.5 }, { choix: ['farine', 'froment', 'pain'], part: 0.25 }, { choix: ['legume'], part: 0.25 }, { choix: ['herbes', 'oignons'], parRation: 0.06 }, { choix: ['vin', 'biere'], parRation: 0.08 }] },
  patisserie: { nom: 'Gâteau aux fruits et au miel', palier: 5, feu: 'four', heures: 3, ingredients: [{ choix: ['farine', 'froment'], part: 0.5 }, { choix: ['fruits'], part: 0.3 }, { choix: ['miel'], part: 0.2 }] },
} as const satisfies Record<string, RecetteCuisine>;
export type IdRecette = keyof typeof recettes;
export const RECETTES_CUISINE: Readonly<Record<IdRecette, RecetteCuisine>> = recettes;
/** Ce que l'on peut demander, du plus simple au plus riche. */
export const IDS_RECETTES: readonly IdRecette[] = (Object.keys(recettes) as IdRecette[]).filter((r) => r !== 'cru');

export const CUISINIER = {
  /** Habileté du premier jour, ce qu'il gagne à chaque plat servi, et plafond. */
  depart: 0.5,
  gain: 0.015,
  max: 1.3,
  /** Habileté qui ouvre les plats cuisinés, puis la table riche. Avant, il s'arrête au pain blanc et à la potée. */
  palier4: 0.7,
  palier5: 0.95,
  /** Rations en plus, tirées des mêmes ingrédients : la base, puis ce qu'y ajoute l'habileté. */
  epargne: { base: 0.1, habilete: 0.2 },
  /** Sans métier : la même recette prend tant de fois plus longtemps. */
  lenteur: 1.8,
  /** Heures où il se met de lui-même au fourneau, et rations prêtes par bouche sous lesquelles il recommence. */
  heures: [5, 19] as const,
  recommence: 0.5,
  /** Rations par bouche d'une marmite pour tous. */
  parBouche: 1.2,
  /** Un plan de travail compte à moins de tant de mètres du feu ; et l'on vient y aider de moins de tant de mètres. */
  plan: 5,
  aide: 20,
};
/** Heures pendant lesquelles un plat prêt se garde. */
export const PLAT_SE_GARDE = 36;
/** Durée d'un repas pris à la marmite (heures). */
export const REPAS_SERVI = 0.4;
