import type { IdMetier } from '../../donnees/metiers';
import type { IdRessource } from '../../donnees/ressources';

/** Réglages de l'argent qui circule entre les familles, le joueur et le marchand (chapitre 5, lots A6 et A7). Aucune logique ici. */

export interface FicheArtisan {
  /** Ce qu'il fait, et que l'on trouve chez lui : le premier est son ouvrage de tous les jours. */
  vend: readonly IdRessource[];
  /** Combien de familles il peut servir (table C2 de la conception). Absent : il a toujours de l'ouvrage. */
  sert?: number;
  /** Son atelier, chez lui : un objet du dehors, ou un meuble qui tient sous l'auvent. */
  atelier?: { genre: 'exterieur' | 'meuble'; type: string };
}
export const ARTISANS: Readonly<Partial<Record<IdMetier, FicheArtisan>>> = {
  paysan: { vend: ['ble', 'legumes'] },
  bucheron: { vend: ['bois'] },
  boulanger: { vend: ['pain'], sert: 7, atelier: { genre: 'exterieur', type: 'four_banal' } },
  meunier: { vend: ['farine'], sert: 15, atelier: { genre: 'meuble', type: 'meule_bras' } },
  brasseur: { vend: ['biere'], sert: 27, atelier: { genre: 'meuble', type: 'cuve_biere' } },
  tisserand: { vend: ['tissu'], sert: 40, atelier: { genre: 'meuble', type: 'metier_tisser' } },
  brodeur: { vend: ['tissu'], sert: 40 },
  potier: { vend: ['poterie'], sert: 55, atelier: { genre: 'exterieur', type: 'four_potier' } },
  menuisier: { vend: ['planches'], sert: 12 },
  charpentier: { vend: ['planches'], sert: 12 },
  macon: { vend: ['pierre'], sert: 12 },
  boutiquier: { vend: [], sert: 10 },
  barbier: { vend: [], sert: 12 },
  banquier: { vend: [], sert: 12 },
  forgeron: { vend: ['clous', 'outils'], sert: 20, atelier: { genre: 'meuble', type: 'enclume' } },
};
export const CLIENTS = {
  /** Part de son temps que le marchand et les gens de passage donnent à un artisan, même seul au village. */
  dehors: 0.15,
  /** Ce qu'y ajoute une commande du joueur, pendant tant de jours. */
  commande: 0.25,
  jours: 24,
  /** Au-dessous, il n'a « pas de clients » : il cultive et se loue à la journée. */
  peu: 0.2,
} as const;

/** Ce qu'une personne achète aux autres en un an, au prix du catalogue : 45 pièces, 180 pour quatre (table A11). */
export const COURSES: Readonly<Partial<Record<IdRessource, number>>> = { pain: 20, legumes: 4, bois: 6, poterie: 3, tissu: 5, farine: 3, biere: 4 };
/** Les bons vivants aiment la bière et le pain frais. */
export const GOURMAND = 1.5;
/** Une bourse pleine dépense plus : tant de fois plus, au-delà de ces pièces, `max` au plus. L'argent d'un artisan qui réussit revient ainsi au village. */
export const LARGESSE = { des: 300, max: 2.5 } as const;
/** Une fois tous les six jours, trois jours après le loyer. */
export const JOUR_DES_COURSES = 3;

export const PRIX_VILLAGE = {
  min: 0.7, max: 1.5,
  /** Il change au plus de tant par jour. */
  pas: 0.05,
  /** Un artisan tout juste occupé vend à tant de fois la valeur ; l'exposant adoucit. Un seul boulanger pour sept familles : 1,3 ; deux : 0,86. */
  plein: 1.3, doux: 0.6,
  /** Le grain est plus cher de l'hiver aux récoltes, et une année de disette. */
  grain: ['ble', 'farine', 'pain', 'biere'] as readonly IdRessource[], soudure: 1.15, disette: 1.25, bonne: 0.92,
  caractere: { genereux: 0.9, mefiant: 1.1 } as Readonly<Record<string, number>>,
} as const;

/** À chaque passage, le marchand a pour chaque famille une seconde bourse, et il lui vend du sel et du fer. */
export const MARCHAND_FAMILLES = { achete: 35, vend: 10, heure: 12, reste: 25 } as const;
/** Pièces qu'une famille garde toujours sur elle : au-dessous, elle échange sans pièces, et son loyer se paie en récolte. */
export const GARDE_PIECES = 15;
/** Ce qu'une famille garde devant elle avant de vendre au joueur, en jours de vie. */
export const GARDE_VENTE = 12;

/** Commander un meuble : jours d'attente avant qu'on s'y mette, selon le rang du joueur (paysan : à son tour ; haute noblesse : tout de suite), et jours d'ouvrage par pièce de valeur. */
export const COMMANDE = { attente: [6, 5, 3, 2, 1, 0], valeurParJour: 14, max: 3, /** Un tabouret se fait soi-même : on ne commande rien de moins cher. */ min: 20, mains: ['menuisier', 'charpentier', 'forgeron', 'macon', 'brodeur'] as readonly IdMetier[] } as const;

/** Louer les bras d'un ouvrier du joueur : la famille demande toujours. Elle paie son salaire et un peu plus ; il est chez elle tant de jours. */
export const BRAS = { jours: 4, prix: 1.25, rapporte: 1.5, attente: 2, ecart: 16, bourse: 60 } as const;

/** Farine laissée au moulin du joueur par une famille qui y moud : un sac sur dix, dès le rang de gens de métier, s'il y a un meunier. Une famille y moud tant de sacs par an. */
export const PART_DU_MEUNIER = { rang: 3, part: 0.1, sacs: 7.2 } as const;
/** Heures où la planche de vente est dehors. */
export const PLANCHE = { de: 7.5, a: 18 } as const;
/** L'argent qui reste ne dort pas : au jour anniversaire, une fois la maison servie, une famille dépense la moitié de ce qui dépasse sa réserve en fête et en habits, chez ses voisins d'abord ; et les plus riches aident le plus pauvre. Ce qu'elle a mis de côté en ouvrage et en grain au-delà de `cote` y passe aussi, pour moitié. */
export const PLAISIR_DU_RESTE = { des: 60, part: 0.5, max: 600, riche: 400, don: 0.15, donMax: 120, pauvre: 60, cote: 400 } as const;
/** Moins de tant de jours de vivres, et des pièces : on achète de quoi manger, au voisin, au joueur, sinon à ceux du dehors, un quart plus cher. */
export const ACHETER_A_MANGER = { sous: 8, jusqua: 12, dehors: 1.25 } as const;
/** Alerte : en moyenne, moins de tant de pièces par famille. */
export const PIECES_RARES = 8;
