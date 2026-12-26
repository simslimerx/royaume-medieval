import type { IdRessource } from '../../donnees/ressources';

/** Réglages de l'usure douce. Aucune logique ici. Une année compte 48 jours. */

/** Jours pour qu'un toit neuf soit à refaire ; ce qu'il faut par m² pour le remettre à neuf quand tout est usé. */
export const TOITS_USES: Readonly<Record<string, { jours: number; ressource: IdRessource; parMetre: number }>> = {
  chaume: { jours: 120, ressource: 'paille', parMetre: 0.6 },
  // Des bardeaux fendus à la hache : du bois, pas des planches.
  bardeaux: { jours: 144, ressource: 'bois', parMetre: 0.2 },
  tuiles: { jours: 576, ressource: 'tuiles', parMetre: 0.15 },
  tuiles_brunes: { jours: 576, ressource: 'tuiles', parMetre: 0.15 },
  tuiles_vernissees: { jours: 720, ressource: 'tuiles', parMetre: 0.15 },
  lauzes: { jours: 960, ressource: 'pierre', parMetre: 0.2 },
  ardoise: { jours: 960, ressource: 'ardoise', parMetre: 0.15 },
  plomb: { jours: 1200, ressource: 'plomb', parMetre: 0.05 },
  cuivre: { jours: 1200, ressource: 'cuivre', parMetre: 0.05 },
  toit_dore: { jours: 1200, ressource: 'ardoise', parMetre: 0.15 },
};
export const ENTRETIEN = {
  /** Paliers du dessin : au-dessus de chaque seuil. En dessous du dernier, le toit est troué. */
  paliers: { neuf: 0.75, patine: 0.5, vieilli: 0.25 },
  /** On prévient ici, bien avant que cela gêne (`gene`). */
  alerte: 0.45,
  gene: 0.25,
  /** Un toit à bout laisse passer autant de froid que cette part de porte ouverte. Jamais plus. */
  fuite: 0.5,
  /** On ne répare pas ce qui est presque neuf. */
  reparable: 0.9,
  /** Heures par m² tout usé, et au moins. */
  heures: 0.3,
  min: 1,
};
/** Clôtures légères : jours pour vieillir, bûches et heures par mètre pour les redresser. Cela ne gêne jamais rien. La pierre ne s'use pas. */
export const CLOTURES_USEES = { types: ['cloture_piquets', 'cloture_tressee'] as readonly string[], jours: 288, alerte: 0.35, bois: 0.12, heures: 0.05, min: 0.5 };
export const TEMPETE = {
  /** Chance d'une année sans tempête, puis d'une seule ; sinon deux. Jamais la première année. */
  aucune: 0.25,
  une: 0.55,
  /** Jours de l'année où elle peut venir : l'automne d'abord, le printemps pour la seconde. */
  jours: [[27, 36], [3, 11]] as const,
  /** Heure où elle se lève, où elle frappe, et durée. */
  debut: 14,
  coup: 18,
  duree: 8,
  /** Part d'entretien qu'elle ôte à un toit, et trous qu'elle y laisse. Les autres couvertures tiennent. */
  toits: { chaume: { ote: [0.15, 0.25], trous: [1, 3] }, bardeaux: { ote: [0.06, 0.1], trous: [1, 1] } } as Readonly<Record<string, { ote: readonly [number, number]; trous: readonly [number, number] }>>,
  /** Jamais plus bas qu'ici, toits touchés au plus, et part des toits exposés. */
  plancher: 0.1,
  auPlus: 3,
  part: 0.5,
  /** Mètres de clôture couchés, chance qu'un épouvantail le soit. */
  cloture: 3,
  epouvantail: 0.6,
  /** Redresser : heures, et bûche pour la clôture. */
  redresser: { cloture: 0.5, epouvantail: 0.3, bois: 1 },
};
/**
 * Un petit feu de toit, vite éteint (décision du créateur). Une étincelle d'un foyer allumé ; jamais la première année, au plus un tous les deux
 * ou trois ans. Il n'abîme que le toit : ni meuble, ni réserve, ni personne. Tuile, ardoise, pierre et métal ne brûlent pas.
 */
export const FEU_DE_TOIT = {
  /** Années entre deux dates possibles, et chance que ce soit la plus longue. */
  annees: [2, 3] as const,
  longue: 0.5,
  /** Jours de l'année où il peut prendre : les premiers froids. Il lui faut un foyer allumé et quelqu'un près de lui dans les jours qui suivent. */
  jours: [36, 43] as const,
  fenetre: 4,
  /** Un pays qui vient d'allumer ce réglage a tant de jours tranquilles. */
  repit: 6,
  /** Chance qu'il prenne ce jour-là, selon la couverture ; un garde-feu devant le foyer la multiplie. */
  chance: { chaume: 1, bardeaux: 0.25 } as Readonly<Record<string, number>>,
  gardeFeu: 0.03,
  /** Minutes pour l'éteindre ; en moins avec un puits ou une rive à moins de `eau` m, et par personne de plus (deux au plus) ; et au moins. */
  minutes: 50,
  eauProche: 20,
  parBras: 5,
  min: 15,
  eau: 40,
  /** Les voisins à moins de tant de mètres accourent aussi : plus loin, il serait éteint avant qu'ils arrivent. */
  appel: 15,
  /** Part d'entretien ôtée au toit : la plus petite s'il est éteint au plus vite, la plus grande au plus lent. */
  ote: [0.1, 0.2] as const,
  /** On en parle encore tant d'heures après. */
  dit: 6,
};
