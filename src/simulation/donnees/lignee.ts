import type { IdMetier } from '../../donnees/metiers';
import type { FormeBijou, IdBijou } from '../../donnees/recettes';
import type { GenreTravail } from '../contrat';

/** Réglages de « Ma famille » (chapitre 5, partie B). Aucune logique ici. Un an de jeu est un an de vie (décision du créateur). */

/** Âges qui comptent. Avant `personne` ans, un enfant n'est pas dans la liste des gens : sa place est une formule. */
export const AGES_VIE = {
  berceau: 3, personne: 8, apprend: 12, adulte: 18, gris: 50, ancien: 60, vieux: 70,
  /** Ton personnage au premier jour ; et son âge tant qu'il n'a ni conjoint ni enfant, au plus. */
  depart: 20, seulAuPlus: 35,
  /** Un ouvrier, le jour où il se présente. Ceux que le jeu dessine déjà les cheveux gris ont l'âge du haut. */
  ouvrier: [19, 42], grisonnant: 45,
} as const;

/** Largeur d'un lit où l'on dort à deux (m). */
export const LIT_POUR_DEUX = 1.4;

/** Ouvrage et marche selon l'âge, en parts ; et l'appétit. La plus haute ligne atteinte. */
export const FORCES: readonly { des: number; ouvrage: number; marche: number; faim: number }[] = [
  { des: 0, ouvrage: 0.4, marche: 0.9, faim: 0.75 },
  { des: 12, ouvrage: 0.7, marche: 1, faim: 1 },
  { des: 18, ouvrage: 1, marche: 1, faim: 1 },
  { des: 60, ouvrage: 0.85, marche: 0.9, faim: 1 },
  { des: 70, ouvrage: 0.6, marche: 0.8, faim: 1 },
];
/** Les travaux doux : tout ce que fait un enfant de 8 à 11 ans, un ancien de 70 ans, et une mère qui se repose. */
export const DOUX: ReadonlySet<GenreTravail> = new Set<GenreTravail>(['cueillir', 'desherber', 'garnir_feu', 'ranger', 'approvisionner', 'replanter', 'glaner', 'soigner', 'apporter_graines', 'cuisiner', 'recolter_ruche', 'vendanger']);
/** Jamais avant dix-huit ans : ni mine, ni toit, ni forge, ni abattage, ni chasse. */
export const DANGEREUX: ReadonlySet<GenreTravail> = new Set<GenreTravail>(['abattre', 'arracher_souche', 'enlever_rocher', 'deplacer_rocher', 'prospecter', 'creuser', 'creuser_terre', 'extraire', 'effondrer', 'fondre', 'forger', 'forger_outil', 'tailler', 'reparer', 'boucherie', 'trier', 'chasser']);
/** Heures où un enfant de 8 à 11 ans aide de lui-même : trois par jour. Le reste, il joue. */
export const AIDE_ENFANT: readonly (readonly [number, number])[] = [[8.5, 10], [15, 16.5]];

export const COUR = {
  /** Années d'écart au plus. */
  ecart: 15,
  /** Barre au départ ; pour qui vient par lettre, tu lui plais déjà un peu. */
  depart: [30, 50], lettre: [45, 60],
  promenade: 8, offrir: 4, aSonGout: 12, fete: 10,
  /** Un bijou plaît à tous ; pour son prix, l'anneau plus que les autres. */
  bijoux: { bijoux_anneau_cuivre: 10, bijoux_bracelet_cuivre: 8, bijoux_argent: 15, bijoux_bracelet_argent: 12, bijoux_anneau_or: 20, bijoux_collier_argent: 13, bijoux: 24, bijoux_bracelet_or: 15, bijoux_diademe_lapis: 17, bijoux_emeraude: 20, bijoux_collier_lapis: 20, bijoux_bracelet_emeraude: 20, bijoux_diamant: 26, bijoux_couronne: 26 } as Readonly<Record<IdBijou, number>>,
  /** Heures de promenade, et mètres de la boucle ; jours entre deux cadeaux. */
  duree: 1, tour: 26, entreCadeaux: 3,
  /** Jours sans se voir avant que la barre baisse d'un point par jour. */
  oubli: 6,
  /** On peut demander à partir de ce point, sans être sûr ; au-dessus de `sur`, la réponse est oui. */
  oser: 55, sur: 70,
  /** Jours avant de redemander, et la barre après un refus. */
  refus: 12, apresRefus: 50,
  /** Estime du village sous laquelle une famille dit non. */
  estime: 40,
  /** Pour se promener : pas plus loin que cela (m). */
  portee: 150,
} as const;
/** Un beau bijou donné en dot fait parler de ta maison au loin : points de réputation, selon la forme. */
export const DOT_BIJOU: Readonly<Partial<Record<FormeBijou, number>>> = { collier: 1, diademe: 2, couronne: 3 };
/** Ce que l'on offre quand on n'a pas ce qu'il ou elle aime : un panier de vivres, en rations. */
export const PANIER = 2;

export const NOCES = {
  /** Jours avant la fête : au choix. */
  choix: [3, 6, 12],
  /** Heure de la fête, et sa durée. */
  heure: 15, duree: 3,
  /** Rations par invité. Pas assez de vivres : on attend tant de jours de plus. */
  rations: 1, attendre: 3,
  entrain: 0.2,
  /** La dot : un quart de la bourse de la famille, dans ces bornes ; et par lettre. */
  part: 0.25, dot: [50, 600], lettre: [200, 600],
} as const;

/** Un parti proposé par lettre. */
export const PARTI = {
  rang: 2, reputation: 40,
  /** Jour de l'année où la lettre arrive, et jours où elle attend une réponse. */
  jour: [4, 24], attente: 10,
  /** Jours où l'invité reste. */
  sejour: 3,
  /** Une fois sur combien il ou elle est du même sexe que toi : le jeu ne l'exclut pas. */
  meme: 0.15,
} as const;

export const NAISSANCE = {
  mere: [18, 42],
  /** Jours de vivres pour tous, avec une bouche de plus. */
  vivres: 10,
  /** Jours entre le souhait et la naissance ; jours au moins entre deux enfants ; enfants au plus. */
  attente: [44, 56], ecart: 96, auPlus: 4,
  /** Annoncée tant de jours avant. */
  annonce: 36,
  /** La mère se repose avant, et après. */
  repos: [12, 6],
  /** Un enfant sur trois est doué. */
  doue: 1 / 3,
} as const;
export const ADOPTER = { age: 30, enfant: [3, 11] } as const;

/** Ce que sait un jeune de dix-huit ans : seul, avec un maître, et doué. Il part de `debut`. */
export const SAVOIR = { debut: 0.4, seul: 0.7, maitre: 0.9, doue: 1.1, doueSeul: 0.85, enseigne: 0.9 } as const;
/** Les métiers proposés à douze ans. */
export const METIERS_ENFANT: readonly IdMetier[] = ['paysan', 'menuisier', 'charpentier', 'macon', 'boulanger', 'tisserand', 'potier', 'forgeron', 'bucheron', 'eleveur', 'cuisinier'];

/** Prénoms des enfants, des promis, et ce que propose « Au hasard ». Quatre-vingts de chaque. */
export const PRENOMS_VIE = {
  homme: 'Thomas,Jean,Aubin,Colin,Thibaut,Guillaume,Perrin,Étienne,Gautier,Renaud,Jehan,Hugues,Simon,Adam,Mathieu,Robin,Lucas,Martin,Nicolas,Josse,Lubin,Raoul,Evrard,Denis,Mahieu,Ancel,Bertin,Lambert,Amaury,Aymeric,Anselme,Arnaud,Augustin,Barthélemy,Basile,Baudouin,Benoît,Bernard,Bertrand,Blaise,Clément,Conrad,Enguerrand,Eudes,Fabien,Félix,Foulques,Gaspard,Geoffroy,Gérard,Germain,Gilles,Godefroy,Grégoire,Guy,Henri,Hilaire,Jacques,Joachim,Joseph,Julien,Laurent,Léonard,Louis,Marcel,Michel,Olivier,Philippe,Pierre,Quentin,Raymond,Rémi,Richard,Robert,Roland,Sylvain,Théobald,Tristan,Urbain,Vincent'.split(','),
  femme: 'Lise,Alix,Jeanne,Marie,Perrette,Margot,Isabeau,Agnès,Blanche,Cécile,Denise,Emma,Hélène,Mahaut,Odile,Sibylle,Yolande,Perrine,Colette,Guillemette,Adèle,Adeline,Aliénor,Amélie,Anne,Aude,Aurore,Béatrice,Berthe,Brigitte,Catherine,Charlotte,Claire,Clarisse,Clémence,Constance,Diane,Edith,Éléonore,Élise,Élisabeth,Ermeline,Estelle,Eugénie,Flore,Florence,Françoise,Geneviève,Gisèle,Héloïse,Hermine,Hildegarde,Honorine,Ida,Irène,Jacqueline,Josiane,Judith,Julienne,Laure,Léonie,Louise,Lucie,Madeleine,Marguerite,Marthe,Mathilde,Mélisande,Nicole,Oriane,Paule,Pétronille,Philippa,Radegonde,Rose,Rosalie,Solène,Sophie,Ursule,Viviane'.split(','),
} as const;
/** « Maison de … » : ce que propose le jeu pour le nom de ta maison. */
export const NOMS_MAISON = 'Brive,Combe,Valmont,Rocheval,Clairval,Montfort,Beaupré,Aubrac,Fontclaire,Hautefeuille,Malaval,Noirmont,Sauveterre,Vertbois,Longpré,Chantemerle,Bellerive,Grandval,Froidefont,Pierrelée'.split(',');
/** Un nom, un prénom : au plus tant de lettres. */
export const LONGUEUR_NOM = 20;
/** Lignes de la chronique que l'on garde. */
export const LIVRE_AU_PLUS = 3000;

/** La fin d'une vie : tirée entre ces âges, et jusqu'à `mieux` ans de plus pour qui a bien vécu. `retraite` : l'âge où un ouvrier se repose. */
export const FIN = {
  ans: [66, 76], mieux: 4, retraite: 65,
  /** Entrain perdu par la maisonnée, et jours où l'on en parle. */
  peine: 0.15, deuil: 6,
  /** Annoncée tant de jours avant. */
  annonces: [48, 12, 3],
} as const;
export const SUCCESSION = {
  /** L'héritier garde cette part de l'estime. */
  estime: 2 / 3,
  neveu: 22,
  /** Un ouvrier plus âgé que cela ne s'adopte plus. */
  apprenti: 45,
  /** Ce que l'ancien savait à ce point s'apprend `vite` fois plus vite. */
  maitre: 1, vite: 2,
  dot: 200,
  /** Jours avant de pouvoir se remarier. */
  veuvage: 48,
} as const;

/** Les autres foyers (lot B6). */
export const VILLAGEOIS = {
  /** Âge où l'on prend le métier de la maison ; où l'on peut se marier, et où c'est sûr ; une chance par an d'ici là. */
  metier: 16, mariage: 20, auPlusTard: 25, chance: 0.4,
  /** Un chef de famille plus vieux laisse la maison à l'aîné marié. */
  reprise: 60,
  mere: [18, 42], enfants: 3, ecart: 2, naissance: 0.5,
  /** Personnes sous un toit, et dans tout le pays, au plus : au-delà, on ne naît plus. */
  auPlus: 8, pays: 300,
  /** Lignes que garde la chronique du village, et au-delà de combien par saison on les regroupe. */
  lignes: 400, parSaison: 3,
} as const;

/** Tes couleurs (lot B7) : choisies en devenant paysan libre (décision du créateur). Dix teintes, quatre dessins, comme sur la maquette. */
export const TEINTES = {
  bleu: { nom: 'Bleu', teinte: '#2d5490' }, rouge: { nom: 'Rouge', teinte: '#a8322a' }, vert: { nom: 'Vert', teinte: '#3a7048' }, violet: { nom: 'Violet', teinte: '#693f78' }, noir: { nom: 'Noir', teinte: '#352c34' },
  orange: { nom: 'Orangé', teinte: '#b8662e' }, turquoise: { nom: 'Bleu-vert', teinte: '#2f7d76' }, or: { nom: 'Jaune d’or', teinte: '#dfae3e' }, creme: { nom: 'Crème', teinte: '#efe6d0' }, gris: { nom: 'Gris', teinte: '#8d8f94' },
} as const;
export type Teinte = keyof typeof TEINTES;
export const DESSINS_FANION = { uni: 'Uni', moities: 'Moitiés', bandes: 'Bandes', croix: 'Croix' } as const;
export type DessinFanion = keyof typeof DESSINS_FANION;
export const RANG_COULEURS = 2;

/** Les maladies douces (lot B8). `froid` : à partir d'où l'on gèle ; `heures` passées ainsi dans l'hiver avant de tomber malade ; un malade à la fois pour `pour` personnes. */
export const MALADIES = { froid: 0.7, heures: 12, jours: [3, 5], ouvrage: 0.75, pour: 8, fievre: 0.25, feu: 1.5, herbes: 1.25 } as const;
