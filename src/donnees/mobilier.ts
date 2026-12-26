import type { CategorieExterieur, ExterieurPose, ExterieurTrace } from './exterieur';
import type { CapaciteReserve } from './meubles';

/**
 * Catalogue du mobilier urbain et des lumières d'extérieur, lu par le dessin et par le jeu.
 * Mêmes fiches que `exterieur.ts`, avec la catégorie `mobilier` en plus et l'encombrement exact.
 * Ajouter un objet = une entrée ici + une fonction de dessin dans `src/rendu/mobilier/`.
 */
export type CategorieMobilier = CategorieExterieur | 'mobilier';

/** Façon d'écrire : pinceau, craie, ciseau dans la pierre ou le métal, fil sur le tissu. */
export type StyleEcriture = 'peint' | 'craie' | 'grave' | 'brode';

/** Endroit plat où le joueur écrit. Mètres, dans le repère de l'objet (non tourné, échelle 1). */
export interface SurfaceTexte {
  /** 1 ou 2 lignes au plus. */
  lignes: 1 | 2;
  /** Centre de la surface. Pour un tracé : (0, 0), voir `ancreTexteTrace` dans `src/rendu/mobilier`. */
  ancre: { x: number; y: number };
  /** Inclinaison propre de la surface dans l'objet, en radians ; 0 si absente. */
  angle?: number;
  largeur: number;
  hauteur: number;
  /** Couleur du texte sur cette surface. */
  encre: string;
  style: StyleEcriture;
}

/** Présent si le joueur peut écrire sur l'objet. */
export interface TexteLibre extends SurfaceTexte {
  /** En caractères ; jamais plus de 60. */
  longueurMax: number;
  /** Texte proposé au joueur. */
  exemple: string;
  /** Ce qui change d'un modèle à l'autre, dans l'ordre de `modeles`. Lire plutôt `texteLibreDe`, qui fusionne. */
  parModele?: readonly Partial<SurfaceTexte>[];
}

export interface MobilierPose extends Omit<ExterieurPose, 'categorie'> {
  categorie: CategorieMobilier;
  /** Largeur au sol, en mètres (axe x de l'objet). */
  l: number;
  /** Profondeur au sol, en mètres (axe y). Le dos de l'objet est le bord y négatif. */
  h: number;
  /** Se fixe contre un mur : l'origine est sur le mur, l'objet avance vers y positif. */
  contreMur?: boolean;
  texteLibre?: TexteLibre;
  /** Ce que c'est, en une ou deux phrases, quand le nom ne suffit pas. Sans chiffre : ils viennent des règles. */
  notice?: string;
  /** Réserve d'extérieur : ce qu'elle garde, compté comme dans les meubles de réserve. */
  capacite?: CapaciteReserve;
}

export interface MobilierTrace extends Omit<ExterieurTrace, 'categorie'> {
  categorie: CategorieMobilier;
  texteLibre?: TexteLibre;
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
    texteLibre: {
      longueurMax: 40,
      lignes: 1,
      ancre: { x: 0.24, y: -0.045 },
      angle: -0.2,
      largeur: 0.31,
      hauteur: 0.11,
      encre: '#2a1a16',
      style: 'peint',
      exemple: 'Le moulin',
      parModele: [{}, { lignes: 2, ancre: { x: 0, y: 0.09 }, angle: 0, largeur: 0.46, hauteur: 0.21 }],
    },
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
  // ---------------------------------------------------------------- Pancartes à texte libre
  pancarte_piquet: {
    nom: 'Pancarte sur piquet',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.5,
    rayonPied: 0.12,
    l: 1,
    h: 0.7,
    hauteur: 1.1,
    modeles: [{ nom: 'Planche brute' }, { nom: 'Planche en flèche' }, { nom: "Dosse d'écorce" }],
    texteLibre: {
      longueurMax: 30,
      lignes: 2,
      ancre: { x: 0, y: 0.03 },
      largeur: 0.72,
      hauteur: 0.25,
      encre: '#2a1a16',
      style: 'peint',
      exemple: 'Attention au chien',
      parModele: [{}, { ancre: { x: 0.02, y: 0.03 }, largeur: 0.64 }, { largeur: 0.68, hauteur: 0.22 }],
    },
  },
  pancarte_poteaux: {
    nom: 'Grande pancarte à deux poteaux',
    categorie: 'mobilier',
    niveau: 2,
    mode: 'pose',
    rayon: 0.8,
    rayonPied: 0.75,
    l: 1.6,
    h: 0.8,
    hauteur: 1.6,
    modeles: [{ nom: 'Planches jointes' }, { nom: 'Cadre et panneau clair' }, { nom: 'Petit auvent de bardeaux' }],
    texteLibre: {
      longueurMax: 60,
      lignes: 2,
      ancre: { x: 0, y: 0.06 },
      largeur: 1.14,
      hauteur: 0.36,
      encre: '#2a1a16',
      style: 'peint',
      exemple: 'Ferme des Tilleuls',
      parModele: [{}, { encre: '#7c2a22' }, { ancre: { x: 0, y: 0.1 }, hauteur: 0.32 }],
    },
  },
  ecriteau_suspendu: {
    nom: 'Écriteau suspendu',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'pose',
    rayon: 0.6,
    rayonPied: 0.5,
    l: 1.2,
    h: 0.96,
    hauteur: 2.1,
    modeles: [{ nom: 'Bois sombre, lettres claires' }, { nom: 'Panneau peint à bordure' }, { nom: 'Écu découpé' }],
    texteLibre: {
      longueurMax: 40,
      lignes: 2,
      ancre: { x: 0.08, y: 0.13 },
      largeur: 0.72,
      hauteur: 0.32,
      encre: '#f3dfa8',
      style: 'peint',
      exemple: "Auberge de l'Âtre",
      parModele: [{}, { encre: '#33201c', largeur: 0.65 }, { ancre: { x: 0.08, y: 0.08 }, largeur: 0.68, hauteur: 0.29 }],
    },
  },
  ardoise_chevalet: {
    nom: 'Ardoise sur chevalet',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'pose',
    rayon: 0.45,
    l: 0.84,
    h: 0.9,
    hauteur: 0.9,
    modeles: [{ nom: 'Ardoise nue' }, { nom: 'Cadre peint' }, { nom: 'Double face' }],
    texteLibre: {
      longueurMax: 40,
      lignes: 2,
      ancre: { x: 0, y: 0.02 },
      largeur: 0.56,
      hauteur: 0.4,
      encre: '#f1efe2',
      style: 'craie',
      exemple: 'Pain frais',
      parModele: [{}, {}, { ancre: { x: 0, y: 0.1 }, hauteur: 0.34 }],
    },
  },
  pierre_gravee: {
    nom: 'Pierre gravée',
    categorie: 'mobilier',
    niveau: 4,
    mode: 'pose',
    rayon: 0.5,
    l: 1,
    h: 0.8,
    hauteur: 0.8,
    modeles: [{ nom: 'Borne arrondie' }, { nom: 'Stèle dressée' }, { nom: 'Dalle au sol' }],
    texteLibre: {
      longueurMax: 60,
      lignes: 2,
      ancre: { x: 0, y: 0.07 },
      largeur: 0.68,
      hauteur: 0.34,
      encre: '#43332f',
      style: 'grave',
      exemple: 'Ici repose Aldric le Juste',
      parModele: [{}, { ancre: { x: 0, y: 0.04 }, largeur: 0.57, hauteur: 0.3 }, { ancre: { x: 0, y: 0 }, largeur: 0.78, hauteur: 0.44 }],
    },
  },
  plaque_bronze: {
    nom: 'Plaque commémorative',
    categorie: 'mobilier',
    niveau: 6,
    mode: 'pose',
    rayon: 0.5,
    l: 1,
    h: 0.76,
    hauteur: 0.9,
    modeles: [{ nom: 'Bronze à cadre riveté' }, { nom: 'Laiton aux lauriers' }],
    texteLibre: {
      longueurMax: 60,
      lignes: 2,
      ancre: { x: 0, y: 0 },
      largeur: 0.66,
      hauteur: 0.34,
      encre: '#331a12',
      style: 'grave',
      exemple: 'Place du Marché, fondée en 1204',
      parModele: [{}, { largeur: 0.54, hauteur: 0.31, encre: '#3b2410' }],
    },
  },
  // ---------------------------------------------------------------- Ruches et serres
  ruche_paille: {
    nom: 'Ruche de paille',
    categorie: 'mobilier',
    niveau: 2,
    mode: 'pose',
    rayon: 0.45,
    l: 0.9,
    h: 0.8,
    hauteur: 0.75,
    modeles: [{ nom: 'Panier tressé sur souche' }, { nom: 'Deux paniers sur un banc' }, { nom: 'Panier sous son capuchon' }],
  },
  ruche_tronc: {
    nom: 'Ruche en tronc',
    categorie: 'mobilier',
    niveau: 2,
    mode: 'pose',
    rayon: 0.45,
    l: 0.9,
    h: 0.8,
    hauteur: 0.9,
    modeles: [{ nom: 'Tronc debout et sa pierre' }, { nom: 'Tronc couché sur chevalet' }, { nom: 'Deux troncs coiffés d’écorce' }],
  },
  rucher_planches: {
    nom: 'Rucher de planches',
    categorie: 'mobilier',
    niveau: 4,
    mode: 'pose',
    rayon: 1.2,
    l: 2.4,
    h: 1.2,
    hauteur: 1.1,
    modeles: [{ nom: 'Trois ruches sur leur banc' }, { nom: 'Rucher abrité' }, { nom: 'Quatre ruches peintes' }],
  },
  petite_serre: {
    nom: 'Petite serre',
    categorie: 'mobilier',
    niveau: 5,
    mode: 'pose',
    rayon: 1.5,
    l: 3,
    h: 2.2,
    hauteur: 2.2,
    modeles: [{ nom: 'Serre à deux pans' }, { nom: 'Serre adossée à son mur' }, { nom: 'Pavillon à quatre pans' }],
  },
  grande_serre: {
    nom: 'Grande serre',
    categorie: 'mobilier',
    niveau: 7,
    mode: 'pose',
    rayon: 3,
    l: 6,
    h: 3.6,
    hauteur: 3.4,
    modeles: [{ nom: 'Nef de fer et de verre' }, { nom: 'Serre à lanternon' }, { nom: 'Voûte aux cercles de plomb' }],
  },
  // ---------------------------------------------------------------- Réserves d'extérieur
  babillard: {
    nom: 'Babillard',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 1.1,
    rayonPied: 0.6,
    l: 2,
    h: 1.5,
    hauteur: 2,
    modeles: [{ nom: 'Auvent de bardeaux' }, { nom: 'Auvent de chaume' }],
    notice: 'Affiche ici tes travaux : tes gens viennent les lire.',
  },
  epouvantail: {
    nom: 'Épouvantail',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.75,
    rayonPied: 0.15,
    l: 1.5,
    h: 0.5,
    hauteur: 1.75,
    modeles: [{ nom: 'Chapeau de paille' }, { nom: 'Vieux manteau' }, { nom: 'Tête de sac' }],
    notice: 'Éloigne les oiseaux des champs autour de lui. Plante-le au milieu ou au bord de ce que tu as semé.',
  },
  meule_affuter: {
    nom: 'Meule à affûter',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.7,
    l: 1.1,
    h: 0.75,
    hauteur: 0.85,
    modeles: [{ nom: 'Grès blond à manivelle' }, { nom: 'Grès roux à pédale' }],
    notice: 'Tes outils s’y réparent deux fois plus vite.',
  },
  fumoir: {
    nom: 'Fumoir',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'pose',
    rayon: 0.75,
    l: 1.3,
    h: 1.5,
    hauteur: 1.9,
    modeles: [{ nom: 'Toit de planches' }, { nom: 'Toit de bardeaux' }],
    capacite: { quantite: 20, ressources: ['viande', 'poisson', 'poisson_fume'] },
    notice: 'La viande et le poisson y pendent dans la fumée, et se gardent bien plus longtemps.',
  },
  hutte_branches: {
    nom: 'Hutte de branches',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 1.35,
    l: 2.1,
    h: 2.4,
    hauteur: 1.35,
    modeles: [{ nom: 'Fougères et feuillage' }, { nom: 'Branches de sapin' }],
    notice: 'Ton premier abri : des perches et des branchages, sans rien d’autre que du bois. On y dort mal et on y a encore froid, mais mieux que dehors.',
  },
  bucher: {
    nom: 'Bûcher',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 1.1,
    l: 2.2,
    h: 1.2,
    hauteur: 1.5,
    modeles: [{ nom: 'Auvent de bardeaux' }, { nom: 'Auvent de chaume' }, { nom: 'Planches et billot' }],
    capacite: { quantite: 40, ressources: ['bois', 'planches', 'osier'] },
  },
  meule_foin: {
    nom: 'Meule de foin',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 1,
    l: 2,
    h: 2,
    hauteur: 2,
    modeles: [{ nom: 'Meule ronde à perche' }, { nom: 'Meule longue sanglée' }, { nom: 'Meule entamée et sa fourche' }],
    capacite: { quantite: 40, ressources: ['fourrage', 'paille'] },
  },
  tas_pierres: {
    nom: 'Tas de pierres',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.85,
    l: 1.7,
    h: 1.4,
    hauteur: 0.7,
    modeles: [{ nom: 'Moellons en vrac' }, { nom: 'Blocs rangés' }, { nom: 'Pierres entre rondins' }],
    capacite: { quantite: 40, ressources: ['pierre', 'pierre_taillee', 'gres', 'calcaire', 'marbre', 'ardoise', 'briques'] },
  },
  tas_sable: {
    nom: 'Tas de sable et d’argile',
    categorie: 'mobilier',
    niveau: 1,
    mode: 'pose',
    rayon: 0.85,
    l: 1.7,
    h: 1.4,
    hauteur: 0.6,
    modeles: [{ nom: 'Tas de sable et pelle' }, { nom: 'Argile dans son bac' }, { nom: 'Sable et argile séparés' }],
    capacite: { quantite: 30, ressources: ['sable', 'argile'] },
  },
  grenier_pilotis: {
    nom: 'Grenier sur pilotis',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'pose',
    rayon: 1.4,
    l: 2.6,
    h: 2.8,
    hauteur: 3.2,
    modeles: [{ nom: 'Toit de chaume' }, { nom: 'Toit de bardeaux' }, { nom: 'Grenier rond en clayonnage' }],
    capacite: { quantite: 100, ressources: ['ble', 'riz', 'farine', 'graines_plants'] },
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
  banderole: {
    nom: 'Banderole',
    categorie: 'mobilier',
    niveau: 3,
    mode: 'trace',
    largeur: 0.6,
    hauteur: 2.6,
    ecartPoteaux: 3.4,
    modeles: [{ nom: 'Toile écrue' }, { nom: 'Tissu de couleur à franges' }],
    texteLibre: {
      longueurMax: 40,
      lignes: 1,
      ancre: { x: 0, y: 0 },
      largeur: 2.5,
      hauteur: 0.34,
      encre: '#7a2620',
      style: 'peint',
      exemple: "Fête de l'été",
      parModele: [{}, { encre: '#f6dc94', style: 'brode' }],
    },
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

/** Surface à écrire du modèle demandé, prête à l'emploi ; `undefined` si l'objet ne porte pas de texte. */
export function texteLibreDe(id: string, modele = 0): TexteLibre | undefined {
  const t = ficheMobilier(id)?.texteLibre;
  if (!t) return undefined;
  const { parModele, ...commun } = t;
  return { ...commun, ...parModele?.[modele] };
}
