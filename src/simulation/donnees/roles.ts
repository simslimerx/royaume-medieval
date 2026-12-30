import type { CHEFS_D_OEUVRE, IdBijou } from '../../donnees/recettes';
/**
 * LE RÔLE DE CHAQUE MEUBLE (`activerRoles`) : tous ses nombres. Aucune logique ici. Décision du créateur : chaque meuble sert à quelque chose, par un
 * avantage modeste, lisible et jamais obligatoire : qui n'a rien changé chez lui n'y perd rien. Les petits avantages des beaux objets de métal et de pierre restent dans leur fiche (`effets`, `meubles.ts`).
 */

/** Les lits. `sommeil` : ce que l'on y récupère, par rapport à une paillasse ou un lit de planches ; jamais moins. `reveil` : entrain gagné au matin. Par niveau de richesse du meuble, de 1 à 9. */
export const LITS = {
  sommeil: [1, 1, 1.04, 1.06, 1.08, 1.1, 1.12, 1.14, 1.16],
  reveil: [0, 0, 0.005, 0.01, 0.015, 0.02, 0.025, 0.03, 0.035],
} as const;

export const TABLE = {
  /** Entrain gagné à chaque repas pris assis à table : pour la plus simple, puis en plus par niveau. */
  entrain: 0.01, parNiveau: 0.00125,
  /** Un siège sert une table quand son milieu est à moins de tant de mètres de son bord ; et l'on s'y assoit s'il est à moins de tant de mètres de là où l'on a pris son repas. */
  siege: 0.9, portee: 6,
  /** Largeur de siège par personne, et bord de table par convive (m). */
  assise: 0.55, couvert: 0.65,
  /** Une table où tiennent au moins tant de convives sert aux noces : entrain en plus pour chacun. */
  noces: 8, fete: 0.05,
} as const;

/** Se laver : `entrain` d'un bain chaud (froid : la moitié) ; `sain` : combien de fois plus longtemps on peut geler avant de prendre un rhume. */
export interface FicheBain { readonly entrain: number; readonly sain: number }
export const BAINS: Readonly<Record<string, FicheBain>> = {
  seau: { entrain: 0.01, sain: 1.15 }, bassine: { entrain: 0.015, sain: 1.25 }, baquet: { entrain: 0.03, sain: 1.5 }, baignoire_bois: { entrain: 0.035, sain: 1.5 }, cuve_drap: { entrain: 0.04, sain: 1.5 },
  baignoire_cuivre: { entrain: 0.045, sain: 1.5 }, baignoire_etain: { entrain: 0.05, sain: 1.5 }, bain_pierre: { entrain: 0.055, sain: 1.5 }, bassin_marbre: { entrain: 0.06, sain: 1.5 },
};
export const BAIN = {
  /** Jours entre deux bains, et jours où il protège encore. */
  tous: 6, protege: 8,
  /** Heures qu'il dure ; et bûches qu'il faut au feu de la maison pour qu'il soit chaud. Il n'en brûle pas une de plus. */
  duree: 0.5, feu: 0.5,
  /** L'eau (puits ou rive) est au plus à tant de mètres, et le bain à tant de mètres de son lit. */
  eau: 40, portee: 15,
  /** Heures où l'on se lave : le soir, avant de se coucher. */
  heures: [17, 24],
} as const;

/** Bureau, pupitre : ce que l'on apprend en plus quand il y en a un chez soi. Pour le plus simple, puis en plus par niveau. */
export const ETUDE = { base: 0.06, parNiveau: 0.012, /** Part de cet avantage qui s'ajoute au savoir d'un enfant à dix-huit ans. */ enfant: 0.5 } as const;

/** Une veillée en musique : entrain des gens de la maison, une fois par soir, à cette heure. */
export const VEILLEE = { heure: 19, instruments: { instrument: 0.03, harpe: 0.05 } as Readonly<Record<string, number>> } as const;

/** Les beaux meubles : à partir de ce niveau, chaque sorte posée ajoute tant de points d'estime par jour, jusqu'à `max` ; et fait venir plus de journaliers, jusqu'à `visiteurs`. */
export const BEAUTE = { niveau: 5, parSorte: 0.01, max: 0.1, visiteurs: 0.1 } as const;

/**
 * Les vitres (chapitre 6) : toute fenêtre dont la recette demande du verre. Chaque nombre vaut pour une maison dont TOUTES les fenêtres sont vitrées ; une sur deux, la moitié.
 * Un plus, jamais une punition : volets et toile cirée restent ce qu'ils étaient. `sansFeu` : part en moins du froid qui entre ; `feu` : le feu réchauffe tant de fois mieux en plus ;
 * `clarte` : entrain gagné au réveil, dans la lumière du matin ; `parMaison` : points d'estime par jour et par maison toute vitrée, jusqu'à `max`.
 */
export const VITRES = { sansFeu: 0.25, feu: 0.1, clarte: 0.01, parMaison: 0.02, max: 0.1 } as const;

/**
 * Un tapis tient chaud à toute la maison (chapitre 6), du plus simple au plus riche ; seul le plus beau de chaque maison compte. `bois` : part en moins au feu qui
 * chauffe ; `froid` : part du froid arrêtée sous ce toit quand rien n'y brûle ; `entrain` : chaque soir, à l'heure de la veillée, pour ceux qui y dorment.
 */
export const TAPIS = {
  tapis: { bois: 0.04, froid: 0.1, entrain: 0.01 }, tapis_noue: { bois: 0.06, froid: 0.15, entrain: 0.015 },
  tapis_haute_laine: { bois: 0.08, froid: 0.2, entrain: 0.02 }, tapis_apparat: { bois: 0.1, froid: 0.25, entrain: 0.03 },
} as const satisfies Readonly<Record<string, { readonly bois: number; readonly froid: number; readonly entrain: number }>>;
export type FicheTapis = (typeof TAPIS)[keyof typeof TAPIS];
/** Le tapis de taille libre n'agit qu'à partir de tant de mètres carrés : une carpette ne chauffe pas une maison. */
export const TAPIS_MIN = 2;

/** Les livres rangés dans un meuble de la maison : points d'estime par jour et par livre, jusqu'à `max`. */
export const LIVRES = { parLivre: 0.01, max: 0.1 } as const;
/**
 * Les bijoux rangés chez soi, et les chefs-d'œuvre que l'on y expose (le premier de chaque sorte) : points d'estime par jour, jusqu'à `max` en tout, les uns et les autres ensemble.
 * Pour son prix, le collier plus que les autres bijoux.
 */
export const BIJOUX_CHEZ_SOI = {
  par: { bijoux_anneau_cuivre: 0.002, bijoux_bracelet_cuivre: 0.003, bijoux_argent: 0.005, bijoux_bracelet_argent: 0.008, bijoux_anneau_or: 0.01, bijoux_collier_argent: 0.015, bijoux: 0.015, bijoux_bracelet_or: 0.015, bijoux_emeraude: 0.035, bijoux_collier_lapis: 0.04, bijoux_bracelet_emeraude: 0.025, bijoux_diamant: 0.05 } as Readonly<Record<IdBijou, number>>,
  chefs: { coffret_etoiles: 0.02, arbre_oiseaux: 0.03, oeuf_nid: 0.04, couronne_fete: 0.05 } as Readonly<Record<(typeof CHEFS_D_OEUVRE)[number], number>>,
  max: 0.1,
} as const;

/** Le bois du bûcher est sec : part en moins au feu, si l'un d'eux en garde au moins `min` à moins de `rayon` m de lui. */
export const BOIS_SEC = { type: 'bucher', part: 0.12, min: 1, rayon: 40 } as const;
/** Une matière déjà triée, à portée de main : part d'ouvrage en moins pour qui taille, cuit ou fond à moins de `rayon` m. */
export const TRIES: Readonly<Record<'tas_pierres' | 'tas_sable' | 'parc_minerai', { readonly moins: number; readonly rayon: number }>> = {
  tas_pierres: { moins: 0.1, rayon: 15 }, tas_sable: { moins: 0.1, rayon: 15 }, parc_minerai: { moins: 0.15, rayon: 25 },
};
/**
 * Le sel du saloir et du tonneau : un PLUS, jamais une obligation. Sans sel, tout s'y garde comme avant (`SALE`). Avec : `fois` plus longtemps, et `parJour` sac par jour pour
 * chaque unité de viande ou de poisson. On le prend dedans, sinon dans une réserve à moins de `rayon` m.
 */
export const SEL = { types: ['saloir', 'tonneau'], quoi: ['viande', 'poisson'], fois: 1.5, parJour: 0.0025, rayon: 40 } as const;

/** Un manteau de fourrure : ce qu'il coûte, jours qu'il tient, et part du froid qu'il arrête. */
export const MANTEAU = { fourrures: 2, jours: 96, froid: 0.2 } as const;

/** Un prêteur qui n'a pas tout retrouvé se sert dans les marchandises, sauf dans un coffre. Jamais de quoi vivre ni de quoi travailler. */
export const SAISIE = {
  coffres: ['coffre'],
  jamais: ['bois', 'outils', 'graines_plants', 'fourrage', 'paille', 'lin', 'sel', 'suif', 'pierre', 'argile', 'sable', 'planches'],
} as const;
