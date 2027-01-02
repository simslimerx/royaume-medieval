/** Les maisons qui vieillissent : les nombres choisis par le créateur (`docs/DECISIONS-MAISONS.md`, tours 10 à 16). De la plus fragile à la plus solide. */
export const MATIERES_MAISON = ['torchis', 'bois', 'colombage', 'brique', 'pierre_taille', 'pierre', 'marbre'] as const;
export type MatiereMaison = (typeof MATIERES_MAISON)[number];
/** Années avant la ruine, sans aucun soin. */
export const ANS_AVANT_RUINE: Readonly<Record<MatiereMaison, number>> = { torchis: 6, bois: 10, colombage: 14, brique: 15, pierre_taille: 20, pierre: 30, marbre: 60 };
/** Chaque matériau de mur du jeu, et la matière dont il suit la vie. */
export const MATIERE_DU_MUR: Readonly<Record<string, MatiereMaison>> = { torchis: 'torchis', bois: 'bois', colombages: 'colombage', pierre: 'pierre', brique: 'brique', pierre_taille: 'pierre_taille', marbre: 'marbre' };

export const ETATS_MAISON = ['neuve', 'patinee', 'usee', 'delabree', 'ruine'] as const;
export type EtatMaison = (typeof ETATS_MAISON)[number];
/** Part de sa vie, de 0 (neuve) à 1 (en ruine), à partir de laquelle commence chaque état. */
export const DEBUTS_ETAT: readonly number[] = [0, 0.25, 0.5, 0.75, 1];
/** Ce que coûte une réparation, en part du prix entier, et combien de jours elle prend. Une ruine ne se répare pas. */
export const REPARATION: Readonly<Record<Exclude<EtatMaison, 'ruine'>, { readonly part: number; readonly jours: number }>> = {
  neuve: { part: 0, jours: 0 }, patinee: { part: 0.25, jours: 1 }, usee: { part: 0.5, jours: 2 }, delabree: { part: 1, jours: 4 },
};
/** L'état d'une maison d'après la part de sa vie déjà passée. */
export const etatSelon = (usure: number): EtatMaison => ETATS_MAISON[Math.max(0, DEBUTS_ETAT.filter((d) => usure >= d - 1e-9).length - 1)]!;
