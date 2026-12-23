import type { CategorieExterieur, ExterieurPose, ExterieurTrace } from './exterieur';

/**
 * Catalogue du mobilier urbain et des lumières d'extérieur, lu par le dessin et par le jeu.
 * Mêmes fiches que `exterieur.ts`, avec la catégorie `mobilier` en plus et l'encombrement exact.
 * Ajouter un objet = une entrée ici + une fonction de dessin dans `src/rendu/mobilier/`.
 */
export type CategorieMobilier = CategorieExterieur | 'mobilier';

export interface MobilierPose extends Omit<ExterieurPose, 'categorie'> {
  categorie: CategorieMobilier;
  /** Largeur au sol, en mètres (axe x de l'objet). */
  l: number;
  /** Profondeur au sol, en mètres (axe y). Le dos de l'objet est le bord y négatif. */
  h: number;
  /** Se fixe contre un mur : l'origine est sur le mur, l'objet avance vers y positif. */
  contreMur?: boolean;
}

export interface MobilierTrace extends Omit<ExterieurTrace, 'categorie'> {
  categorie: CategorieMobilier;
}

export type DefMobilier = MobilierPose | MobilierTrace;

export const MOBILIER = {
  // ---------------------------------------------------------------- Mobilier posé
  banc_jardin: {
    nom: 'Banc de jardin',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.8,
    l: 1.6,
    h: 0.5,
    hauteur: 0.45,
    modeles: [{ nom: 'Planche sur rondins' }, { nom: 'Banc à dossier' }, { nom: 'Banc de pierre' }],
  },
  puits: {
    nom: 'Puits',
    categorie: 'mobilier',
    niveau: 2,
    mode: 'pose',
    rayon: 0.8,
    l: 1.6,
    h: 1.6,
    hauteur: 0.8,
    modeles: [{ nom: 'Margelle ronde et treuil' }, { nom: 'Puits à toit de bardeaux' }, { nom: 'Margelle carrée de rondins' }],
  },
  abreuvoir: {
    nom: 'Abreuvoir',
    categorie: 'mobilier',
    niveau: 2,
    mode: 'pose',
    rayon: 1,
    l: 2,
    h: 0.6,
    hauteur: 0.55,
    modeles: [{ nom: 'Auge de planches' }, { nom: 'Auge de pierre' }, { nom: 'Tronc évidé' }],
  },
  tonneaux_caisses: {
    nom: 'Tonneaux et caisses',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.62,
    l: 1.2,
    h: 1.2,
    hauteur: 0.8,
    modeles: [{ nom: 'Deux tonneaux et une caisse' }, { nom: 'Caisses empilées et sac' }, { nom: 'Tonneau, panier et jarre' }],
  },
  charrette: {
    nom: 'Charrette',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'pose',
    rayon: 1.5,
    rayonPied: 0.85,
    l: 1.6,
    h: 3,
    hauteur: 0.9,
    modeles: [{ nom: 'Charrette à bras vide' }, { nom: 'Chargée de foin' }, { nom: 'Chargée de tonneaux' }],
  },
  etal: {
    nom: 'Étal de marché',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'pose',
    rayon: 1.1,
    l: 2.2,
    h: 1.4,
    hauteur: 2,
    modeles: [{ nom: 'Légumes, auvent jaune rayé' }, { nom: 'Pains, auvent rouge et blanc' }, { nom: 'Poteries, auvent vert' }],
  },
  panneau: {
    nom: 'Panneau',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.48,
    rayonPied: 0.15,
    l: 0.95,
    h: 0.55,
    hauteur: 1.7,
    modeles: [{ nom: 'Poteau indicateur' }, { nom: "Panneau d'affichage" }],
  },
  enseigne: {
    nom: 'Enseigne',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'pose',
    rayon: 0.3,
    rayonPied: 0.05,
    portee: 0.95,
    l: 0.55,
    h: 0.95,
    hauteur: 2.2,
    contreMur: true,
    modeles: [{ nom: 'Chope de la taverne' }, { nom: 'Ciseaux du tailleur' }, { nom: 'Bretzel du boulanger' }],
  },
  fontaine: {
    nom: 'Fontaine',
    categorie: 'mobilier',
    niveau: 4,
    mode: 'pose',
    rayon: 1.2,
    l: 2.4,
    h: 2.4,
    hauteur: 0.6,
    modeles: [{ nom: 'Bassin rond à vasque' }, { nom: 'Bassin octogonal à statue' }],
  },
  statue: {
    nom: 'Statue',
    categorie: 'mobilier',
    niveau: 5,
    mode: 'pose',
    rayon: 0.6,
    l: 1.2,
    h: 1.2,
    hauteur: 2.4,
    modeles: [{ nom: 'Chevalier' }, { nom: 'Dame au bouquet' }, { nom: 'Lion couché' }],
  },
  kiosque: {
    nom: 'Kiosque',
    categorie: 'mobilier',
    niveau: 5,
    mode: 'pose',
    rayon: 1.5,
    l: 3,
    h: 3,
    hauteur: 2.7,
    modeles: [{ nom: 'Toit de bardeaux' }, { nom: 'Charpente ajourée et lierre' }],
  },
  horloge_publique: {
    nom: 'Horloge publique',
    categorie: 'mobilier',
    niveau: 6,
    mode: 'pose',
    rayon: 0.5,
    l: 1,
    h: 1,
    hauteur: 3.2,
    modeles: [{ nom: 'Pilier carré à pinacles' }, { nom: 'Colonne à cadran bleu et or' }],
  },
  // ---------------------------------------------------------------- Lumières
  torche_jardin: {
    nom: 'Torche de jardin',
    categorie: 'lumiere',
    niveau: 1,
    mode: 'pose',
    rayon: 0.27,
    rayonPied: 0.15,
    l: 0.5,
    h: 0.54,
    hauteur: 1.4,
    lumiere: { rayon: 3.2 },
    modeles: [{ nom: 'Bâton et chiffon huilé' }, { nom: 'Pieu à corbeille de fer' }],
  },
  brasero: {
    nom: 'Brasero',
    categorie: 'lumiere',
    niveau: 2,
    mode: 'pose',
    rayon: 0.45,
    l: 0.9,
    h: 0.9,
    hauteur: 0.8,
    lumiere: { rayon: 5 },
    modeles: [{ nom: 'Vasque sur trois pieds' }, { nom: 'Panier de fer carré' }],
  },
  lanterne_jardin: {
    nom: 'Lanterne de jardin',
    categorie: 'lumiere',
    niveau: 2,
    mode: 'pose',
    rayon: 0.27,
    l: 0.54,
    h: 0.54,
    hauteur: 0.5,
    lumiere: { rayon: 2.8 },
    modeles: [{ nom: 'Lanterne sur pierre plate' }, { nom: 'Lanterne de pierre taillée' }],
  },
  lanterne_murale: {
    nom: 'Lanterne murale',
    categorie: 'lumiere',
    niveau: 3,
    mode: 'pose',
    rayon: 0.24,
    rayonPied: 0.05,
    portee: 0.46,
    l: 0.42,
    h: 0.7,
    hauteur: 2,
    contreMur: true,
    lumiere: { rayon: 3.8 },
    modeles: [{ nom: 'Volute de fer forgé' }, { nom: 'Potence de bois et cuivre' }],
  },
  // ---------------------------------------------------------------- Tracés
  fanions: {
    nom: 'Fanions',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'trace',
    largeur: 0.4,
    hauteur: 2.6,
    ecartPoteaux: 3.2,
    modeles: [{ nom: 'Triangles de fête' }, { nom: 'Queues-de-pie rouge et crème' }, { nom: 'Longues flammes bleu et or' }],
  },
  guirlande_lanternes: {
    nom: 'Guirlande de lanternes',
    categorie: 'lumiere',
    niveau: 4,
    mode: 'trace',
    largeur: 0.4,
    hauteur: 2.6,
    ecartPoteaux: 3.4,
    lumiere: { rayon: 2.4 },
    modeles: [{ nom: 'Lampions de papier' }, { nom: 'Lanternes de verre' }],
  },
  palissade: {
    nom: 'Palissade',
    categorie: 'cloture',
    niveau: 1,
    mode: 'trace',
    largeur: 0.36,
    hauteur: 1.9,
    modeles: [{ nom: 'Rondins en pointe' }, { nom: 'Pieux équarris' }],
  },
  cloture_tressee: {
    nom: 'Clôture tressée',
    categorie: 'cloture',
    niveau: 1,
    mode: 'trace',
    largeur: 0.28,
    hauteur: 1,
    ecartPoteaux: 0.5,
    modeles: [{ nom: 'Clayonnage de noisetier' }, { nom: 'Osier à bourrelet torsadé' }],
  },
  grille_fer: {
    nom: 'Grille en fer forgé',
    categorie: 'cloture',
    niveau: 5,
    mode: 'trace',
    largeur: 0.42,
    hauteur: 1.7,
    ecartPoteaux: 2.6,
    modeles: [{ nom: 'Pointes dorées, piliers carrés' }, { nom: 'Volutes, piliers ronds' }],
  },
} as const satisfies Record<string, DefMobilier>;

export type IdMobilier = keyof typeof MOBILIER;

/** Fiche d'un objet, ou `undefined` si l'identifiant est inconnu. */
export function ficheMobilier(id: string): DefMobilier | undefined {
  return Object.hasOwn(MOBILIER, id) ? MOBILIER[id as IdMobilier] : undefined;
}
