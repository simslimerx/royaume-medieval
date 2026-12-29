/** RÉGLAGES des lieux communs : une zone que le joueur trace, et tout ce qui s'y trouve sert à tous. */

/** Ce qui se partage, par type de meuble ou d'objet, et comment on le nomme. Le reste d'une zone reste à soi. */
export const PARTAGES: Readonly<Record<string, 'four' | 'moulin' | 'puits' | 'fumoir'>> = {
  four_pain: 'four', four_double: 'four', moulin: 'moulin', moulin_eau: 'moulin', moulin_vent: 'moulin', four_banal: 'four', puits: 'puits', puits_fortune: 'puits', fumoir: 'fumoir',
};
/** Cases d'une zone, au plus et au moins. */
export const ZONE_COMMUNE = { min: 4, max: 400 } as const;
/** À partir de ce rang (petite noblesse), se servir d'un lieu commun peut coûter les banalités. Avant, c'est gratuit. */
export const RANG_BANALITES = 5;
/** Chaque famille qui s'en sert l'entretient tant de jours, puis passe la main. */
export const TOUR_ENTRETIEN = 6;
/** Un lieu commun s'use de 1 à 0 en tant de jours sans soin ; à 0, il est en panne. Entretenu, il se remet en autant de jours. */
export const USURE_COMMUN = { jours: 48, remise: 8 } as const;
/** En panne, les familles qui s'en servaient se débrouillent moins bien : elles gagnent un peu moins, par lieu, jusqu'à `max`. */
export const GENE_PANNE = { parLieu: 0.06, max: 0.2 } as const;
