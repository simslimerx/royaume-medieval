import type { Saison } from '../../carte/contrat';
import type { Gibier } from '../../carte/gibier';
import type { IdMetier } from '../../donnees/metiers';
import type { Contenu } from '../contrat';

/**
 * La chasse : le gibier, l'équipement, les réserves du pays. Aucune logique ici. Repère : un quartier de viande vaut 2,2 rations, une journée de paysan dix pièces.
 * CE SONT LES RÉSERVES QUI BORNENT TOUT, comme pour la pêche et les collets : quoi qu'on fasse, à combien que l'on soit, il ne revient que tant de bêtes par jour dans
 * TOUT le pays. Petit et moyen gibier réunis donnent moins d'une ration par jour, doublé à la demande du créateur (« la petite chasse peut rapporter plus ») :
 * mesuré sur cinq pays, un an à temps plein rend cinq à huit quartiers. Une bête tirée rend un peu plus qu'une bête prise au collet : on l'a choisie.
 */

/** Ce que l'on a en main. L'arc, contre un chevreuil, demande un affût ; contre un renard, des pointes de fer. */
export type Moyen = 'fronde' | 'filet' | 'arc' | 'arc_long' | 'epieu' | 'epieu_acier';
/** Tout ce qui se fabrique pour chasser. */
export type IdEquipement = Moyen | 'pointes' | 'affut' | 'cor';
export type FondsGibier = 'lapins' | 'oiseaux' | 'eaux' | 'renard' | 'chevreuil' | 'grand' | 'sanglier' | 'loup' | 'ours';

export interface FicheEquipement {
  nom: string;
  /** « une fronde » ; « ta fronde ». */
  un: string;
  ton: string;
  /** Après « Chasser » : « à la fronde ». */
  avec?: string;
  /** Niveau 1 à 30 où c'est le bon moment ; on peut la faire jusqu'à trois niveaux d'avance. */
  niveau: number;
  recettes: readonly Contenu[];
  /** Heures de qui n'est pas du métier ; un homme du métier va une fois et demie plus vite. */
  heures: number;
  metier?: IdMetier;
  /** Personne d'autre ne sait la faire. `forge` : il lui faut aussi un feu, et une enclume et un soufflet si c'est le joueur. */
  requis?: true;
  forge?: true;
  /** Essais avant qu'elle casse ; absent : elle dure toujours. L'affût, lui, se compte en jours (`AFFUT`). */
  essais?: number;
  /** À quoi elle sert, en une phrase courte. */
  sert: string;
}
export const EQUIPEMENTS_CHASSE: Readonly<Record<IdEquipement, FicheEquipement>> = {
  fronde: { nom: 'Fronde', un: 'une fronde', ton: 'ta fronde', avec: 'à la fronde', niveau: 3, recettes: [{ peaux: 0.25 }], heures: 1, essais: 40, sert: 'Petits oiseaux et perdrix.' },
  filet: { nom: 'Filet à oiseaux', un: 'un filet', ton: 'ton filet', avec: 'au filet', niveau: 5, recettes: [{ osier: 2, tissu: 0.5 }, { osier: 2, fil: 1 }], heures: 3, metier: 'vannier', essais: 15, sert: 'Oiseaux, perdrix et canards.' },
  arc: { nom: 'Arc de chasse', un: 'un arc', ton: 'ton arc', avec: 'à l’arc', niveau: 7, recettes: [{ bois: 3, tissu: 0.5, plumes: 0.25 }, { bois: 3, fil: 1, plumes: 0.25 }], heures: 12, metier: 'menuisier', essais: 60, sert: 'Lièvre, perdrix, canard, faisan ; plus tard, renard et chevreuil.' },
  pointes: { nom: 'Pointes de fer', un: 'des pointes de fer', ton: 'tes pointes de fer', niveau: 8, recettes: [{ fer: 1 }], heures: 3, metier: 'forgeron', requis: true, forge: true, essais: 60, sert: 'Avec l’arc, pour le renard.' },
  affut: { nom: 'Affût de branches', un: 'un affût', ton: 'ton affût', niveau: 11, recettes: [{ bois: 4 }], heures: 3, sert: 'Avec l’arc, on y attend le chevreuil. Il tient un an.' },
  arc_long: { nom: 'Arc long', un: 'un arc long', ton: 'ton arc long', avec: 'à l’arc long', niveau: 12, recettes: [{ planches: 3, tissu: 1, cire: 0.5 }], heures: 36, metier: 'menuisier', requis: true, essais: 120, sert: 'Tout ce que prend l’arc, et le chevreuil sans affût. Avec un titre : la biche et le cerf.' },
  epieu: { nom: 'Épieu ferré', un: 'un épieu', ton: 'ton épieu', avec: 'à l’épieu', niveau: 14, recettes: [{ bois: 2, fer: 2 }], heures: 9, metier: 'forgeron', requis: true, forge: true, essais: 20, sert: 'Avec un titre : le sanglier, à plusieurs.' },
  cor: { nom: 'Cor de chasse', un: 'un cor', ton: 'ton cor', niveau: 15, recettes: [{ bronze: 2 }], heures: 12, metier: 'fondeur', requis: true, forge: true, sert: 'Tes gens l’entendent de partout, et la battue est plus sûre.' },
  epieu_acier: { nom: 'Épieu d’acier', un: 'un épieu d’acier', ton: 'ton épieu d’acier', avec: 'à l’épieu d’acier', niveau: 17, recettes: [{ bois: 2, acier: 2 }], heures: 12, metier: 'forgeron', requis: true, forge: true, essais: 40, sert: 'Avec un titre : sanglier, loup et ours, avec moins de risque.' },
};
export const IDS_EQUIPEMENT = Object.keys(EQUIPEMENTS_CHASSE) as readonly IdEquipement[];
/** Un homme du métier va tant de fois plus vite. */
export const MAIN_DU_METIER = 1.5;

export interface FicheGibier {
  nom: string;
  noms: string;
  /** « une perdrix » ; « les perdrix ». */
  un: string;
  les: string;
  feminin?: true;
  fonds: FondsGibier;
  /** Chance d'un essai, l'arme en main, en plein jour et seul. */
  moyens: Readonly<Partial<Record<Moyen, number>>>;
  /** Un chien dressé : tant de fois plus de chance. */
  chien?: number;
  heures: number;
  saisons: readonly Saison[];
  donne: Contenu;
  /** Il faut un titre de noblesse. */
  titre?: true;
  /** Le meuble à poser que l'on rapporte. */
  trophee?: string;
  /** Risque d'être blessé, seul, avec l'épieu ferré ou avec celui d'acier. Absent : il ne fait que fuir. */
  danger?: Readonly<Partial<Record<Moyen, number>>>;
}
const REPOS: readonly Saison[] = ['ete', 'automne', 'hiver'];
export const FICHES_GIBIER: Readonly<Record<Gibier, FicheGibier>> = {
  lapin: { nom: 'lapin', noms: 'lapins', un: 'un lapin', les: 'les lapins', fonds: 'lapins', moyens: { arc: 1 / 2, arc_long: 0.55 }, chien: 1.5, heures: 1.5, saisons: REPOS, donne: { viande: 0.35, peaux: 0.4 } },
  lievre: { nom: 'lièvre', noms: 'lièvres', un: 'un lièvre', les: 'les lièvres', fonds: 'lapins', moyens: { arc: 1 / 2, arc_long: 0.55 }, chien: 1.5, heures: 1.5, saisons: REPOS, donne: { viande: 0.5, peaux: 0.5 } },
  oiseau: { nom: 'petit oiseau', noms: 'petits oiseaux', un: 'un petit oiseau', les: 'les petits oiseaux', fonds: 'oiseaux', moyens: { fronde: 1 / 2, filet: 3 / 4 }, heures: 1.5, saisons: REPOS, donne: { viande: 0.15, plumes: 0.06 } },
  perdrix: { nom: 'perdrix', noms: 'perdrix', un: 'une perdrix', les: 'les perdrix', feminin: true, fonds: 'oiseaux', moyens: { fronde: 1 / 2, filet: 2 / 3, arc: 1 / 2, arc_long: 0.55 }, heures: 1.5, saisons: REPOS, donne: { viande: 0.3, plumes: 0.1 } },
  canard: { nom: 'canard', noms: 'canards', un: 'un canard', les: 'les canards', fonds: 'eaux', moyens: { filet: 1 / 2, arc: 1 / 2, arc_long: 0.55 }, heures: 1.5, saisons: REPOS, donne: { viande: 0.45, plumes: 0.12 } },
  faisan: { nom: 'faisan', noms: 'faisans', un: 'un faisan', les: 'les faisans', fonds: 'eaux', moyens: { arc: 1 / 2, arc_long: 0.55 }, chien: 1.5, heures: 1.5, saisons: REPOS, donne: { viande: 0.5, plumes: 0.18 } },
  renard: { nom: 'renard', noms: 'renards', un: 'un renard', les: 'les renards', fonds: 'renard', moyens: { arc: 1 / 4, arc_long: 1 / 4 }, chien: 2, heures: 3, saisons: ['printemps', 'ete', 'automne', 'hiver'], donne: { fourrures: 1 } },
  chevreuil: { nom: 'chevreuil', noms: 'chevreuils', un: 'un chevreuil', les: 'les chevreuils', fonds: 'chevreuil', moyens: { arc: 0.4, arc_long: 0.5 }, heures: 3, saisons: REPOS, donne: { viande: 2, peaux: 1 } },
  biche: { nom: 'biche', noms: 'biches', un: 'une biche', les: 'les biches', feminin: true, fonds: 'grand', moyens: { arc_long: 1 / 3 }, heures: 5, saisons: ['ete', 'automne'], donne: { viande: 4, peaux: 2 }, titre: true },
  cerf: { nom: 'cerf', noms: 'cerfs', un: 'un cerf', les: 'les cerfs', fonds: 'grand', moyens: { arc_long: 1 / 4 }, heures: 6, saisons: ['ete', 'automne'], donne: { viande: 6, peaux: 2 }, titre: true, trophee: 'bois_cerf' },
  sanglier: { nom: 'sanglier', noms: 'sangliers', un: 'un sanglier', les: 'les sangliers', fonds: 'sanglier', moyens: { epieu: 1 / 4, epieu_acier: 1 / 3 }, heures: 5, saisons: ['automne', 'hiver'], donne: { viande: 5, peaux: 1 }, titre: true, trophee: 'hure_sanglier', danger: { epieu: 0.4, epieu_acier: 0.2 } },
  loup: { nom: 'loup', noms: 'loups', un: 'un loup', les: 'les loups', fonds: 'loup', moyens: { epieu_acier: 1 / 3 }, heures: 5, saisons: ['automne', 'hiver'], donne: { fourrures: 2 }, titre: true, trophee: 'peau_loup', danger: { epieu_acier: 0.25 } },
  ours: { nom: 'ours', noms: 'ours', un: 'un ours', les: 'les ours', fonds: 'ours', moyens: { epieu_acier: 1 / 9 }, heures: 6, saisons: REPOS, donne: { viande: 6, fourrures: 3 }, titre: true, trophee: 'peau_ours', danger: { epieu_acier: 0.5 } },
};
/** Bêtes que l'on peut prendre au plus, et combien il en revient par jour. `lapins` : la réserve des collets, c'est la même (`COLLETS.fonds`). */
export const FONDS_GIBIER: Readonly<Record<Exclude<FondsGibier, 'lapins'>, { readonly plein: number; readonly parJour: number }>> = {
  oiseaux: { plein: 4, parJour: 0.4 },
  eaux: { plein: 3, parJour: 0.24 },
  renard: { plein: 1, parJour: 1 / 16 },
  chevreuil: { plein: 1, parJour: 1 / 20 },
  // Une réserve pleine et ce qui revient pendant leurs saisons : deux par an, mesuré sur un an à trois (en moyenne, jamais plus de 45 % des repas).
  grand: { plein: 1, parJour: 1 / 26 },
  sanglier: { plein: 1, parJour: 1 / 24 },
  loup: { plein: 1, parJour: 1 / 20 },
  ours: { plein: 1, parJour: 1 / 48 },
};
export const CHASSE = {
  /** Rang (1 à 6) qui donne le droit au gros gibier : la petite noblesse, dès Écuyer. */
  titre: 5,
  niveauTitre: 21,
  /** À l'aube et au crépuscule : tant de fois plus de chance, tant d'heures autour. */
  aube: { part: 1.5, autour: 1.5 },
  /** Les canards, dans la brume. */
  brume: 1.25,
  /** Un chasseur de métier : jusqu'à cette part de mieux, selon son habileté. */
  metier: 1 / 3,
  plafond: 0.9,
  /** Où l'on vient d'en prendre une, les autres se méfient pendant tant de jours ; et tant de jours, le groupe en compte une de moins. */
  mefiance: { jours: 6, part: 0.6 },
  partie: 10,
  /** On se tient à cette distance du milieu du groupe, au plus (m) ; et l'on cherche jusqu'où une place à pied sec. */
  portee: 14,
  place: 34,
  /** À plusieurs : tant de fois la chance d'un seul, et la part du risque. */
  aPlusieurs: { chance: [1, 1.5, 2], ours: [1, 2, 3], danger: [1, 0.6, 0.35] },
  /** Le cor : la part du risque qui reste. */
  cor: 0.7,
  /** Un compagnon compte s'il est à tant de mètres quand la bête paraît. */
  ensemble: 25,
} as const;
export const AFFUT = { jours: 48, rayon: 60 } as const;
/** Dix jours, une demi-heure par jour, et un quartier de viande au premier. `tot`, `tard` : les heures de la séance. */
export const CHIEN = { seances: 10, heures: 0.5, viande: 1, niveau: 9, tot: 7, tard: 19 } as const;
/** Heures à moitié d'ouvrage ; un soigneur guérit deux fois plus vite. */
export const BLESSURE = { heures: 96, ouvrage: 0.5, soigneur: 2 } as const;
/** Le chasseur à la solde : il cherche seul le petit gibier à tant de mètres de chez lui, une fois toutes les tant d'heures, jamais plus de `prises` bêtes en attente de rangement. */
export const CHASSEUR = { rayon: 220, pause: 2, gibiers: ['faisan', 'canard', 'lapin', 'lievre', 'perdrix', 'oiseau'] as readonly Gibier[] } as const;
/** Une nouvelle de chasse se dit pendant tant d'heures. */
export const DIRE_CHASSE = 12;
/** Jusqu'où la page La chasse cherche le groupe le plus proche (m). */
export const REPERER = 300;
