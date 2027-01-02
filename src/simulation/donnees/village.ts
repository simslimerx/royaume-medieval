import type { IdMetier } from '../../donnees/metiers';
import type { IdBijou } from '../../donnees/recettes';
import type { IdRessource } from '../../donnees/ressources';
import type { Gout } from './familles';

/** Réglages de la vie des familles installées : leur compte, leur bonheur, l'aide, le départ, les maisons laissées (chapitre 5, lots A3 à A5). Aucune logique ici. */

/** Jour de travail, en part d'une année : 41 sur 48. Tout se compte en pièces, au prix des choses. */
export const COMPTE_FAMILLE = {
  jours: 41,
  /** Ce que mange un adulte ou un grand enfant par jour ; un petit (avant `petit` ans) la moitié. */
  nourriture: 2.25,
  petit: 6,
  /** Bois, sel, habits, entretien du toit : par personne et par an. */
  besoins: 40,
  /** Jours de vivres que porte leur charrette. */
  arrivee: 30,
  /** De ce qui s'ajoute au grenier, la part mise de côté pour la maison, une fois gardé de quoi vivre tant de jours, selon leur caractère. */
  cote: 0.5,
  garde: { econome: 60, depensier: 10, ordinaire: 30 },
  /** Heure où l'on fait les comptes du jour ; heure où le loyer est chez toi. */
  soir: 20,
  versement: 12,
} as const;

/** L'année des récoltes va d'un été au suivant : elle s'annonce le premier jour de l'été. Une sur six est une disette, jamais deux de suite ; une sur six est bonne. */
export const RECOLTES = { debut: 12, disette: 1 / 6, bonne: 5 / 6, part: { bonne: 1.25, ordinaire: 1, disette: 0.35 }, annonce: 3 } as const;
export type AnneeRecolte = keyof typeof RECOLTES.part;

/** Ce que chacun apporte pour son loyer : son grain, ou son ouvrage. */
export const LOYER_EN: Readonly<Partial<Record<IdMetier, IdRessource>>> = {
  paysan: 'ble', bucheron: 'bois', boulanger: 'pain', tisserand: 'tissu', brodeur: 'tissu', potier: 'poterie', meunier: 'farine', brasseur: 'biere', menuisier: 'planches', charpentier: 'planches', macon: 'pierre', forgeron: 'clous',
};

/** Le bonheur, de 0 à 100 : ce qu'on ajoute à `base` (table C4 de la conception). */
export const BONHEUR = {
  base: 50, nourris: 10, faim: -25, toit: 10, fuite: -15, travail: 10, sansClients: -5, commun: 2, communs: 4, panne: -2, amis: 5, querelle: -5, cadeau: 10, estime: 5,
  impots: [[0, 10], [10, 5], [25, 0], [40, -20], [60, -40], [100, -60]],
  /** Il change au plus de tant par jour. */
  pas: 10,
  content: 60, triste: 30,
  /** Jours sous `triste` avant d'annoncer leur départ ; puis jours avant de partir. */
  patience: 12, preavis: 12,
  /** Un cadeau s'oublie en tant de jours. */
  oubli: 12,
  /** Voisins : à moins de tant de mètres. */
  voisins: 60, brouille: 0.2,
} as const satisfies Record<string, unknown>;
/** Jours sans de quoi entretenir la maison avant que le toit fuie. */
export const TOIT = { fuit: 12, reparer: { paille: 6, bois: 2 } } as const satisfies { fuit: number; reparer: Partial<Record<IdRessource, number>> };

/** « Il nous manque huit jours de pain » : quand il leur reste moins de `jours` devant eux et qu'ils mangent plus qu'ils ne gagnent. Ils attendent `attente` jours une réponse, et ne redemandent pas avant `ecart`. */
export const AIDE = { jours: 8, attente: 6, ecart: 12 } as const;

/** Offrir ce qu'ils aiment : le bonheur et l'estime y gagnent `double` fois ce que donne un autre cadeau. Un goût, une chose que l'on sait faire ou cueillir. */
export const OFFRIR: Readonly<Record<Gout, { ressource: IdRessource; quantite: number }>> = {
  fleurs: { ressource: 'teinture', quantite: 2 }, bois_sculpte: { ressource: 'planches', quantite: 3 }, betes: { ressource: 'laine', quantite: 2 }, lumiere: { ressource: 'bougies', quantite: 4 }, jardin: { ressource: 'graines_plants', quantite: 4 },
};
export const DOUBLE = 2;
/** Un bijou offert à une famille compte tant de fois un cadeau ordinaire ; pour son prix, le bracelet plus que les autres. */
export const FOIS_BIJOU: Readonly<Record<IdBijou, number>> = {
  bijoux_anneau_cuivre: 1, bijoux_bracelet_cuivre: DOUBLE, bijoux_argent: DOUBLE, bijoux_bracelet_argent: 3, bijoux_anneau_or: DOUBLE, bijoux_collier_argent: DOUBLE, bijoux: DOUBLE, bijoux_bracelet_or: 4, bijoux_diademe_lapis: 3, bijoux_emeraude: 3, bijoux_collier_lapis: 3, bijoux_bracelet_emeraude: 5, bijoux_diamant: 4, bijoux_couronne: 5,
};
/** Une famille renvoyée a tant de jours pour partir. */
export const RENVOI = { delai: 12 } as const;

/** Acheter à crédit : une part comptant, le reste sur la récolte, en deux ans ; jamais plus de `plafond` de ce qu'ils viennent de gagner. */
export const CREDIT = { comptant: 1 / 3, ans: 2, plafond: 0.35 } as const;

/** Une maison laissée : proposée au joueur pendant un an, à son plein prix ; une autre famille, elle, en paie `part`. Elle s'abîme de 1 à `fin` en un an, puis jusqu'à `ruine`. */
export const LAISSEE = { part: 0.5, jours: 48, fin: 0.4, ruine: 0.2 } as const;
/** Chassés par le joueur, ceux qu'il loge (décision du créateur : « tout peut arriver ») : une fois sur sept environ, leur maison est mise à terre ; deux sur cinq, elle n'est plus que la moitié d'elle-même (`reste`) ; sinon, rien. */
export const COLERE_DU_DEPART = { aTerre: 0.15, abimee: 0.4, reste: 0.5 } as const;

/** Installée quand on ne pouvait pas encore lever de loyer, une famille est prévenue tant de jours avant son premier. */
export const PREVENIR_LOYER = 12;
/** Patience, de 0 à 1 : le patient attend le plus longtemps. */
export const PATIENCES = { patient: 1, ordinaire: [0, 0.6] } as const;
/** Un lieu commun sert à qui habite à moins de tant de mètres. */
export const PORTEE_COMMUN = 60;
/** Remettre en état un lieu commun en panne, tout de suite. */
export const REMISE_COMMUN: Partial<Record<IdRessource, number>> = { bois: 4, pierre: 4 };
/** Ce qu'on retient au journal de l'estime et de la réputation. */
export const JOURNAL = 12;
