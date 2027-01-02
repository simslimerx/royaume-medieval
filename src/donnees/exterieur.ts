import { MOBILIER, type IdMobilier } from './mobilier';

/**
 * Catalogue des objets d'extérieur, lu par le dessin et par le jeu.
 * Le mobilier urbain a son propre fichier, `mobilier.ts` (qui ne lit d'ici que des types) ; `ficheExterieur` cherche dans les deux.
 * Ajouter un objet = une entrée ici + une fonction de dessin dans `src/rendu/exterieur/`.
 */
export type CategorieExterieur = 'arbre' | 'vegetation' | 'fleurs' | 'lumiere' | 'cloture' | 'route' | 'mobilier';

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
  /** Route d'autrefois : ne se pose plus, sa fiche ne sert qu'à relire les vieilles parties (`src/modele/conversion-routes.ts`). */
  route?: true;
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
    modeles: [
      { nom: 'Poteau de bois à lanterne' },
      { nom: 'Candélabre de fer forgé' },
      { nom: 'Borne de pierre à lanterne' },
      { nom: 'Mât à deux potences' },
      { nom: "Poteau sculpté aux verres d'ambre" },
      { nom: 'Grand candélabre à trois lanternes' },
    ],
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
  bouleau: {
    nom: 'Bouleau',
    categorie: 'arbre',
    niveau: 1,
    mode: 'pose',
    rayon: 1.9,
    rayonPied: 0.2,
    hauteur: 6,
    modeles: [{ nom: 'Bouleau léger' }, { nom: 'Bouleau à deux troncs' }, { nom: 'Bouleau en couronne' }],
  },
  sapin: {
    nom: 'Sapin',
    categorie: 'arbre',
    niveau: 1,
    mode: 'pose',
    rayon: 1.6,
    rayonPied: 0.24,
    hauteur: 7,
    modeles: [{ nom: 'Sapin étagé' }, { nom: 'Sapin bleuté serré' }, { nom: 'Vieux sapin irrégulier' }],
  },
  saule: {
    nom: 'Saule',
    categorie: 'arbre',
    niveau: 2,
    mode: 'pose',
    rayon: 2.8,
    rayonPied: 0.36,
    hauteur: 5,
    modeles: [{ nom: 'Grand saule pleureur' }, { nom: 'Saule à trois têtes' }],
  },
  pommier: {
    nom: 'Pommier',
    categorie: 'arbre',
    niveau: 2,
    mode: 'pose',
    rayon: 1.6,
    rayonPied: 0.22,
    hauteur: 3.4,
    modeles: [{ nom: 'Pommier aux pommes rouges' }, { nom: 'Pommier en fleurs' }, { nom: 'Pommier aux pommes dorées' }],
  },
  cerisier: {
    nom: 'Cerisier',
    categorie: 'arbre',
    niveau: 3,
    mode: 'pose',
    rayon: 1.8,
    rayonPied: 0.24,
    hauteur: 3.8,
    modeles: [{ nom: 'Cerisier en fleurs' }, { nom: 'Cerisier aux cerises' }, { nom: 'Vieux cerisier rose' }],
  },
  olivier: {
    nom: 'Olivier',
    categorie: 'arbre',
    niveau: 3,
    mode: 'pose',
    rayon: 1.6,
    rayonPied: 0.3,
    hauteur: 3.2,
    modeles: [{ nom: 'Olivier au tronc tordu' }, { nom: 'Vieil olivier noueux' }],
  },
  fougere: {
    nom: 'Fougère',
    categorie: 'vegetation',
    niveau: 1,
    mode: 'pose',
    rayon: 0.6,
    hauteur: 0.55,
    modeles: [{ nom: 'Fougère en rosette' }, { nom: 'Fougère double' }, { nom: 'Jeune fougère à crosses' }],
  },
  herbes_hautes: {
    nom: 'Herbes hautes',
    categorie: 'vegetation',
    niveau: 1,
    mode: 'pose',
    rayon: 0.55,
    hauteur: 0.8,
    modeles: [{ nom: "Touffe d'herbes" }, { nom: 'Herbes à épis dorés' }, { nom: 'Herbes folles fleuries' }],
  },
  roseaux: {
    nom: 'Roseaux',
    categorie: 'vegetation',
    niveau: 1,
    mode: 'pose',
    rayon: 0.75,
    hauteur: 1.6,
    modeles: [{ nom: 'Roseaux à massettes' }, { nom: 'Roseaux à plumets' }],
  },
  rocher: {
    nom: 'Rocher',
    categorie: 'vegetation',
    niveau: 1,
    mode: 'pose',
    rayon: 0.9,
    rayonPied: 0.75,
    hauteur: 0.7,
    modeles: [{ nom: 'Gros rocher' }, { nom: 'Groupe de rochers' }, { nom: 'Rocher moussu' }],
  },
  potager: {
    nom: 'Potager',
    categorie: 'vegetation',
    niveau: 2,
    mode: 'pose',
    rayon: 1.8,
    rayonPied: 1.2,
    hauteur: 0.35,
    modeles: [{ nom: 'Rangs de choux' }, { nom: 'Carottes et poireaux' }, { nom: 'Carré de courges' }],
  },
  bac_fleurs: {
    nom: 'Bac de fleurs',
    categorie: 'vegetation',
    niveau: 2,
    mode: 'pose',
    rayon: 0.75,
    hauteur: 0.5,
    modeles: [{ nom: 'Jardinière de bois' }, { nom: 'Bac de pierre' }, { nom: "Jardinière d'osier" }],
  },
  marguerites: {
    nom: 'Marguerites',
    categorie: 'fleurs',
    niveau: 1,
    mode: 'pose',
    rayon: 0.55,
    hauteur: 0.35,
    modeles: [{ nom: 'Marguerites des prés' }, { nom: 'Coussin de marguerites' }],
  },
  coquelicots: {
    nom: 'Coquelicots',
    categorie: 'fleurs',
    niveau: 1,
    mode: 'pose',
    rayon: 0.55,
    hauteur: 0.45,
    modeles: [{ nom: 'Coquelicots des champs' }, { nom: 'Coquelicots et bleuets' }],
  },
  roses: {
    nom: 'Roses',
    categorie: 'fleurs',
    niveau: 2,
    mode: 'pose',
    rayon: 0.55,
    hauteur: 0.6,
    modeles: [{ nom: 'Rosiers rouges' }, { nom: 'Rosiers crème et pêche' }],
  },
  lavande: {
    nom: 'Lavande',
    categorie: 'fleurs',
    niveau: 2,
    mode: 'pose',
    rayon: 0.55,
    hauteur: 0.5,
    modeles: [{ nom: 'Lavande en rangs' }, { nom: 'Touffes de lavande' }],
  },
  tulipes: {
    nom: 'Tulipes',
    categorie: 'fleurs',
    niveau: 2,
    mode: 'pose',
    rayon: 0.55,
    hauteur: 0.4,
    modeles: [{ nom: 'Tulipes rouges en rangs' }, { nom: 'Tulipes de toutes les couleurs' }],
  },
  tournesols: {
    nom: 'Tournesols',
    categorie: 'fleurs',
    niveau: 2,
    mode: 'pose',
    rayon: 0.6,
    hauteur: 1.6,
    modeles: [{ nom: 'Bouquet de tournesols' }, { nom: 'Tournesols cuivrés en rangs' }],
  },
  bordure_fleurs: {
    nom: 'Bordure de fleurs',
    categorie: 'fleurs',
    niveau: 2,
    mode: 'trace',
    largeur: 0.42,
    hauteur: 0.25,
    modeles: [{ nom: 'Bordure de pâquerettes' }, { nom: 'Bordure de pensées' }, { nom: 'Bordure de lavande' }],
  },
  rang_vigne: {
    nom: 'Rang de vigne',
    categorie: 'vegetation',
    niveau: 3,
    mode: 'trace',
    largeur: 0.75,
    hauteur: 1.4,
    ecartPoteaux: 1.8,
    modeles: [{ nom: 'Vigne aux raisins noirs' }, { nom: 'Vigne aux raisins dorés' }],
  },
  // La carte place ses arbres d'après cette liste : ajouter toujours À LA FIN, et ne plus changer rayons ni nombre de modèles.
  hetre: {
    nom: 'Hêtre',
    categorie: 'arbre',
    niveau: 1,
    mode: 'pose',
    rayon: 2.9,
    rayonPied: 0.36,
    hauteur: 6.5,
    modeles: [{ nom: 'Hêtre en nuage' }, { nom: 'Grand hêtre étalé' }, { nom: 'Hêtre à deux têtes' }],
  },
  pin: {
    nom: 'Pin',
    categorie: 'arbre',
    niveau: 1,
    mode: 'pose',
    rayon: 1.9,
    rayonPied: 0.26,
    hauteur: 6.5,
    modeles: [{ nom: 'Pin sylvestre' }, { nom: 'Pin parasol' }, { nom: 'Vieux pin penché' }],
  },
  // Anciennes : on n'en trace plus, elles deviennent des sols à la lecture.
  route_terre: {
    nom: 'Route de terre battue',
    categorie: 'route',
    niveau: 1,
    mode: 'trace',
    largeur: 3,
    hauteur: 0,
    route: true,
    modeles: [{ nom: 'Ornières de charrettes' }, { nom: 'Bande herbeuse au milieu' }],
  },
  route_gravier: {
    nom: 'Route empierrée',
    categorie: 'route',
    niveau: 3,
    mode: 'trace',
    largeur: 3.5,
    hauteur: 0,
    route: true,
    modeles: [{ nom: 'Gravier blond' }, { nom: 'Gravier gris' }],
  },
  route_pavee: {
    nom: 'Route pavée',
    categorie: 'route',
    niveau: 5,
    mode: 'trace',
    largeur: 4,
    hauteur: 0,
    route: true,
    modeles: [{ nom: 'Pavés blonds, bordure claire' }, { nom: 'Pavés gris, bordure de granit' }],
  },
} as const satisfies Record<string, DefExterieur>;

export type IdExterieur = keyof typeof EXTERIEUR;

/** Fiche d'un objet d'extérieur ou de mobilier urbain, ou `undefined` si l'identifiant est inconnu. */
export function ficheExterieur(id: string): DefExterieur | undefined {
  if (Object.hasOwn(EXTERIEUR, id)) return EXTERIEUR[id as IdExterieur];
  return Object.hasOwn(MOBILIER, id) ? MOBILIER[id as IdMobilier] : undefined;
}
