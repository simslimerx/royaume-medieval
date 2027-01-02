import type { Sol } from '../../carte/contrat';

/** La vie d'un rang de vigne (`treilles.ts`), au mètre. Une campagne va du premier jour de l'hiver au dernier de l'automne. Aucune logique ici. */
export const VIGNE = {
  /** Paniers de raisin par mètre et par an, sur une terre ordinaire. Il en faut dix-huit pour presser chaque année (`metresPourPresser`). */
  paniers: 1,
  /** Mètres à planter pour presser chaque année, sur une terre ordinaire : un peu plus que les seize paniers d'une cuvée, car il s'en perd pendant qu'on vendange. Se dit partout où l'on plante. */
  metresPourPresser: 18,
  /** Et si l'on vendange seul : on cueille plus d'un jour avant de porter au pressoir, et un panier se gâte à terre pendant la nuit. */
  metresSeul: 19,
  /** Le coteau est son meilleur sol. Ailleurs qu'ici : `sinon`. */
  sols: { coteau: 1.2, plaine: 1, foret: 0.8, rive: 0.8, humide: 0.6 } as Readonly<Partial<Record<Sol, number>>>,
  sinon: 0.6,
  /** Heures d'ouvrage par mètre. Une culture de luxe : quatre pièces de raisin par heure sur une terre ordinaire (décision du créateur), quand la meilleure des autres en donne deux et demie. La taille se paie au même prix que la vendange. */
  heures: { tailler_vigne: 0.4, vendanger: 0.6 },
  /** On peut encore tailler les premiers jours du printemps. */
  tailleAuPrintemps: 4,
  /** Pas taillé du tout, il ne donne que cette part ; taillé à moitié, entre les deux. Il n'en meurt jamais. */
  sansTaille: 0.6,
  /** Qui n'a rien d'autre à faire y va jusqu'à cette distance (m). Le vigneron, lui, va partout. */
  auRepos: 60,
} as const;
export const CONSEIL_VIGNE = `Pour presser, il faut 16 paniers : plante au moins ${VIGNE.metresPourPresser} mètres de vigne, ${VIGNE.metresSeul} si tu vendanges seul.`;
