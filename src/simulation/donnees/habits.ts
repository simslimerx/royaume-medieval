import { BIJOUX, type FormeBijou, type IdBijou, IDS_BIJOUX } from '../../donnees/recettes';
import { RESSOURCES, type IdRessource } from '../../donnees/ressources';
import { BIJOUX_CHEZ_SOI } from './roles';

/**
 * Les habits de la table de couture (chapitre 6) : tous leurs nombres. Aucune logique ici. Décision du créateur : ils ne s'usent pas et ne sont pas un besoin
 * de plus. Qui n'en a pas porte sa tenue de tous les jours, qui vaut celle des gens de peu.
 */
export interface FicheHabit {
  /** « un habit chaud ». */
  readonly un: string;
  /** La catégorie de gens qui le porte, de 1 (gens de peu) à 6 (haute noblesse) : les six rangs de `donnees/richesse.ts`. */
  readonly cran: number;
  /** Part du froid qu'il arrête, dehors et sous un toit sans feu. */
  readonly froid: number;
  /** Part du bois que son feu épargne, si tous ceux qui dorment dans la maison en portent un ; à proportion sinon. */
  readonly bois: number;
  /** Combien de fois plus longtemps on peut geler avant un rhume. */
  readonly sain: number;
  /** Points d'estime par jour au village. */
  readonly estime: number;
}
export const HABITS = {
  vetements: { un: 'des vêtements', cran: 1, froid: 0.1, bois: 0.05, sain: 1.15, estime: 0 },
  habits_paysan: { un: 'un habit de paysan libre', cran: 2, froid: 0.15, bois: 0.07, sain: 1.2, estime: 0 },
  // Le plus chaud ; il n'est pas plus chic : reçu comme un habit de paysan libre.
  habits_chauds: { un: 'un habit chaud', cran: 2, froid: 0.2, bois: 0.1, sain: 1.35, estime: 0 },
  habits_metier: { un: 'un habit de gens de métier', cran: 3, froid: 0.15, bois: 0.07, sain: 1.2, estime: 0 },
  beaux_habits: { un: 'un habit de bourgeois', cran: 4, froid: 0.1, bois: 0.05, sain: 1.15, estime: 0.02 },
  habits_noblesse: { un: 'un habit de petite noblesse', cran: 5, froid: 0.15, bois: 0.07, sain: 1.2, estime: 0.03 },
  habits_cour: { un: 'un habit de haute noblesse', cran: 6, froid: 0.15, bois: 0.07, sain: 1.2, estime: 0.04 },
} as const satisfies Partial<Record<IdRessource, FicheHabit>>;
export type IdHabit = keyof typeof HABITS;
export const IDS_HABITS = Object.keys(HABITS) as readonly IdHabit[];
/** Le manteau de fourrure, par-dessus l'habit : part du froid qu'il arrête, et comment on le dit. */
export const MANTEAU = { un: 'un manteau de fourrure', froid: 0.2 } as const;
/** Ce qui se met sur la tête : comme le manteau, cela compte dehors. Rien pour le rang ni pour l'estime. */
export const COIFFES = {
  capuchons: { un: 'un capuchon', froid: 0.05 },
  chapeaux: { un: 'un chapeau de feutre', froid: 0.03 },
  chaperons: { un: 'un chaperon', froid: 0.04 },
} as const satisfies Partial<Record<IdRessource, { un: string; froid: number }>>;
export type IdCoiffe = keyof typeof COIFFES;
export type IdPorte = IdHabit | 'manteaux' | IdCoiffe | IdBijou;
/** Les six places où se porte ce que l'on met : une chose par place. */
export const PLACES = { tete: 'Tête', cou: 'Cou', habit: 'Habit', manteau: 'Manteau', poignet: 'Poignet', doigt: 'Doigt' } as const;
export type Place = keyof typeof PLACES;
export interface FichePorte { readonly place: Place; readonly un: string; /** Part du froid qu'il arrête. */ readonly froid: number; /** Points d'estime par jour, porté. Un bijou ne compte que sur le personnage du joueur. */ readonly estime: number }
const PLACE_DU_BIJOU: Readonly<Record<FormeBijou, Place>> = { diademe: 'tete', couronne: 'tete', collier: 'cou', bracelet: 'poignet', anneau: 'doigt' };
/** Tout ce qui se porte, et où. Ajouter un objet ici suffit pour qu'il se mette, s'enlève et se lise. */
export const PORTABLES: Readonly<Record<IdPorte, FichePorte>> = {
  ...(Object.fromEntries(IDS_HABITS.map((h) => [h, { place: 'habit', un: HABITS[h].un, froid: HABITS[h].froid, estime: HABITS[h].estime }])) as Record<IdHabit, FichePorte>),
  manteaux: { place: 'manteau', un: MANTEAU.un, froid: MANTEAU.froid, estime: 0 },
  ...(Object.fromEntries(IDS_BIJOUX.map((b) => [b, { place: PLACE_DU_BIJOU[BIJOUX[b].forme], un: `${BIJOUX[b].forme === 'couronne' ? 'une' : 'un'} ${RESSOURCES[b].compte[0]}`, froid: 0, estime: BIJOUX_CHEZ_SOI.par[b] }])) as Record<IdBijou, FichePorte>),
  ...(Object.fromEntries(Object.entries(COIFFES).map(([c, f]) => [c, { place: 'tete', ...f, estime: 0 }])) as Record<IdCoiffe, FichePorte>),
};
export const IDS_PORTABLES = Object.keys(PORTABLES) as readonly IdPorte[];
/** Ce que tous les beaux habits ensemble donnent au plus d'estime par jour. */
export const ESTIME_HABITS_MAX = 0.1;

/** L'habit de chaque catégorie, dans l'ordre : le premier pour les gens de peu. */
export const HABIT_DU_CRAN: readonly IdHabit[] = ['vetements', 'habits_paysan', 'habits_metier', 'beaux_habits', 'habits_noblesse', 'habits_cour'];
/** Où l'on est bien reçu dans cet habit : « Reçu partout, jusque chez les bourgeois. » */
export const CHEZ_LE_CRAN: readonly string[] = ['chez les gens de peu', 'chez les paysans libres', 'chez les gens de métier', 'chez les bourgeois', 'dans la petite noblesse', 'dans la haute noblesse'];
/** L'HABIT AU NIVEAU DES GENS (`tenue.ts`), décisions du créateur. */
export const TENUE = {
  /** Crans par catégorie de maison : le degré 1 à 30 d'une famille, cinq par cinq. */
  parCran: 5,
  /** Prix moins bons d'un cran trop bas, puis de deux ou plus. */
  prix: [0, 0.05, 0.1],
  /** À partir de tant de crans trop bas, quelqu'un d'un rang au-dessus du tien ne te reçoit pas. */
  refus: 2,
  /** Personne ne refuse avant ce niveau : il faut pouvoir se faire coudre l'habit demandé. Le marchand apporte alors la laine, et l'on tanne le cuir. */
  des: 7,
  /** Points d'estime perdus : par personne et par jour au plus, et en tout par saison. */
  estime: 1, saison: 3, joursSaison: 12,
  /** Ce qu'attendent ceux que leur maison ne dit pas. */
  boutiquier: 3, banquier: 4,
  /** Le rang du seigneur du pays. */
  seigneur: 6,
} as const;
/** Ce que l'on ne refuse jamais de vendre, quel que soit l'habit, en plus de tout ce qui se mange : de quoi se chauffer, bâtir un toit et travailler. */
export const JAMAIS_REFUSE: readonly IdRessource[] = ['bois', 'planches', 'outils', 'ble', 'riz', 'farine', 'legumes', 'fruits', 'oeufs', 'lait', 'poisson', 'sel', 'biere'];
