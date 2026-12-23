import type { ObjetScene } from '../rendu/contrat';

export interface Vignette {
  titre: string;
  /** Taille réservée, en mètres du dessin (avant échelle). */
  largeurM: number;
  hauteurM: number;
  /** Grossissement par rapport à la planche ; 1 par défaut, 2 pour un meuble. */
  echelle?: number;
  /** Objets dessinés dans 0..largeurM × 0..hauteurM (origine en haut à gauche). */
  construire(): ObjetScene[];
}
