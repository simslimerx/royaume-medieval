/**
 * RÉGLAGES des deux jauges, de 0 à 100. L'ESTIME : ce que pensent ceux qui vivent chez toi, aujourd'hui. La RÉPUTATION : ce qu'on dit de toi ailleurs, et
 * qui dure des années. Une année fait 48 jours.
 */
export const JAUGE = { depart: 50, max: 100 } as const;

/** Points d'estime gagnés ou perdus par jour, selon la part prise en tout (%). Elle monte vite à 0, baisse un peu à 30, beaucoup à 60, d'un coup à 100. */
export const ESTIME_IMPOTS: readonly (readonly [number, number])[] = [[0, 0.8], [10, 0.4], [25, 0], [30, -0.15], [40, -0.6], [60, -3], [80, -12], [100, -40]];
/** Lieux communs : par jour et par lieu. Gratuit, il plaît ; en panne, il agace. Au-delà de `lieux`, on ne compte plus. */
export const ESTIME_COMMUNS = { gratuit: 0.1, panne: -0.15, lieux: 4 } as const;
/** D'un coup. */
export const ESTIME_EVENEMENTS = { grace: 15, fete: 5, don: 4, partage: 8, affaire_laissee: -3, /** Le joueur fait partir ceux qu'il loge : renvoyés, ou chassés par un loyer (décision du créateur : « un gros coup […] genre 9 »). */ renvoi: -9 } as const;
export type EvenementEstime = keyof typeof ESTIME_EVENEMENTS;

/** Années pour qu'une très mauvaise réputation redevienne ordinaire, toute seule. Bien se conduire la réduit de moitié, au plus. */
export const OUBLI_REPUTATION = { annees: 5.5, soins: 2 } as const;
/** Points perdus selon la part du village partie. Un départ seul compte au moins `un`, et chacun au plus `un` de plus : dans un hameau de deux familles, en perdre une n'est pas en perdre la moitié. */
export const PERTE_DEPARTS: readonly (readonly [number, number])[] = [[0, 0], [0.5, 32], [1, 50]];
export const PERTE_UN_DEPART = 9;
/** Une famille chassée à 100 % fait bien plus de bruit qu'une famille partie après deux années difficiles. */
export const BRUIT_DEPART: readonly (readonly [number, number])[] = [[25, 0.8], [40, 0.8], [60, 1], [100, 1.4]];
export const REPUTATION_EVENEMENTS = { renvoi: -4, injustice: -8, dette: -6 } as const;
export type EvenementReputation = keyof typeof REPUTATION_EVENEMENTS;
/** Ce qui compte comme de bons traitements, en part de 0 à 1 ; ensemble, 1 au plus. */
export const SOINS = { estime: 0.4, impots: 0.3, fete: 0.15, don: 0.15, hote: 0.1 } as const;

/** Ce que change la réputation : 1, c'est l'ordinaire. Jamais 0 : quelqu'un finit toujours par tenter sa chance, et le marchand passe encore. */
export const EFFETS_REPUTATION = {
  familles: [[0, 0.08], [25, 0.5], [45, 1], [60, 1], [100, 1.6]],
  metiers: [[0, 0.15], [25, 0.5], [45, 1], [60, 1], [100, 1.4]],
  visiteurs: [[0, 0.15], [25, 0.5], [45, 1], [60, 1], [100, 1.5]],
  /** Part des passages du marchand qu'il fait vraiment. */
  marchand: [[0, 0.5], [25, 0.75], [45, 1]],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;
/** Estime ET réputation hautes : au-dessus de `seuil`, jusqu'à tant de mieux à 100. */
export const BIENVEILLANCE = { seuil: 60, familles: 0.25, habilete: 0.15, prix: 0.1 } as const;
