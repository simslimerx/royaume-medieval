/** Catalogue des meubles : identifiants, noms et tailles. Aucun dessin ici. */
export interface FicheMeuble {
  nom: string;
  /** Largeur et profondeur au sol, en mètres. */
  l: number;
  h: number;
  /** Hauteur réelle, en mètres : longueur de l'ombre portée. */
  hauteur: number;
  /** Nombre de modèles visuels (même prix, même taille). */
  modeles: number;
}

export const MEUBLES: Readonly<Record<string, FicheMeuble>> = {
  lit_bois: { nom: 'Lit en bois', l: 1.2, h: 2.0, hauteur: 0.5, modeles: 3 },
  paillasse: { nom: 'Paillasse', l: 0.9, h: 1.9, hauteur: 0.2, modeles: 3 },
  table_bois: { nom: 'Table en bois', l: 1.8, h: 0.9, hauteur: 0.75, modeles: 3 },
  chaise: { nom: 'Chaise', l: 0.5, h: 0.5, hauteur: 0.6, modeles: 3 },
  souche: { nom: 'Souche', l: 0.6, h: 0.6, hauteur: 0.45, modeles: 2 },
  coffre: { nom: 'Coffre', l: 0.9, h: 0.5, hauteur: 0.5, modeles: 3 },
  etagere: { nom: 'Étagère', l: 1.2, h: 0.4, hauteur: 1.6, modeles: 3 },
  atre_pierre: { nom: 'Âtre en pierre', l: 1.4, h: 0.7, hauteur: 1.4, modeles: 2 },
  foyer: { nom: 'Foyer', l: 0.8, h: 0.8, hauteur: 0.2, modeles: 2 },
  tapis: { nom: 'Tapis', l: 2.0, h: 1.4, hauteur: 0, modeles: 3 },
};
