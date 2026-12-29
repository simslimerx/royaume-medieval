import type { Saison } from '../../carte/contrat';

/**
 * LA MÉTÉO (`activerMeteo`) : tous ses nombres. Aucune logique ici.
 * Le ciel d'un jour se calcule d'après le numéro du pays et la date (`meteo-ciel.ts`) : rien ne s'enregistre, et l'on connaît demain avec certitude.
 */

/** Ce que montre l'icône : un seul temps par jour. `tempete` est celle de l'usure, `sec` la période sèche de l'eau : la météo les montre, elle ne les décide pas. */
export type Temps = 'beau' | 'nuage' | 'pluie' | 'orage' | 'vent' | 'brume' | 'neige' | 'tempete' | 'sec';

/** Jours de chaque temps dans la saison. Le reste est beau ou nuageux. `orage` : de tant à tant. */
export const JOURS_DE: Readonly<Record<Saison, { readonly pluie: number; readonly orage: readonly [number, number]; readonly vent: number; readonly brume: number; readonly neige: number }>> = {
  printemps: { pluie: 3, orage: [1, 1], vent: 1, brume: 0, neige: 0 },
  ete: { pluie: 2, orage: [1, 2], vent: 0, brume: 0, neige: 0 },
  automne: { pluie: 4, orage: [1, 1], vent: 1, brume: 1, neige: 0 },
  hiver: { pluie: 0, orage: [0, 0], vent: 1, brume: 1, neige: 3 },
};
/** Part des jours sans rien qui ont quelques nuages : cela ne change que l'icône et un peu la lumière. */
export const NUAGEUX = 0.35;

/** Heures de chaque temps : `des` et `avant` bornent son début et sa fin, `duree` sa longueur. `force` : 0..1 à l'écran. */
export const HEURES: Readonly<Record<'pluie' | 'orage' | 'neige' | 'vent' | 'brume', { readonly des: number; readonly avant: number; readonly duree: readonly [number, number]; readonly force: readonly [number, number] }>> = {
  pluie: { des: 5, avant: 22, duree: [4, 8], force: [0.45, 0.75] },
  // L'après-midi, quand la chaleur est montée ; il dure « quelques heures » (décision du créateur).
  orage: { des: 13, avant: 20, duree: [3, 4], force: [0.95, 1] },
  neige: { des: 5, avant: 23, duree: [5, 10], force: [0.5, 1] },
  vent: { des: 6, avant: 21, duree: [14, 15], force: [0.7, 1] },
  brume: { des: 4, avant: 11, duree: [5, 7], force: [0.8, 1] },
};
/** Une pluie sur huit dure la journée, plus fine. */
export const PLUIE_LONGUE = { chance: 1 / 8, des: 6, fin: 20, force: 0.4 };
/** Heures que met un temps à se lever, puis à passer. */
export const MONTEE = { debut: 0.7, fin: 0.9 };

export const METEO = {
  /** Jours tranquilles après l'allumage, dans un pays neuf comme dans un ancien : ni pluie, ni orage, ni gelée. */
  calme: 10,
  /** Pluie et neige : ouvrage dehors en moins. Sous l'orage, qui n'a pas d'abri continue, plus lentement. */
  dehors: { pluie: 0.9, neige: 0.9, orage: 0.75 },
  /** Mouillé, on se refroidit un peu plus vite ; jamais au-delà de ce froid-là, bien avant qu'il n'affaiblisse. */
  froid: { plus: 0.15, plafond: 0.45 },
  /** Un champ mouillé tient tant de jours, comme arrosé. */
  arrose: 2,
  /** L'herbe pousse mieux, pendant tant d'heures après la pluie. */
  herbe: { plus: 1.2, heures: 24 },
  /** Part du foin coupé que la pluie emporte, une seule fois par coupe. */
  foin: 1 / 3,
  /** Un jour de vent sèche le foin tant de fois plus vite. */
  sechage: 2,
  /** On ne commence pas à faucher s'il doit pleuvoir d'ici tant de jours : le temps de couper, et de sécher à moitié. Au-delà, on rentrera un peu vert. */
  sentir: 2,
  peche: 1.2,
  /** Force de l'orage à partir de laquelle on s'abrite, et jusqu'où l'on va chercher un toit (m). */
  abri: { force: 0.4, rayon: 60 },
};
/** Après un gros temps, la terre colle pendant tant d'heures. Le vent sec la sèche. Au-dessus de `sentier.sol`, sous 1 : c'est un sentier de terre (`MARCHE_SENTIER`). */
export const BOUE = { heures: 24, sol: 0.8, charrette: 1.2, sec: 8 };
/** La gelée tardive : un printemps sur trois, jamais le premier d'un pays. */
export const GELEE = {
  chance: 1 / 3,
  /** Jours du printemps (0 : le premier) où elle peut venir, et l'heure où elle mord. */
  jours: [4, 9] as const,
  heure: 5,
  annonce: 2,
  /** Au plus tant de récolte perdue, pour une plante qui sort à peine ; plus rien à partir de cette croissance. Raves, choux et seigle, qui ont leur propre `gel`, n'y perdent rien. */
  perte: 0.25,
  jeune: 0.6,
};
/** Couvrir un champ de paille : mètres carrés par botte, heures par mètre carré. */
export const PAILLAGE = { surface: 10, heures: 0.01 };
/** La foudre tombe une fois par orage sur deux, sur un arbre à l'écart : quelques branches à ramasser. L'arbre reste debout, personne n'est touché. */
export const FOUDRE = { chance: 0.5, loinDesGens: 15, pres: 14, loin: 55, bois: 3 };
