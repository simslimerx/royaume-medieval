import type { IdMetier } from '../../donnees/metiers';

/** Réglages des familles (chapitre 5, partie A). Aucune logique ici. */

/** Combien de familles au plus, selon le niveau de richesse du joueur : la plus haute ligne atteinte. Au rang 1, une seule, dès le niveau 3 (décision du créateur). */
export const FAMILLES_PAR_NIVEAU: readonly (readonly [niveau: number, familles: number])[] = [[3, 1], [6, 2], [7, 3], [8, 4], [9, 5], [10, 6], [11, 8], [15, 12], [20, 20], [25, 35]];

export const VENUE = {
  /** Jours entre le moment où l'on peut recevoir et la première demande : au moins, au plus. */
  premiere: [3, 8],
  /** Jours entre deux demandes. */
  ecart: 12,
  /** Heure du matin où l'on se met en route. */
  heure: 6,
  /** Jours où ils attendent une réponse, puis repartent sans rancune. */
  attente: 3,
  /** De l'eau à moins de tant de mètres. */
  eau: 100,
  /** Une maison ou une terre est « près » de l'eau à cette distance. */
  presDeLEau: 60,
  /** L'homme s'arrête à cette distance du joueur (m). */
  portee: 3.5,
} as const;

/** L'annonce au babillard, pour un métier précis : frais de route en jours de salaire ; quelqu'un répond dans ces jours-là ; passé ce délai, les pièces reviennent. Un artisan qu'on appelle a de quoi. */
export const ANNONCE = { salaires: 10, reponse: [4, 8], rendu: 20, bourse: [300, 600] } as const;

/** Un ouvrier fonde sa famille : après deux ans à la solde du joueur ; refusé, il ne redemande qu'un an plus tard. Il a mis de côté tant de pièces par an, dans ces bornes. */
export const FONDER = { jours: 96, apresRefus: 48, parAn: 60, bourse: [80, 300] } as const;

export const PARCELLE = {
  /** Part de la surface voulue qui leur suffit, et au plus combien de fois cette surface. */
  assez: 0.75,
  trop: 2,
  /** Chaque côté, au moins (m). */
  cote: 7,
  /** Écart avec un mur du joueur (m). */
  mur: 1,
} as const;

/** Taux du loyer tant que la page Impôts n'est pas ouverte (`impots.ts`, lot A4). Pas de loyer avant ce rang. */
export const LOYER = { taux: 0.1, rang: 2 } as const;

/** Jours ouvrés d'une année de 48 jours ; ce que rapportent les autres jours, et un enfant. */
/** `adulte` : ce que gagne par an chaque adulte au-delà de deux, quand les anciens et les jeunes vivent sous le même toit. */
export const GAIN = { jours: 41, enfant: 80, adulte: 170, autres: 10, auMetier: 0.6 } as const;

export interface MetierDeFamille {
  metier: IdMetier;
  /** Mètres carrés demandés. */
  surface: number;
  /** Ce qu'elle produit en un an, deux parents et deux enfants, si elle a des clients (table A6 de la conception). */
  produit: number;
  /** Tirages : un paysan vient plus souvent qu'un forgeron. */
  poids: number;
  /** Hors du tirage : vient pourtant d'elle-même, pour cette part des demandes, là où tant de familles vivent déjà. À part, pour que les autres se présentent comme avant. */
  rare?: { part: number; familles: number };
}
export const METIERS_FAMILLES: readonly MetierDeFamille[] = [
  { metier: 'paysan', surface: 400, produit: 900, poids: 3 },
  { metier: 'bucheron', surface: 80, produit: 900, poids: 2 },
  { metier: 'boulanger', surface: 120, produit: 1070, poids: 2 },
  { metier: 'tisserand', surface: 120, produit: 1150, poids: 2 },
  { metier: 'potier', surface: 120, produit: 1150, poids: 2 },
  { metier: 'menuisier', surface: 150, produit: 1230, poids: 2 },
  { metier: 'charpentier', surface: 150, produit: 1230, poids: 1 },
  { metier: 'macon', surface: 150, produit: 1230, poids: 1 },
  { metier: 'forgeron', surface: 150, produit: 1310, poids: 1 },
  // On les fait venir par une annonce : d'eux-mêmes, ils ne passent pas par ici.
  { metier: 'meunier', surface: 120, produit: 1070, poids: 0 },
  { metier: 'brasseur', surface: 120, produit: 1110, poids: 0 },
  { metier: 'boutiquier', surface: 120, produit: 1250, poids: 0 },
  { metier: 'barbier', surface: 100, produit: 1150, poids: 0 },
  { metier: 'banquier', surface: 150, produit: 1500, poids: 0 },
  // Par une annonce, ou d'elle-même, rarement, dans un village déjà formé (choix du créateur).
  { metier: 'brodeur', surface: 120, produit: 1500, poids: 0, rare: { part: 1 / 16, familles: 4 } },
];
/** La toute première demande une petite terre : à ce niveau, on n'a guère de place. */
export const SURFACE_PREMIERE = 150;

/** Bourse à l'arrivée (pièces). */
export const BOURSE: readonly [number, number] = [40, 300];
/** Ce qu'on lit de leur fortune, d'après la bourse. */
export const FORTUNES: readonly (readonly [au_moins: number, mot: string, elle: string])[] = [[220, 'à l’aise', 'à l’aise'], [120, 'modeste', 'modeste'], [0, 'pauvre', 'pauvre']];

export type Caractere = 'econome' | 'depensier' | 'patient' | 'fier' | 'travailleur' | 'bon_vivant' | 'genereux' | 'mefiant';
export const CARACTERES: Readonly<Record<Caractere, { nom: string; phrase: string }>> = {
  econome: { nom: 'Économe', phrase: 'Garde beaucoup de côté.' },
  depensier: { nom: 'Dépensier', phrase: 'Achète du neuf très vite.' },
  patient: { nom: 'Patient', phrase: 'Supporte plus longtemps un impôt lourd.' },
  fier: { nom: 'Fier', phrase: 'Soigne d’abord ce qui se voit de la rue.' },
  travailleur: { nom: 'Travailleur', phrase: 'Produit un peu plus que les autres.' },
  bon_vivant: { nom: 'Bon vivant', phrase: 'Aime la bonne table et la bière.' },
  genereux: { nom: 'Généreux', phrase: 'Donne volontiers à ses voisins.' },
  mefiant: { nom: 'Méfiant', phrase: 'Met du temps à t’estimer.' },
};
export type Gout = 'fleurs' | 'bois_sculpte' | 'betes' | 'lumiere' | 'jardin';
export const GOUTS: Readonly<Record<Gout, string>> = { fleurs: 'les fleurs', bois_sculpte: 'le bois sculpté', betes: 'les bêtes', lumiere: 'la lumière', jardin: 'le jardin' };
/** Les couleurs des blasons (planche 8). */
export const COULEURS = {
  rouge: { nom: 'le rouge', teinte: '#a8322a' }, bleu: { nom: 'le bleu', teinte: '#2d5490' }, vert: { nom: 'le vert', teinte: '#3a7048' }, or: { nom: 'le jaune d’or', teinte: '#dfae3e' },
  violet: { nom: 'le violet', teinte: '#693f78' }, orange: { nom: 'l’orangé', teinte: '#b8662e' },
} as const;
export type Couleur = keyof typeof COULEURS;

export const NOMS_FAMILLES = [
  'Caron', 'Moreau', 'Lefèvre', 'Picard', 'Garnier', 'Mercier', 'Faure', 'Rousseau', 'Chevalier', 'Gautier', 'Perrin', 'Boucher', 'Colin', 'Vidal', 'Renard', 'Lambert', 'Marchand', 'Dufour', 'Blanchard', 'Barbier',
  'Fontaine', 'Rivière', 'Noël', 'Lemoine', 'Masson', 'Royer', 'Prévost', 'Charpentier', 'Guérin', 'Meunier', 'Bertin', 'Aubry', 'Carpentier', 'Huet', 'Maillard', 'Deschamps', 'Bailly', 'Collet', 'Fournier', 'Gillet',
] as const;
export const PRENOMS = {
  homme: ['Colin', 'Thibaut', 'Guillaume', 'Perrin', 'Étienne', 'Gautier', 'Renaud', 'Jehan', 'Hugues', 'Simon', 'Adam', 'Mathieu', 'Robin', 'Lucas', 'Martin', 'Nicolas'],
  femme: ['Jeanne', 'Marie', 'Alix', 'Perrette', 'Margot', 'Isabeau', 'Agnès', 'Blanche', 'Cécile', 'Denise', 'Emma', 'Hélène', 'Mahaut', 'Odile', 'Sibylle', 'Yolande'],
} as const;

/** Âges à l'arrivée. Pas de nourrisson dans ce lot : il lui faut son berceau (partie B). */
export const AGES = { parent: [22, 40], enfant: [3, 15], ado: 12, adulte: 16, vieux: 60 } as const;

/** Leur chantier. Une journée d'un adulte y compte tant d'heures ; `heures` : ce que demandent la maison, puis chaque ouvrage du jardin. */
export const CHANTIER_FAMILLE = {
  /** Heures du jour où ils bâtissent. */
  journee: [[7, 12], [13, 18]],
  /** Jours pour la maison entière : à deux adultes, puis à un seul. Elle est couverte aux quatre cinquièmes : du neuvième au douzième jour. */
  jours: [[10, 12], [13, 14]],
  /** Part de ce temps que prend chacune des dix étapes, des piquets au nettoyage : on voit la maison avancer chaque jour. */
  etapes: [0.03, 0.08, 0.14, 0.16, 0.16, 0.12, 0.13, 0.06, 0.06, 0.06],
  /** Heures d'une journée de chantier. */
  parJour: 10,
  /** Une journée pour chacun, une fois la maison finie : le potager, le tas de bois, la clôture. */
  jardin: ['potager', 'bois', 'cloture'],
} as const;

/** Un jour sur sept, ils se reposent (décision du créateur). */
export const REPOS_TOUS_LES = 7;
