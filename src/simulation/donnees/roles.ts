/**
 * LE RÔLE DE CHAQUE MEUBLE (`activerRoles`) : tous ses nombres. Aucune logique ici. Décision du créateur : chaque meuble sert à quelque chose, par un
 * avantage modeste, lisible et jamais obligatoire. Les petits avantages des beaux objets de métal et de pierre restent dans leur fiche (`effets`, `meubles.ts`).
 */

/** Jours, à l'allumage, pendant lesquels rien de ce qui serait moins bon qu'avant ne compte : paillasse, sel du saloir, foin sous la pluie. */
export const REPIT_ROLES = 10;

/** Les lits. `sommeil` : ce que l'on y récupère, par rapport à un lit de planches. `reveil` : entrain gagné au matin. Par niveau de richesse du meuble, de 1 à 9. */
export const LITS = {
  sommeil: [0.93, 1, 1.04, 1.06, 1.08, 1.1, 1.12, 1.14, 1.16],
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
  /** Heures qu'il dure, et bûches pour le chauffer, prises au feu de la maison où il en reste au moins autant après. */
  duree: 0.5, bois: 0.5, reste: 0.5,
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

/** Le bois du bûcher est sec : part en moins au feu, si l'un d'eux en garde au moins `min` à moins de `rayon` m de lui. */
export const BOIS_SEC = { type: 'bucher', part: 0.12, min: 1, rayon: 40 } as const;
/** Un jour de pluie, le foin et la paille à découvert se perdent tant de fois plus vite. Une meule, une grange ou un bon meuble les en gardent. */
export const FOIN_MOUILLE = { fois: 3, quoi: ['fourrage', 'paille'] } as const;
/** Une matière déjà triée, à portée de main : part d'ouvrage en moins pour qui taille, cuit ou fond à moins de `rayon` m. */
export const TRIES: Readonly<Record<'tas_pierres' | 'tas_sable' | 'parc_minerai', { readonly moins: number; readonly rayon: number }>> = {
  tas_pierres: { moins: 0.1, rayon: 15 }, tas_sable: { moins: 0.1, rayon: 15 }, parc_minerai: { moins: 0.15, rayon: 25 },
};
/** Le saloir et le tonneau : sacs de sel par jour, pour chaque unité de viande ou de poisson que l'on y garde. On le prend dedans, sinon dans une réserve à moins de `rayon` m. Sans sel : la durée d'un bon meuble. */
export const SEL = { types: ['saloir', 'tonneau'], quoi: ['viande', 'poisson'], parJour: 0.01, rayon: 40 } as const;

/** Un manteau de fourrure : ce qu'il coûte, jours qu'il tient, et part du froid qu'il arrête. */
export const MANTEAU = { fourrures: 2, jours: 96, froid: 0.2 } as const;

/** Un prêteur qui n'a pas tout retrouvé se sert dans les marchandises, sauf dans un coffre. Jamais de quoi vivre ni de quoi travailler. */
export const SAISIE = {
  coffres: ['coffre'],
  jamais: ['bois', 'outils', 'graines_plants', 'fourrage', 'paille', 'lin', 'sel', 'suif', 'pierre', 'argile', 'sable', 'planches'],
} as const;
