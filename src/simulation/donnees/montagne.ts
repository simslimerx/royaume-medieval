import type { IdRessource } from '../../donnees/ressources';
import type { FormeRoche } from '../contrat';
import { HEURES_JOURNEE } from './travaux';

/** Creuser la montagne (`activerMontagne`). Aucune logique ici. */
export interface FicheRoche {
  nom: string;
  /** Heures par case d'un mètre, et blocs de pierre qu'on en tire. */
  heures: number;
  pierre: number;
  /** Bois : tant de bûches toutes les `tous` cases (étais d'une galerie, rampes d'une carrière). */
  bois: number;
  tous: number;
  /** Cases au plus, et au moins, d'un seul coup. */
  min: number;
  max: number;
}
export const ROCHE: Readonly<Record<FormeRoche, FicheRoche>> = {
  // Toute la hauteur part : plus cher que la mine au mètre carré (décision du créateur). 6,5 blocs par jour de carrier, comme un rocher.
  carriere: { nom: 'Carrière', heures: (6 * HEURES_JOURNEE) / 6.5, pierre: 6, bois: 1, tous: 4, min: 1, max: 200 },
  galerie: { nom: 'Galerie de mine', heures: 4.5, pierre: 2, bois: 2, tous: 2, min: 1, max: 60 },
  // Des parois dressées, un sol plat, et la porte avec la première case.
  salle: { nom: 'Salle creusée', heures: 6, pierre: 3, bois: 0, tous: 1, min: 4, max: 80 },
};
/** La porte d'une demeure, comprise dans sa première case. */
export const PORTE_ROCHE = { bois: 6, heures: 4 };
/** Jusqu'où l'on peut creuser depuis son terrain (m). */
export const PROFONDEUR = 40;
/** Dans un filon, une journée d'ouvrage rapporte ce que vaut une journée de mineur, un peu moins ou un peu plus selon sa richesse ; et la pierre est réduite d'autant. */
export const FILON = { journee: 15, pauvre: 0.7, riche: 0.8, pierre: 0.5, massif: 1.5, /** On devine un filon à tant de mètres de lui, en creusant. */ flair: 1.5 };
/** Sonder la roche. Les gisements rares ne se reconnaissent qu'avec le métier. */
export const PROSPECTION = { heures: 4, rayon: 14, pied: 12, annonce: 24 };
export const RARES: ReadonlySet<IdRessource> = new Set(['or', 'argent', 'lapis_lazuli', 'emeraude', 'diamant']);
/** La roche use les outils deux fois plus vite. */
export const USURE_ROCHE = 2;
/** Une demeure : cases au moins, et part du froid du dehors qu'on y sent sans feu, par rapport à une maison (la roche garde sa tiédeur). */
export const DEMEURE = { min: 4, froid: 0.6 };
/** Tailler la pierre à la carrière : trois blocs bruts en donnent trois. */
export const TAILLE = { pierre: 3, produit: 3, heures: HEURES_JOURNEE / 2 };
/** Coût de marche dans la roche creusée. */
export const MARCHE_ROCHE = 1.1;
/** Ces métiers passent aussi chercher du travail, dès qu'on creuse. */
export const JOURNALIERS_ROCHE = ['mineur', 'tailleur_pierre'] as const;
