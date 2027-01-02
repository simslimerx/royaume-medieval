import type { Saison } from '../../carte/contrat';

/** Les périodes sèches et l'arrosage. Aucune logique ici. Allumés avec les cultures (`activerCultures`). */

export const SECHERESSE = {
  /** Chance d'une période sèche dans chaque saison. */
  chance: { printemps: 0.1, ete: 0.75, automne: 0.1, hiver: 0 } satisfies Record<Saison, number>,
  /** Durée en jours, de la plus courte à la plus longue ; et la première année, plus douce. */
  duree: [3, 5] as const,
  premiereAnnee: [2, 3] as const,
  /** Annoncée tant de jours avant. */
  annonce: 2,
  /** Un pays qui vient d'allumer ce réglage a au moins tant de jours tranquilles. Un pays neuf n'en a jamais la première saison. */
  repit: 6,
  /** Jours sans eau pour qu'une plante ordinaire ait tout à fait soif, et jours pour s'en remettre. */
  assoiffer: 2.5,
  remettre: 1,
  /** Croissance perdue par une plante tout à fait assoiffée. */
  ralenti: 0.6,
  /** Au-delà de cette soif, la récolte diminue, de cette part par jour, sans jamais descendre sous `reste` à cause du sec. */
  souffre: 0.9,
  perte: 0.05,
  reste: 0.6,
  /** À partir de cette soif, on en parle et l'on peut arroser. */
  visible: 0.15,
};
export const EAU = {
  /** Objets du dehors où l'on puise. */
  puits: ['puits', 'puits_fortune', 'fontaine'] as readonly string[],
  /** Un champ à moins de tant de mètres d'une rivière ou d'un lac garde son fond d'eau : il ne souffre que de cette part. */
  proche: 15,
  partProche: 0.3,
  /** On ne va pas chercher l'eau plus loin (m). */
  loin: 80,
  /** Mètres carrés arrosés avec une charge de seaux, et heures d'ouvrage par mètre carré. */
  seau: 50,
  heures: 0.02,
  /** Un champ arrosé tient tant de jours. */
  tient: 2,
};
/** Notés pour plus tard : rigoles, citernes. */
