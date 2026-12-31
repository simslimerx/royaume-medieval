import type { Saison } from '../../carte/contrat';
import type { Besoin } from '../contrat';

/** Réglages des gens : besoins, allure, journée. Aucune logique ici. Les vitesses sont par heure de jeu (une heure = 20 s réelles à ×1 : on marche à 1,5 m/s à l'écran). */

/** Mètres par heure de jeu, sur l'herbe, sans charge : 3 m par seconde réelle à ×1. */
export const ALLURE = 30;
/** Charge portée en une fois (voir `POIDS`), et ralentissement à pleine charge. */
export const CAPACITE_PORTAGE = 4;
export const RALENTI_CHARGE = 0.25;
/** Ralentissement par la neige épaisse, hors des routes et dessus. */
export const RALENTI_NEIGE = { herbe: 0.6, route: 0.2 };

/** Place d'une personne debout (m) ; attente au plus devant une porte (minutes) ; écart que l'on fait en se croisant (m), et distance où l'on commence. */
export const FOULE = { place: 0.6, pas: 0.7, attente: 6, ecart: 0.32, distance: 1.3 };
/** Traces : neige à partir de laquelle on marque, durée des pas (heures), points gardés par piste, pistes gardées par personne, longueur d'un trait ; trajets comptés dès cette longueur (m), bouts arrondis à `maille` (m), nombre gardé, et ce qui en reste chaque jour. */
export const PISTES = { neige: 0.08, duree: 24, points: 80, parPersonne: 6, trait: 6, trajet: 6, maille: 2, trajets: 60, oubli: 0.75 };

/**
 * Brume que lève le personnage du joueur en marchant : rayon (m) autour de lui. Les cellules de brume font 8 m, et l'on découvre celles dont
 * le centre est à portée, comme autour d'un terrain (`RAYON_VUE`, 60 m).
 */
export const VUE_EN_MARCHE = 24;

/** Horaires des gens selon la saison : quand ils se lèvent et se couchent. La nuit elle-même vient de la lumière (`rendu/env.ts`). */
export const JOURNEE: Readonly<Record<Saison, { lever: number; coucher: number }>> = {
  printemps: { lever: 6, coucher: 20 },
  ete: { lever: 5.5, coucher: 21 },
  automne: { lever: 6.5, coucher: 19.5 },
  hiver: { lever: 7.5, coucher: 18 },
};

/** Heures des repas (début, fin) : on y mange dès qu'on a un peu faim. */
export const REPAS: readonly (readonly [number, number])[] = [[5, 9], [12, 14], [17.5, 21]];
/** On ne quitte pas son ouvrage pour un petit creux : loin du repas, il faut avoir plus faim (1 de plus par tant de mètres). */
export const DISTANCE_REPAS = 150;
export const DUREE_REPAS = 0.4;
/** Une ration nourrit une personne un jour. Sans manger, la faim est au plus haut en trois jours. */
export const FAIM_PAR_RATION = 1 / 3;
export const RATIONS_MAX_REPAS = 1.2;
/** On ne se met pas à table pour des miettes : pendant une moisson, mieux vaut en couper d'abord de quoi manger. */
export const RATIONS_MIN_REPAS = 0.3;
/** Cuisiner : durée en plus, bois brûlé, et distance (m) à laquelle on porte son repas jusqu'au feu. `verre` : ce qu'on boit d'un tonnelet à un repas. */
export const CUISINE = { duree: 0.3, bois: 0.25, distance: 40, verre: 0.05 };
/** L'entrain : au départ, part de chemin faite à chaque repas vers le plaisir de ce repas, et effet sur l'ouvrage (à 0, puis à 1). */
export const MORAL = { depart: 0.6, pas: 0.12, effet: [0.88, 1.08] as const };

export const SOMMEIL = {
  eveil: 0.04,
  /** Récupération par heure : dans un lit sous un toit, sous un toit, dehors. */
  lit: 0.08,
  toit: 0.065,
  dehors: 0.052,
};
export const REPOS = { travail: 0.07, marche: 0.03, calme: -0.1, sommeil: -0.12, pause: -0.3 };
export const FROID = {
  /** Montée par heure en plein hiver, dehors, de jour et de nuit ; puis sous un toit sans feu. */
  jour: 0.05,
  nuit: 0.1,
  toit: 0.02,
  /** En plus, sous un toit, par porte ou volet resté ouvert sur le dehors dans la pièce ; et part de la chaleur du feu alors perdue. */
  ouverture: 0.02,
  perte: 0.25,
  /** Descente par heure, au chaud, et par temps doux. */
  feu: -0.25,
  doux: -0.15,
  /** Part du froid de l'hiver que donne chaque saison, la nuit. */
  saisons: { printemps: 0.05, ete: 0, automne: 0.2, hiver: 1 } satisfies Record<Saison, number>,
};
/** En dessous de cette rigueur, il fait doux : pas de feu à entretenir. */
export const FROIDEUR_FEU = 0.3;
/** Bûches brûlées par heure, quand quelqu'un est là et qu'il fait froid ; bûches gardées près du feu ; seuil où l'on en rapporte. */
export const FEU = { bois: 0.1, capacite: 8, seuil: 4, ete: 1 };
/** En plein air, un feu réchauffe moins. */
export const FEU_DEHORS = 0.5;

/** À partir de quand un besoin fait changer d'occupation. */
export const SEUILS = {
  repas: 0.12,
  faim: 0.4,
  sommeilNuit: 0.25,
  sommeil: 0.97,
  reveil: 0.22,
  froid: 0.75,
  froidPasse: 0.35,
  repos: 0.9,
  reposPasse: 0.5,
};

/**
 * En route vers un endroit lointain que le joueur a donné. `pres` : détour au plus (m) pour un lit, un feu ou une réserve ; `faim` : sans vivres
 * sur lui, à partir d'où il songe à rentrer manger ; `jour` : mètres faits en un jour, à vol d'oiseau, pour compter les vivres ; `avance` : jours de vivres en plus, sur place ;
 * Pour savoir quand rentrer : `marge`, les jours de vivres qui lui restent en plus du retour ; `creux`, la faim qu'il accepte d'avoir en arrivant ; `parJour`, ce qu'elle monte en un jour ; `detours`, le chemin par rapport au vol d'oiseau.
 * `long` : à partir d'où il prend des vivres avant de partir, si une réserve est à moins de `pres` mètres ou de `detour` fois le trajet.
 * L'hiver, en route : `soir`, à cette distance au plus (m) il rentre dormir sous son toit et repart le matin (en un jour de neige il fait bien davantage, il finit donc par arriver) ; et il
 * renonce quand il ne lui reste que `tenir` de santé en plus de ce que coûte le retour, à `neige` mètres par jour, `selle` fois plus à cheval.
 * `chez` : au-delà, hors de tout voyage, il est loin de chez lui. Il dort alors là où il est, et rentre pour manger ou se chauffer. `epuise` : la même chose, quand il ne tient plus debout.
 */
export const ROUTE = { pres: 60, chez: 350, epuise: 200, faim: 0.6, jour: 280, avance: 1, marge: 0.5, creux: 0.85, parJour: 0.3, detours: 1.2, doute: 3, verifier: 30, long: 350, detour: 0.1, soir: 100, tenir: 0.3, neige: 150, selle: 2.5 };

/**
 * Enfermé, il sort (`evasion.ts`) : heures pour passer par une fenêtre ; pour ouvrir un mur et le refaire, selon ce dont il est ; pour une haie ou une clôture. `presse` : à partir de
 * quel besoin qu'il ne peut pas satisfaire dedans. `dures` : les murs de pierre et de brique.
 */
export const EVASION = { fenetre: 1 / 6, mur: 1.5, pierre: 3, haie: 1, presse: 0.5, dures: ['pierre', 'brique', 'pierre_taille', 'marbre'] as readonly string[] };
/** L'hiver ferme les gués : on prévient tant de jours avant qui est de l'autre côté. Trois : le temps de rentrer de loin, même en dormant deux fois en route. */
export const GUE = { prevenir: 3 };

/** Un besoin gêne à partir de `seuil` ; à 1, il ne reste que `reste` du rendement. */
export const GENE: Readonly<Record<Besoin, { seuil: number; reste: number }>> = {
  faim: { seuil: 0.5, reste: 0.5 },
  sommeil: { seuil: 0.6, reste: 0.5 },
  froid: { seuil: 0.5, reste: 0.6 },
  repos: { seuil: 0.7, reste: 0.7 },
  // Sans effet tant que `Simulation.soif` est absent.
  soif: { seuil: 0.7, reste: 0.7 },
};

/** Santé : jours pour tomber de 1 à 0 quand un besoin est à bout, et jours pour s'en remettre. */
export const SANTE = { bout: 0.97, jours: { faim: 5, froid: 3, sommeil: 10 }, guerison: 8 };
/**
 * « Un manque ralentit, il ne tue jamais » (décision du créateur). La santé ne descend pas sous `plancher` ; là, on est à bout et l'on garde le lit. On se relève quand la santé est revenue
 * à `releve` et que la faim, le froid et la soif sont sous `comble`. Seul, on se traîne au plus près dès qu'un besoin atteint `comble`, ou `urgent` s'il faut sortir du lit, à `allure` fois son pas.
 * Quelqu'un qui peut être là en `secours` heures lui apporte tout, et il reste couché ; passé ce délai sans que personne vienne, il se débrouille. `poignees` : ce qu'il ramasse à la fois, faute de réserve, et la part du temps ordinaire qu'il y met.
 */
export const A_BOUT = { plancher: 0.05, releve: 0.15, comble: 0.5, urgent: 0.8, allure: 0.5, secours: 3, poignees: 3, hate: 0.5 };

/** En passant d'un palier sans besoins au jeu entier : jours de répit au moins, pendant lesquels faim et froid gênent sans jamais affaiblir (`PLAFOND_REPIT`). Passé le jour `tard` de l'année, on n'a plus le temps de semer et de bâtir avant l'hiver : le répit va alors jusqu'au jour `printemps` de l'année suivante, celui des premiers légumes. */
export const REPIT = { jours: 10, tard: 14, printemps: 18 };
export const PLAFOND_REPIT = 0.8;

/** À partir de quand un besoin se montre au-dessus de la personne. */
export const SIGNES: Readonly<Record<Besoin, number>> = { faim: 0.5, froid: 0.5, sommeil: 0.85, repos: 0.85, soif: 0.6 };

/** Même à bout de forces, on garde cette part de ses moyens : assez pour se tirer d'affaire. */
export const VIGUEUR_MIN = 0.25;

export const HABILETE_ORDINAIRE = 0.7;
/** On apprend en travaillant : gain par heure, et plafond. */
export const APPRENTISSAGE = { heure: 0.001, max: 1.3 };
