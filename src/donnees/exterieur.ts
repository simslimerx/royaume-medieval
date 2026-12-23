/**
 * Catalogue des objets d'extérieur, lu par le dessin et par le jeu.
 * Ajouter un objet = une entrée ici + une fonction de dessin dans `src/rendu/exterieur/`.
 */
export type CategorieExterieur = 'arbre' | 'vegetation' | 'fleurs' | 'lumiere' | 'cloture';

export interface ModeleExterieur {
  /** Nom français montré au joueur. */
  nom: string;
}

interface Commun {
  nom: string;
  categorie: CategorieExterieur;
  /** Rang de richesse à partir duquel l'objet est disponible (voir `niveaux.ts`). */
  niveau: number;
  /** Hauteur réelle en mètres : règle la longueur de l'ombre. */
  hauteur: number;
  modeles: readonly ModeleExterieur[];
  /** Présent si l'objet éclaire la nuit ; rayon du halo au sol, en mètres. */
  lumiere?: { rayon: number };
}

export interface ExterieurPose extends Commun {
  mode: 'pose';
  /** Rayon de la place occupée vue du dessus, en mètres (la couronne pour un arbre). */
  rayon: number;
  /** Rayon de ce qui bloque vraiment le passage au sol (tronc), si plus petit que `rayon`. */
  rayonPied?: number;
  /** Longueur du bras qui porte la lanterne, en mètres. */
  portee?: number;
}

export interface ExterieurTrace extends Commun {
  mode: 'trace';
  /** Largeur au sol, en mètres. */
  largeur: number;
  /** Écart visé entre deux poteaux, en mètres. */
  ecartPoteaux?: number;
}

export type DefExterieur = ExterieurPose | ExterieurTrace;

export const EXTERIEUR = {
  chene: {
    nom: 'Chêne',
    categorie: 'arbre',
    niveau: 1,
    mode: 'pose',
    rayon: 2.5,
    rayonPied: 0.38,
    hauteur: 5.5,
    modeles: [{ nom: 'Chêne en dôme' }, { nom: 'Grand chêne étalé' }, { nom: 'Vieux chêne noueux' }],
  },
  arbre_bleu: {
    nom: 'Arbre bleu',
    categorie: 'arbre',
    niveau: 4,
    mode: 'pose',
    rayon: 2.1,
    rayonPied: 0.28,
    hauteur: 4.5,
    modeles: [{ nom: 'Arbre bleu nuage' }, { nom: 'Arbre bleu lilas' }],
  },
  buisson: {
    nom: 'Buisson',
    categorie: 'vegetation',
    niveau: 1,
    mode: 'pose',
    rayon: 0.75,
    hauteur: 1,
    modeles: [{ nom: 'Buisson rond' }, { nom: 'Buisson touffu' }, { nom: 'Buisson fleuri' }],
  },
  massif_fleurs: {
    nom: 'Massif de fleurs',
    categorie: 'fleurs',
    niveau: 2,
    mode: 'pose',
    rayon: 0.95,
    hauteur: 0.35,
    modeles: [{ nom: 'Massif rond bordé de pierres' }, { nom: 'Plate-bande champêtre' }],
  },
  lampadaire: {
    nom: 'Lampadaire',
    categorie: 'lumiere',
    niveau: 3,
    mode: 'pose',
    rayon: 0.3,
    hauteur: 2.8,
    portee: 0.62,
    lumiere: { rayon: 4.5 },
    modeles: [{ nom: 'Poteau de bois à lanterne' }, { nom: 'Candélabre de fer forgé' }],
  },
  cloture_piquets: {
    nom: 'Clôture de piquets',
    categorie: 'cloture',
    niveau: 1,
    mode: 'trace',
    largeur: 0.28,
    hauteur: 1.1,
    ecartPoteaux: 1.25,
    modeles: [{ nom: 'Piquets et lisses fendues' }, { nom: 'Lattes serrées' }],
  },
  muret_pierre: {
    nom: 'Muret de pierre',
    categorie: 'cloture',
    niveau: 2,
    mode: 'trace',
    largeur: 0.5,
    hauteur: 0.8,
    modeles: [{ nom: 'Pierres sèches' }, { nom: 'Muret à chaperon' }],
  },
  haie: {
    nom: 'Haie',
    categorie: 'cloture',
    niveau: 2,
    mode: 'trace',
    largeur: 0.8,
    hauteur: 1.2,
    modeles: [{ nom: 'Haie taillée' }, { nom: 'Haie champêtre fleurie' }],
  },
} as const satisfies Record<string, DefExterieur>;

export type IdExterieur = keyof typeof EXTERIEUR;

/** Fiche d'un objet, ou `undefined` si l'identifiant est inconnu. */
export function ficheExterieur(id: string): DefExterieur | undefined {
  return Object.hasOwn(EXTERIEUR, id) ? EXTERIEUR[id as IdExterieur] : undefined;
}
