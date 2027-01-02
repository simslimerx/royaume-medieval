import type { Recette } from '../../donnees/recettes';
import type { FORMES_LIAISON, ModeleBalustrade } from '../../modele/plan';

/** Bâtir en hauteur : les nombres du créateur (`docs/DECISIONS-MAISONS.md`, tours 6 à 8), puis les recettes des échelles, escaliers et lucarnes. */

/** La hausse porte sur les matériaux ET sur le temps : 10 % à l'étage et au grenier, 20 % au deuxième étage. */
export const HAUSSE: Readonly<Record<number, number>> = { 1: 1.1, 2: 1.2, 3: 1.1 };
/** Rang de richesse à partir duquel Construire propose un étage. */
export const NIVEAU_ETAGE = 3;
/** Ce qui reste compté du toit d'une maison tout à fait couverte par un étage (m²) : elle est toujours « couverte », on y habite pendant les travaux. */
export const RESTE_DE_TOIT = 0.02;
/** Heures pour franchir un niveau : une échelle, un escalier. Seulement le temps de la montrer : la richesse n'y change rien. */
export const HEURES_MONTEE = 2 / 60;
/** Un escalier double : autant de fois les matériaux et l'ouvrage du simple. */
export const PRIX_DOUBLE = 1.8;

export const NOMS_ECHELLES: Readonly<Record<number, string>> = { 1: 'Branches attachées', 2: 'Planches clouées', 3: 'Bois solide', 4: 'Bois solide, avec une rampe' };
export const NOMS_ESCALIERS: Readonly<Record<number, string>> = { 3: 'Bois simple', 4: 'Bois, avec une rampe', 5: 'Bois sculpté', 6: 'Pierre', 7: 'Pierre de taille', 8: 'Marbre', 9: 'Marbre et or, tapis rouge' };
export const NOMS_FORMES: Readonly<Record<(typeof FORMES_LIAISON)[number], string>> = { echelle: 'Échelle', droit: 'Escalier droit', tournant: 'Escalier en coin', rond: 'Escalier rond' };

/** Par niveau franchi. */
export const RECETTES_ECHELLES: Readonly<Record<number, Recette>> = {
  1: { materiaux: { bois: 3 }, jours: 0.25, metier: 'menuisier' },
  2: { materiaux: { planches: 5, clous: 1 }, jours: 0.5, metier: 'menuisier' },
  3: { materiaux: { planches: 8, clous: 1 }, jours: 0.75, metier: 'menuisier' },
  4: { materiaux: { planches: 12, clous: 2 }, jours: 1, metier: 'menuisier' },
};
export const RECETTES_ESCALIERS: Readonly<Record<number, Recette>> = {
  3: { materiaux: { planches: 16, clous: 2 }, jours: 2, metier: 'menuisier' },
  4: { materiaux: { planches: 24, clous: 3 }, jours: 3, metier: 'menuisier' },
  5: { materiaux: { planches: 34, clous: 4 }, jours: 6, metier: 'menuisier' },
  6: { materiaux: { pierre: 30 }, jours: 6, metier: 'macon' },
  7: { materiaux: { pierre_taillee: 24 }, jours: 8, metier: 'macon' },
  8: { materiaux: { marbre: 20 }, jours: 11, metier: 'marbrier' },
  9: { materiaux: { marbre: 20, or: 2, tissu: 4 }, jours: 15, metier: 'marbrier' },
};
export const RECETTE_LUCARNE: Recette = { materiaux: { planches: 8, clous: 1 }, jours: 1, metier: 'charpentier' };

/** La balustrade d'un balcon, par mètre. Celle de bois simple est comprise avec le plancher. Même niveau que l'escalier de même matière ; le fer vient après la pierre. */
export const BALUSTRADES: Readonly<Record<ModeleBalustrade, { nom: string; niveau: number; recette: Recette }>> = {
  sculpte: { nom: 'Bois sculpté', niveau: 5, recette: { materiaux: { planches: 2, clous: 0.5 }, jours: 0.4, metier: 'menuisier' } },
  pierre: { nom: 'Pierre', niveau: 6, recette: { materiaux: { pierre: 4 }, jours: 0.5, metier: 'macon' } },
  fer: { nom: 'Fer forgé', niveau: 7, recette: { materiaux: { fer: 1, charbon: 1 }, jours: 0.5, metier: 'forgeron' } },
};
