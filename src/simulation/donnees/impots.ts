/**
 * RÉGLAGES des impôts, d'après `docs/CONCEPTION-RICHESSE.md` (partie 5) et les réponses du créateur. Rien n'est encore branché : il n'y a pas de familles.
 * Un taux est un pourcentage libre, de 0 à 100, sans plafond.
 */

/** Ce que paie une famille, dans l'ordre où l'argent passe entre ses mains : chacun se prend sur ce qu'il reste après le précédent. */
export const IMPOTS_FAMILLE = ['banalites', 'marche', 'loyer', 'taille'] as const;
/** Ce que paient les autres : marchands, voyageurs, vassaux. */
export const IMPOTS_AUTRES = ['foire', 'peage', 'redevances'] as const;
export type ImpotFamille = (typeof IMPOTS_FAMILLE)[number];
export type IdImpot = ImpotFamille | (typeof IMPOTS_AUTRES)[number];

/** `rang` : celui qui en donne le droit. `depart` : le taux proposé la première fois (%). */
export const IMPOTS: Readonly<Record<IdImpot, { nom: string; rang: number; depart: number; porte: string; /** Quand plusieurs familles vivent là. */ portes?: string }>> = {
  banalites: { nom: 'Banalités', rang: 5, depart: 10, porte: 'ce qu’on moud, cuit ou presse chez toi' },
  marche: { nom: 'Taxe de marché', rang: 4, depart: 5, porte: 'les ventes faites au marché' },
  loyer: { nom: 'Loyer et cens', rang: 2, depart: 10, porte: 'le revenu de la famille logée chez toi', portes: 'le revenu des familles logées chez toi' },
  taille: { nom: 'Taille', rang: 5, depart: 5, porte: 'le revenu de chaque foyer' },
  foire: { nom: 'Droits de foire', rang: 6, depart: 5, porte: 'les ventes faites à la foire' },
  peage: { nom: 'Péage', rang: 6, depart: 5, porte: 'la valeur de ce qui passe' },
  redevances: { nom: 'Redevances des vassaux', rang: 6, depart: 10, porte: 'le revenu de leur fief' },
};
/** On verse tous les six jours, soit huit fois par an. */
export const JOURS_VERSEMENT = 6;

/** Part du revenu (%) où l'on change de mot. Jusqu'à `supportable`, personne ne part à cause des impôts. */
export const POIDS = { supportable: 25, lourd: 40 } as const;
/**
 * Jours avant qu'une famille PRESSÉE fasse ses bagages, selon ce qu'on lui prend en tout (% de ce qu'elle gagne), depuis le premier versement. Entre deux
 * lignes, on passe de l'une à l'autre en douceur. Une année fait 48 jours, une saison 10 à 14.
 */
export const DEPARTS: readonly (readonly [number, number])[] = [[25, 96], [40, 48], [50, 11], [60, 9], [70, 6], [80, 4.5], [90, 3], [100, 1.2]];
/** La plus patiente attend tant de fois plus longtemps que la plus pressée. L'écart se referme quand on prend davantage : à 100 %, tout le monde part ensemble. */
export const PATIENCE = { facteur: 2.5, pleine: 40 } as const;
/** Jours, sans impôt du tout, pour oublier une colère entière. À `supportable`, elle ne s'oublie pas ; entre les deux, en proportion. */
export const APAISEMENT = 24;
/** On prévient quand il reste au plus tant de jours, ou cette part de sa patience. */
export const PREAVIS = { jours: 12, part: 0.35 } as const;
/** « Faire grâce » : tous les impôts des familles s'arrêtent tant de jours. */
export const GRACE_JOURS = 12;
/** Une charrette de déménagement : ce qu'une famille peut charger, dans l'unité de poids des ressources. */
export const CHARGEMENT = 40;
