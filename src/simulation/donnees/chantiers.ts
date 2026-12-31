import type { IdRessource } from '../../donnees/ressources';
import type { Recette } from '../../donnees/recettes';
import type { EtapeMaison, IdEtape } from '../contrat';

/** Réglages des chantiers. Les quantités et les jours viennent des recettes (`src/donnees/recettes.ts`). Aucune logique ici. */

/** Les six grandes phases que connaît le dessin (`AvancementMaison`, `src/rendu/chantiers/maison.ts`). */
export const ETAPES_MAISON = ['fondations', 'murs', 'charpente', 'toit', 'ouvertures', 'sols'] as const;
export type PhaseMaison = (typeof ETAPES_MAISON)[number];
/**
 * Les dix étapes d'un chantier de maison, dans l'ordre (décision du créateur : les mêmes dans les règles, les dessins et la page Royaume).
 * Noms et parts sont ceux d'`etapesChantier` du dessin ; un essai vérifie qu'ils restent pareils. `part` : ce que l'étape prend du travail
 * et des matériaux de sa phase. Portes et fenêtres n'en ont pas : chacune a son propre devis.
 */
export const ETAPES_CHANTIER: readonly { id: EtapeMaison; nom: string; phase: PhaseMaison; part?: number }[] = [
  // Des piquets et un cordeau : du travail, mais la pierre n'est demandée qu'aux fondations.
  { id: 'piquets', nom: 'Piquets et cordeau', phase: 'fondations', part: 0.22 },
  { id: 'fondations', nom: 'Tranchées et fondations', phase: 'fondations', part: 0.78 },
  { id: 'murs_bas', nom: 'Murs à mi-hauteur', phase: 'murs', part: 0.5 },
  { id: 'murs', nom: 'Murs finis, linteaux', phase: 'murs', part: 0.5 },
  { id: 'charpente', nom: 'Charpente', phase: 'charpente', part: 1 },
  { id: 'toit_bas', nom: 'Lattis, premiers rangs', phase: 'toit', part: 0.45 },
  { id: 'toit', nom: 'Toit à moitié couvert', phase: 'toit', part: 0.55 },
  { id: 'portes', nom: 'Portes, tous les pans', phase: 'ouvertures' },
  { id: 'fenetres', nom: 'Fenêtres, faîtage et rives', phase: 'ouvertures' },
  { id: 'sols', nom: 'Sols, patine, nettoyage', phase: 'sols', part: 1 },
];
export const NOMS_ETAPES: Readonly<Record<IdEtape, string>> = {
  ...(Object.fromEntries(ETAPES_CHANTIER.map((e) => [e.id, e.nom])) as Record<EtapeMaison, string>), ouvrage: 'Fabrication', pose: 'Pose',
};
/** Part du travail d'un mur qui va aux fondations, et du travail d'un toit qui va à la charpente. */
export const PART_FONDATIONS = 0.2;
export const PART_CHARPENTE = 0.35;
/** Ce dont est faite une charpente, quand la couverture est d'autre chose. */
export const BOIS_CHARPENTE: readonly IdRessource[] = ['bois', 'planches'];
/** Heures de jeu pour changer d'avis : ce qu'on enlève n'est démoli qu'après. Annuler dans l'intervalle ne coûte rien. */
export const DELAI_DEMOLITION = 6;
/** Se posent aussitôt et sans rien coûter, tant que `activerOuvrages` n'a pas été appelé : clôtures et haies (les tracés). Murs libres, sols peints, ponts et portails n'ont alors pas de chantier non plus. Un rang de vigne, lui, se plante toujours (`treilles.ts`) : il donne du raisin. */
export const IMMEDIATS: ReadonlySet<string> = new Set(['trace']);
/** Une maison se bâtit plus vite que ne le comptent les prix de l'artisan : part des heures de la recette. Seul, une petite maison prend une semaine. */
export const RYTHME_MAISON = 0.5;
/** La première maison que l'on conseille à qui commence : tout s'y trouve à portée de main, et elle est couverte avant l'hiver. */
export const PREMIERE_MAISON = { l: 3, h: 3, mur: 'bois', toit: 'chaume', sol: 'terre_battue', porte: 'porte_planches', fenetre: 'volet_bois', fenetres: 0, meubles: ['foyer', 'paillasse'] } as const;
/** Celle que la caravane apporte en pièces. */
export const MAISON_CARAVANE = { l: 4, h: 3, mur: 'bois', toit: 'chaume', sol: 'bois', porte: 'porte_planches', fenetre: 'volet_bois', fenetres: 2, meubles: ['lit_planches', 'foyer'] } as const;
/** Heures d'ouvrage qu'une personne seule fait en un jour, marche et repas ôtés : pour annoncer une durée. */
export const HEURES_BATIES_PAR_JOUR = 9.5;
/** Heures pour mettre un meuble en place une fois porté. */
export const HEURES_POSE = 0.2;
/** Sans le métier, on ne sait faire que des ouvrages de ce niveau de richesse au plus, moins bien et moins vite. */
export const SANS_METIER = { niveau: 2, habilete: 0.7, qualite: 0.6 };
/** On ne se met à l'ouvrage que s'il y a de quoi tenir tant d'heures : cela évite les allers-retours. */
export const HEURES_AVANCE = 1.5;
/** Ressources que l'on n'a pas : où en trouver. */
export const OU_TROUVER: Readonly<Partial<Record<IdRessource, string>>> = {
  bois: 'abats un arbre ou ramasse des branches', pierre: 'casse un rocher ou ramasse des pierres', paille: 'coupe des herbes hautes, des fougères ou des roseaux, ou moissonne du blé', osier: 'coupe-en dans les roseaux ou au bord de l’eau', argile: 'ramasse-en au bord de l’eau',
  planches: 'il les scie lui-même, trois dans deux bûches', sable: 'ramasse-en au bord de l’eau', graines_plants: 'ramasse-en dans les herbes hautes', sel: 'ramasse-en au bord de la mer, là où il blanchit la rive, ou attends le marchand', legumes: 'cultive un champ de légumes', ble: 'cultive un champ de blé',
};

export interface FicheAbri {
  /** Récupération du sommeil par heure (voir `SOMMEIL`), et part du froid du dehors que l'on ressent encore. */
  sommeil: number;
  froid: number;
  dormeurs: number;
  /** Recette, tant que l'objet n'a pas la sienne dans le catalogue. */
  recette: Recette;
}
/** Abris de fortune posés dehors. */
/** Ce qui a changé de prix en cours de route : l'ancien, pour ce qui était déjà posé, bâti ou non (`Chantier.tarif`, `Fait.tarif`). On ne redemande rien, et l'on ne rend que ce qui fut payé. */
export const ANCIENS_PRIX: Readonly<Record<string, Readonly<Partial<Record<IdRessource, number>>>>> = { aire_depot: { bois: 10 }, four_banal: { pierre: 18, briques: 14, chaux: 4 }, four_verrier: { pierre: 10, briques: 20, chaux: 4, fer: 1 } };
export const ABRIS: Readonly<Record<string, FicheAbri>> = {
  hutte_branches: { sommeil: 0.058, froid: 0.75, dormeurs: 1, recette: { materiaux: { bois: 8 }, jours: 1.5, metier: 'paysan' } },
};

/** Recettes des objets du dehors que le catalogue ne connaît pas encore ; la sienne passe devant dès qu'il l'a. */
export const RECETTES_OBJETS: Readonly<Record<string, Recette>> = {
  babillard: { materiaux: { bois: 5 }, jours: 0.75, metier: 'charpentier' },
  epouvantail: { materiaux: { bois: 2, paille: 1 }, jours: 0.4, metier: 'paysan' },
  pierre_souvenir: { materiaux: { pierre: 3 }, jours: 0.4, metier: 'paysan' },
  // On y répare les outils deux fois plus vite (`outils.ts`).
  meule_affuter: { materiaux: { bois: 4, pierre: 3 }, jours: 1, metier: 'paysan' },
};

/** Outils : heures d'usage avant la casse, efficacité ; fabrication d'un outil de bois. */
export const OUTILS = {
  fer: { duree: 200, efficacite: 1 },
  fortune: { duree: 40, efficacite: 0.7 },
  recette: { bois: 2, jours: 0.4 },
  /** Au-delà de cette part de sa vie, on prévient que le dernier outil va casser. */
  alerte: 0.8,
};

/** Un paysan scie ses planches lui-même, lentement et avec de la perte (décision du créateur) : trois planches là où la scierie en tire quatre, et sa main est moins sûre (`SANS_METIER`). */
export const SCIAGE = { bois: 2, planches: 4, sansMetier: 3, heures: 2, /** Planches en un seul ordre. */ plusGrand: 999 };
/** Le chevalet que l'on pose : où l'on se tient devant, et où tombent les planches, à son bout (m). */
export const CHEVALET = { type: 'chevalet_sciage', devant: 0.45, bout: 1.7 };
/** Un ouvrage simple se cheville : une demi-bûche à la place d'un clou, que personne ne sait encore forger. */
export const CHEVILLES = 0.5;
/** Pour chaque poste d'une maison, le modèle que l'on peut toujours faire seul, et comment le dire. */
export const MODELES_SIMPLES = { mur: 'bois', cloison: 'bois', toit: 'chaume', sol: 'terre_battue', porte: 'porte_planches', fenetre: 'volet_bois' } as const;
export const NOMS_SIMPLES = { mur: 'des murs de bois', cloison: 'des murs de bois', toit: 'un toit de chaume', sol: 'un sol en terre battue', porte: 'une porte de planches', fenetre: 'des volets de bois' } as const;
/** Ce qui se bâtit au mètre ou au mètre carré (`activerOuvrages`). Part des heures de la recette, par famille : comme pour les maisons, on va plus vite que ne le comptent les prix de l'artisan. */
export const OUVRAGES = {
  rythme: { mur: RYTHME_MAISON, porte: RYTHME_MAISON, fenetre: RYTHME_MAISON, trace: 0.25, portail: 0.25, pont: 0.35, tablier: 0.2, sol: 0.2 } as Readonly<Record<string, number>>,
  /** Part des matériaux de la recette : une bûche fendue donne plusieurs piquets, un petit pont n'est qu'un tablier de rondins. Un débutant peut clore un champ et passer un ruisseau. */
  matiere: { 'trace/cloture_piquets': 1 / 6, 'pont/bois': 0.4 } as Readonly<Record<string, number>>,
  /** Clore et paver peuvent attendre : à priorité normale ou basse, on les fait après le toit, le feu et les champs, et moins encore quand les vivres baissent. */
  confort: 0.5,
  sansVivres: 0.2,
  /** Quand il gèle, tant de bûches restent pour le feu : une clôture ne les prend pas, sauf mise en priorité. */
  boisDuFeu: 14,
  /** On finit un morceau avant de passer au suivant : mètres d'un mur, d'une clôture ou d'un pont, cases de sol. */
  morceau: 1,
  cases: 4,
  /** On n'apporte que de quoi travailler tant d'heures : le tas suit l'ouvrage. */
  tranche: 10,
  /** Jours pour qu'une haie plantée arrête quelqu'un. */
  haie: 10,
} as const;
