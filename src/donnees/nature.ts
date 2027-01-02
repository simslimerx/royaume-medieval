import type { Espece, TypeLieu } from '../carte/contrat';

/** Fiches de la nature sauvage : rochers, lieux à découvrir, animaux. Données pures, sans dessin. */

// ───────────── Rochers sauvages ─────────────

export interface FicheRocher {
  nom: string;
  /** Un par modèle : nom, rayon moyen au sol et hauteur (m) à l'échelle 1. */
  modeles: readonly { nom: string; rayon: number; hauteur: number }[];
}

export const ROCHERS = {
  rocher_sauvage: {
    nom: 'Rocher sauvage',
    modeles: [
      { nom: 'Bloc isolé', rayon: 0.55, hauteur: 0.6 },
      { nom: 'Groupe de blocs', rayon: 1.1, hauteur: 0.8 },
      { nom: 'Rocher moussu', rayon: 0.9, hauteur: 0.8 },
      { nom: 'Gros rocher fendu', rayon: 1.7, hauteur: 1.6 },
    ],
  },
  affleurement: {
    nom: 'Affleurement',
    modeles: [
      { nom: 'Dalle affleurante', rayon: 1.7, hauteur: 0.25 },
      { nom: 'Crête rocheuse', rayon: 2.4, hauteur: 1.2 },
      { nom: 'Éboulis', rayon: 1.9, hauteur: 0.5 },
    ],
  },
} as const satisfies Record<string, FicheRocher>;

export type TypeRocher = keyof typeof ROCHERS;
export const estRocherSauvage = (type: string): type is TypeRocher => Object.hasOwn(ROCHERS, type);

// ───────────── Lieux à découvrir ─────────────

export interface FicheLieu {
  nom: string;
  /** Rayon du dessin (m) : valeur conseillée pour `Lieu.rayon`. Le dessin s'ajuste au rayon demandé. */
  rayon: number;
  /** Point le plus haut (m), pour l'ombre. */
  hauteur: number;
  modeles: readonly { nom: string }[];
}

export const LIEUX: Record<TypeLieu, FicheLieu> = {
  ruines: { nom: 'Ruines', rayon: 7, hauteur: 2.2, modeles: [{ nom: 'Manoir effondré' }, { nom: 'Chapelle oubliée' }] },
  vieux_pont: { nom: 'Vieux pont', rayon: 7, hauteur: 1.6, modeles: [{ nom: 'Pont moussu' }, { nom: 'Pont rompu' }] },
  cercle_pierres: { nom: 'Cercle de pierres', rayon: 6.5, hauteur: 2.8, modeles: [{ nom: 'Pierres levées' }, { nom: 'Portiques de pierre' }] },
  grotte: { nom: 'Grotte', rayon: 6, hauteur: 3.2, modeles: [{ nom: 'Grotte profonde' }, { nom: 'Caverne moussue' }] },
  cascade: { nom: 'Cascade', rayon: 7, hauteur: 3.6, modeles: [{ nom: 'Grande chute' }, { nom: 'Cascade en marches' }] },
  arbre_ancien: { nom: 'Arbre ancien', rayon: 7.5, hauteur: 9, modeles: [{ nom: 'Chêne millénaire' }, { nom: 'Géant foudroyé' }] },
  source: { nom: 'Source', rayon: 3.6, hauteur: 0.9, modeles: [{ nom: 'Vasque naturelle' }, { nom: 'Source aux trois bassins' }] },
  tour_effondree: { nom: 'Tour effondrée', rayon: 7, hauteur: 4.5, modeles: [{ nom: 'Tour ronde éventrée' }, { nom: 'Tour carrée écroulée' }] },
};

// ───────────── Animaux ─────────────

export type Allure = 'marcheur' | 'bondissant' | 'oiseau' | 'nageur' | 'poisson';

export interface FicheAnimal {
  nom: string;
  allure: Allure;
  /** Longueur du corps (m), à sa vraie taille : décor vivant, jamais grossi (décision du créateur). */
  longueur: number;
  /** Hauteur au garrot (m), pour l'ombre. */
  hauteur: number;
  /** Vitesse de croisière (m/s). */
  vitesse: number;
  /** Longueur d'un cycle de marche, de bond ou de nage (m). */
  foulee: number;
  /** Durée moyenne d'une halte (s). */
  halte: number;
}

export const ANIMAUX: Record<Espece, FicheAnimal> = {
  cerf: { nom: 'Cerf', allure: 'marcheur', longueur: 2, hauteur: 1.2, vitesse: 0.9, foulee: 1.3, halte: 14 },
  biche: { nom: 'Biche', allure: 'marcheur', longueur: 1.7, hauteur: 1, vitesse: 0.85, foulee: 1.15, halte: 12 },
  lapin: { nom: 'Lapin', allure: 'bondissant', longueur: 0.45, hauteur: 0.2, vitesse: 1.1, foulee: 0.5, halte: 7 },
  renard: { nom: 'Renard', allure: 'marcheur', longueur: 0.95, hauteur: 0.4, vitesse: 1.1, foulee: 0.7, halte: 6 },
  sanglier: { nom: 'Sanglier', allure: 'marcheur', longueur: 1.45, hauteur: 0.8, vitesse: 0.7, foulee: 0.8, halte: 10 },
  oiseau: { nom: 'Oiseau', allure: 'oiseau', longueur: 0.17, hauteur: 0.08, vitesse: 4, foulee: 0.12, halte: 9 },
  canard: { nom: 'Canard', allure: 'nageur', longueur: 0.44, hauteur: 0.18, vitesse: 0.45, foulee: 0.4, halte: 6 },
  poisson: { nom: 'Poisson', allure: 'poisson', longueur: 0.35, hauteur: 0, vitesse: 0.4, foulee: 0.35, halte: 0 },
};
