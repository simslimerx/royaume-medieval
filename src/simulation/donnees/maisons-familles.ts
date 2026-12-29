import type { Gout } from './familles';

/** Réglages des maisons qui s'améliorent (chapitre 5, lot A8). Aucune logique ici. Toits, murs, sols et meubles sont ceux du jeu : la famille les achète un à un. */

export const EVOLUER = {
  /** Une fois par an (décision du créateur). Heure de la nuit où cela se fait : au matin, on voit la différence. */
  nuit: 3,
  /** Pièces gardées, en jours de vie, selon le caractère : l'économe garde beaucoup, le dépensier presque rien. */
  reserve: { econome: 60, depensier: 10, ordinaire: 30 },
  /** Une chose neuve compte pour 1, une amélioration pour 0,75, dans le degré de la maison. */
  amelioration: 0.75,
  /** Rien à plus de trois niveaux au-dessus de sa maison. */
  avance: 3,
  /** Une chose « vaut la peine » à partir de cette part de ce qu'elle peut dépenser ; et qui a gagné beaucoup s'en offre jusqu'à trois, tant qu'il lui reste `riche` pièces. */
  vautLaPeine: 0.3,
  riche: 350,
  /** Ce que rapporte un vieux meuble que l'on remplace, s'il ne va pas chez un voisin. */
  occasion: 0.5,
  /** Une pièce de plus : largeur, et nombre de lits qui manquent, ou degré, à partir duquel on y pense. */
  piece: { largeur: 2.25, degre: 9 },
} as const;

/** Ce que l'on remplace, du plus simple au plus beau. Le chiffre est le niveau de richesse (1 à 30) de la chose. */
export type Echelle = readonly (readonly [string, number])[];
export const ECHELLES = {
  lit: [['paillasse', 1], ['lit_planches', 6], ['lit_bois', 10], ['lit_sculpte', 14]],
  feu: [['foyer', 1], ['atre_pierre', 6]],
  ranger: [['panier', 2], ['coffre', 6], ['armoire', 12]],
  table: [['treteaux', 5], ['table_bois', 9], ['table_ciree', 11]],
  siege: [['tabouret', 6], ['chaise', 9]],
  toit: [['chaume', 3], ['bardeaux', 6], ['tuiles', 11], ['ardoise', 16], ['tuiles_vernissees', 19]],
  mur: [['torchis', 3], ['bois', 4], ['colombages', 7], ['pierre', 9], ['brique', 12], ['pierre_taille', 15]],
  sol: [['terre_battue', 1], ['bois', 7], ['parquet', 13]],
  fenetre: [['volet_bois', 1], ['toile_ciree', 6], ['fenetre_croisillons', 10]],
  porte: [['porte_planches', 1], ['porte_cloutee', 7], ['porte_chene', 12]],
} as const satisfies Record<string, Echelle>;
export type CleEchelle = keyof typeof ECHELLES;

/** L'ordre des besoins (C3 de la conception) : un lit pour chacun, un feu, un toit sain, de quoi ranger, une table ; puis ses goûts, et le reste. Le fier commence par ce qui se voit de la rue. */
export const BESOINS_MAISON: readonly CleEchelle[] = ['lit', 'feu', 'toit', 'ranger', 'table', 'siege'];
export const RESTE_MAISON: readonly CleEchelle[] = ['sol', 'fenetre', 'mur', 'porte'];
export const FACADE: readonly CleEchelle[] = ['toit', 'mur', 'porte', 'fenetre'];

/** Ce qu'ils aiment, dedans (`m`) ou dehors (`e`), avec son niveau. */
export const PLAISIRS: Readonly<Record<Gout, readonly (readonly ['m' | 'e', string, number])[]>> = {
  fleurs: [['e', 'bac_fleurs', 5], ['m', 'vase_fleurs', 8], ['e', 'massif_fleurs', 7], ['e', 'roses', 10]],
  bois_sculpte: [['m', 'etagere', 9], ['e', 'banc_jardin', 5], ['m', 'buffet', 13]],
  betes: [['m', 'chat', 2], ['e', 'ruche_paille', 7], ['m', 'chien', 4], ['m', 'cage_oiseau', 10]],
  lumiere: [['m', 'bougie', 2], ['m', 'lanterne', 8], ['m', 'chandelier', 12], ['e', 'lanterne_jardin', 6]],
  jardin: [['e', 'bac_fleurs', 5], ['e', 'lavande', 7], ['e', 'tournesols', 6], ['e', 'banc_jardin', 5]],
};
/** Comment on le dit : « Les Caron ont refait leur toit en bardeaux. » */
export const EN_MOTS: Readonly<Record<CleEchelle, string>> = {
  lit: 'un meilleur lit', feu: 'un vrai âtre', ranger: 'de quoi ranger', table: 'une table', siege: 'de quoi s’asseoir', toit: 'un nouveau toit', mur: 'de nouveaux murs', sol: 'un nouveau sol', fenetre: 'de nouvelles fenêtres', porte: 'une nouvelle porte',
};
