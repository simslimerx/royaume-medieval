import type { Roche } from '../../carte/contrat';
import type { Metal } from '../../donnees/legendes';
import type { IdRessource } from '../../donnees/ressources';
import type { Contenu, FormeRoche } from '../contrat';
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
export const ROCHE: Readonly<Record<FormeRoche | 'puits', FicheRoche>> = {
  // Toute la hauteur part : plus cher que la mine au mètre carré (décision du créateur). 6,5 blocs par jour de carrier, comme un rocher.
  carriere: { nom: 'Carrière', heures: (6 * HEURES_JOURNEE) / 6.5, pierre: 6, bois: 1, tous: 4, min: 1, max: 200 },
  galerie: { nom: 'Galerie de mine', heures: 4.5, pierre: 2, bois: 2, tous: 2, min: 1, max: 60 },
  // Des parois dressées, un sol plat, et la porte avec la première case.
  salle: { nom: 'Salle creusée', heures: 6, pierre: 3, bois: 0, tous: 1, min: 4, max: 80 },
  // Avec les étages (`PUITS_MINE`) : ses heures et son bois dépendent de l'étage où il arrive.
  puits: { nom: 'Puits et son échelle', heures: 11, pierre: 4, bois: 0, tous: 1, min: 1, max: 1 },
};
/** La porte d'une demeure, comprise dans sa première case. */
export const PORTE_ROCHE = { bois: 6, heures: 4 };
/** Jusqu'où l'on peut creuser depuis son terrain (m). */
export const PROFONDEUR = 40;
/** Dans un filon, une journée d'ouvrage rapporte ce que vaut une journée de mineur, un peu moins ou un peu plus selon sa richesse ; et la pierre est réduite d'autant. */
export const FILON = { journee: 15, pauvre: 0.7, riche: 0.8, pierre: 0.5, massif: 1.5, /** On devine un filon à tant de mètres de lui, en creusant. */ flair: 1.5 };
/** Sonder la roche. Les gisements rares ne se reconnaissent qu'avec le métier. */
export const PROSPECTION = { heures: 4, rayon: 14, pied: 12, annonce: 24 };
/** Ce qu'on sait tirer d'un filon sans être mineur. Le reste demande le métier. */
export const SANS_MINEUR: ReadonlySet<IdRessource> = new Set(['pierre', 'charbon', 'fer', 'cuivre', 'etain']);
/**
 * Petites poches cachées dans la roche ordinaire, que seule une galerie rencontre : plus on s'enfonce, plus elles sont rares et précieuses. Elles
 * viennent du numéro du pays : la carte n'a rien à fournir. `de` : mètres depuis le pied de la montagne ; une poche : 3 m de côté.
 */
export const POCHES = { cote: 3, chance: 0.12, richesse: 0.5 };
export const PAR_PROFONDEUR: readonly { ressource: IdRessource; de: number; poids: number }[] = [
  { ressource: 'charbon', de: 6, poids: 6 }, { ressource: 'fer', de: 6, poids: 6 }, { ressource: 'cuivre', de: 10, poids: 5 }, { ressource: 'etain', de: 12, poids: 4 }, { ressource: 'plomb', de: 14, poids: 3 },
  { ressource: 'argent', de: 20, poids: 4 }, { ressource: 'or', de: 28, poids: 4 }, { ressource: 'lapis_lazuli', de: 28, poids: 2 }, { ressource: 'emeraude', de: 32, poids: 2 }, { ressource: 'diamant', de: 34, poids: 2 },
];
/** Part des blocs d'une carrière qui sont de la belle pierre, dans un massif de grès ou de calcaire. Le reste est de la pierre ordinaire. */
export const BELLE_PIERRE = { part: 1 / 3, massifs: { gres_rouge: 'gres', calcaire: 'calcaire' } as Readonly<Partial<Record<Roche, IdRessource>>> };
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

// ───────────── Les étages (`activerEtages`) ─────────────

export interface FicheEtage {
  /** Heures pour ouvrir une case, et bûches d'étais toutes les `ROCHE.galerie.tous` cases. */
  heures: number;
  etais: number;
  /** De quoi éclairer, une fois toutes les `tous` cases. Posées, ces lumières ne s'éteignent pas. */
  lumiere: { sorte: 'torche' | 'lanterne'; materiaux: Contenu; tous: number } | null;
  /** Morceaux dans une poche neuve. */
  poche: number;
  /** Coups de pioche voulus en une vraie journée d'un mineur seul, qui mange, dort et marche ; et heures d'un coup, réglées pour cela (mesuré dans `filons.test.ts`). */
  coups: number;
  coup: number;
}
const TORCHE = { sorte: 'torche', materiaux: { bois: 1, paille: 1 } } as const;
const LANTERNE = { sorte: 'lanterne', materiaux: { fer: 1, bougies: 1 } } as const;
/** De −1, la mine de plain-pied, à −5. Plus on descend, plus il faut d'étais, de lumière et de temps ; il n'y a pas de dangers. */
export const ETAGES_MINE: Readonly<Record<number, FicheEtage>> = {
  [-1]: { heures: ROCHE.galerie.heures, etais: ROCHE.galerie.bois, lumiere: null, poche: 60, coups: 10, coup: 1.3 },
  [-2]: { heures: 5.5, etais: 3, lumiere: { ...TORCHE, tous: 4 }, poche: 120, coups: 8, coup: 1.6 },
  [-3]: { heures: 7, etais: 4, lumiere: { ...TORCHE, tous: 3 }, poche: 300, coups: 6, coup: 2.05 },
  [-4]: { heures: 9, etais: 5, lumiere: { ...LANTERNE, tous: 3 }, poche: 800, coups: 5, coup: 2.35 },
  [-5]: { heures: 12, etais: 6, lumiere: { ...LANTERNE, tous: 3 }, poche: 2000, coups: 4, coup: 2.85 },
};
/** Ce qu'un coup de pioche tire de chaque filon : un morceau brut, à fondre ou à tailler. Ce qui n'y est pas (pierre, grès, marbre…) sort en blocs, en creusant. */
export const BRUT: Readonly<Partial<Record<IdRessource, IdRessource>>> = {
  charbon: 'charbon', fer: 'minerai_fer', cuivre: 'minerai_cuivre', etain: 'minerai_etain', plomb: 'minerai_plomb', argent: 'minerai_argent', or: 'minerai_or',
  lapis_lazuli: 'lapis_brut', emeraude: 'emeraude_brute', diamant: 'diamant_brut',
};
/** Le premier étage où chaque minerai se trouve ; on le retrouve plus bas, dans des poches de la taille de l'étage. */
export const FILONS_MINE: readonly { ressource: IdRessource; des: number; poids: number }[] = [
  { ressource: 'charbon', des: -1, poids: 1 }, { ressource: 'minerai_fer', des: -1, poids: 1 },
  { ressource: 'minerai_cuivre', des: -2, poids: 5 }, { ressource: 'minerai_etain', des: -2, poids: 4 }, { ressource: 'minerai_plomb', des: -2, poids: 3 },
  { ressource: 'minerai_argent', des: -3, poids: 1 }, { ressource: 'minerai_or', des: -4, poids: 1 },
  { ressource: 'lapis_brut', des: -5, poids: 1 }, { ressource: 'emeraude_brute', des: -5, poids: 1 }, { ressource: 'diamant_brut', des: -5, poids: 1 },
];
/** Part des poches d'un étage qui sont de ses propres minerais ; les autres sont de ceux d'au-dessus. */
export const PART_DE_LETAGE = 0.6;
/** Ce que l'on tire d'un filon sans être mineur, comme `SANS_MINEUR`. */
export const BRUT_SANS_MINEUR: ReadonlySet<IdRessource> = new Set(['charbon', 'minerai_fer', 'minerai_cuivre', 'minerai_etain']);
/** Un gisement rare que le joueur connaissait déjà au premier étage : une seule poche, de cette taille. */
export const POCHE_GARDEE = 60;
/** Mithril et runite, aux étages −4 et −5, et seulement si `activerLegendes` est allumé : chance de chaque bloc de roche, et taille de la poche. */
export const POCHES_LEGENDE: Readonly<Record<Metal, { des: number; chance: number; poche: number }>> = {
  mithril: { des: -4, chance: 0.006, poche: 40 },
  runite: { des: -4, chance: 0.003, poche: 20 },
};
/** Un puits : tant de fois les heures d'une case de l'étage où il arrive, ses étais et sa lumière, et une échelle. */
export const PUITS_MINE = { facteur: 2, echelle: 4, pierre: 4 };
/** Heures pour monter ou descendre d'un étage. */
export const HEURES_ECHELLE = 0.1;
/** Faire effondrer une mine : heures d'ouvrage à l'entrée, et part des étais, des échelles et des lanternes que l'on récupère. */
export const EFFONDRER = { heures: 4, rendu: 0.5 };
/** Jours que met l'herbe à reprendre une entrée tombée : on s'en souvient jusque-là. */
export const EBOULIS_JOURS = 16;
