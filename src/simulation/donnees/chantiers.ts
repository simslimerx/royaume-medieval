import type { IdRessource } from '../../donnees/ressources';
import type { Recette } from '../../donnees/recettes';
import type { IdEtape } from '../contrat';

/** Réglages des chantiers. Les quantités et les jours viennent des recettes (`src/donnees/recettes.ts`). Aucune logique ici. */

export const ETAPES_MAISON = ['fondations', 'murs', 'charpente', 'toit', 'ouvertures', 'sols'] as const satisfies readonly IdEtape[];
export const NOMS_ETAPES: Readonly<Record<IdEtape, string>> = {
  fondations: 'Fondations', murs: 'Murs', charpente: 'Charpente', toit: 'Toit', ouvertures: 'Portes et fenêtres', sols: 'Sols', ouvrage: 'Fabrication', pose: 'Pose',
};
/** Part du travail d'un mur qui va aux fondations, et du travail d'un toit qui va à la charpente. */
export const PART_FONDATIONS = 0.2;
export const PART_CHARPENTE = 0.35;
/** Ce dont est faite une charpente, quand la couverture est d'autre chose. */
export const BOIS_CHARPENTE: readonly IdRessource[] = ['bois', 'planches'];
/** Heures pour mettre un meuble en place une fois porté. */
export const HEURES_POSE = 0.2;
/** Sans le métier, on ne sait faire que des ouvrages de ce niveau de richesse au plus, moins bien et moins vite. */
export const SANS_METIER = { niveau: 2, habilete: 0.7, qualite: 0.6 };
/** On ne se met à l'ouvrage que s'il y a de quoi tenir tant d'heures : cela évite les allers-retours. */
export const HEURES_AVANCE = 1.5;
/** Ressources que l'on n'a pas : où en trouver. */
export const OU_TROUVER: Readonly<Partial<Record<IdRessource, string>>> = {
  bois: 'abats un arbre ou ramasse des branches', pierre: 'casse un rocher ou ramasse des pierres', paille: 'sème et moissonne du blé', osier: 'ramasse-en au bord de l’eau', argile: 'ramasse-en au bord de l’eau',
  sable: 'ramasse-en au bord de l’eau', graines_plants: 'ramasse-en dans les prés', legumes: 'cultive un champ de légumes', ble: 'cultive un champ de blé',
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
export const ABRIS: Readonly<Record<string, FicheAbri>> = {
  hutte_branches: { sommeil: 0.058, froid: 0.75, dormeurs: 1, recette: { materiaux: { bois: 8 }, jours: 1.5, metier: 'paysan' } },
};

/** Outils : heures d'usage avant la casse, efficacité ; fabrication d'un outil de bois. */
export const OUTILS = {
  fer: { duree: 200, efficacite: 1 },
  fortune: { duree: 40, efficacite: 0.7 },
  recette: { bois: 2, jours: 0.4 },
  /** Au-delà de cette part de sa vie, on prévient que le dernier outil va casser. */
  alerte: 0.8,
};
