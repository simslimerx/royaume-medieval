import { PALETTE, assombrir, eclaircir, melanger } from '../rendu/palette';

/** Matériaux de construction : noms, niveaux et paramètres de dessin. Aucune logique ici. */
interface Materiau {
  id: string;
  nom: string;
  /** Rang à partir duquel le matériau est disponible (1 = paysan). */
  niveau: number;
  teinte: string;
  /** 0 = neuf, 1 = très usé. */
  usure: number;
}

export interface MateriauSol extends Materiau {
  texture: 'terre' | 'planches' | 'dalles' | 'carreaux';
  /** Largeur d'une planche, taille d'une dalle ou d'un carreau (m). */
  taille: number;
  /** Seconde couleur : pose en damier. */
  teinte2?: string;
  /** Pose décalée, comme des briques. */
  decale?: boolean;
  irregularite?: number;
}

export interface MateriauMur extends Materiau {
  texture: 'madriers' | 'blocs';
  /** Épaisseur des murs extérieurs (m). */
  epaisseur: number;
  /** Les cloisons sont en poutres de bois, plus minces. */
  epaisseurCloison: number;
  teinteCloison: string;
  /** Longueur d'un bloc ou d'un madrier (m). */
  longueur: number;
  poteau: { taille: number; teinte: string; /** Écart maximal entre deux poteaux d'un long mur (m). */ ecart: number };
  /** Hauteur du mur (m) : longueur de l'ombre dehors. */
  hauteur: number;
}

export interface MateriauToit extends Materiau {
  texture: 'chaume' | 'bardeaux' | 'tuiles' | 'ardoise';
  /** Couleur des pans tournés vers la lumière. */
  teinteClaire: string;
  /** Débord au-delà de l'axe des murs (m). */
  debord: number;
  faitage: 'pierre' | 'tuiles' | 'paille' | 'planches';
  aretier: 'pierre' | 'tuiles' | 'paille' | 'planches';
  /** Nombre moyen de rapiéçages pour 10 m². */
  rapiecages: number;
  /** 0..1 */
  mousse: number;
}

const parId = <T extends { id: string }>(liste: T[]): Readonly<Record<string, T>> => Object.fromEntries(liste.map((m) => [m.id, m]));

export const SOLS = parId<MateriauSol>([
  { id: 'terre_battue', nom: 'Terre battue', niveau: 1, texture: 'terre', teinte: melanger(PALETTE.terre, PALETTE.terreClaire, 0.55), usure: 0.45, taille: 1 },
  { id: 'bois', nom: 'Plancher de bois', niveau: 2, texture: 'planches', teinte: PALETTE.boisDore, usure: 0.35, taille: 0.27 },
  { id: 'pierre', nom: 'Dalles de pierre', niveau: 3, texture: 'dalles', teinte: PALETTE.pierre, usure: 0.4, taille: 0.55, irregularite: 0.75 },
  { id: 'brique', nom: 'Brique', niveau: 3, texture: 'carreaux', teinte: PALETTE.brique, usure: 0.45, taille: 0.2, decale: true },
  { id: 'carreaux', nom: 'Carreaux', niveau: 4, texture: 'carreaux', teinte: PALETTE.pierreClaire, teinte2: melanger(PALETTE.brique, PALETTE.pierre, 0.35), usure: 0.3, taille: 0.45 },
]);

export const MURS = parId<MateriauMur>([
  {
    id: 'bois', nom: 'Murs de bois', niveau: 1, texture: 'madriers', teinte: PALETTE.bois, usure: 0.6,
    epaisseur: 0.27, epaisseurCloison: 0.18, teinteCloison: PALETTE.bois, longueur: 2.4, hauteur: 2.1,
    poteau: { taille: 0.38, teinte: melanger(PALETTE.bois, PALETTE.boisClair, 0.35), ecart: 9 },
  },
  {
    id: 'pierre', nom: 'Murs de pierre', niveau: 3, texture: 'blocs', teinte: PALETTE.pierreClaire, usure: 0.4,
    epaisseur: 0.36, epaisseurCloison: 0.2, teinteCloison: melanger(PALETTE.bois, PALETTE.boisFonce, 0.35), longueur: 0.48, hauteur: 2.6,
    poteau: { taille: 0.46, teinte: melanger(PALETTE.bois, PALETTE.boisClair, 0.6), ecart: 3.4 },
  },
]);

export const TOITS = parId<MateriauToit>([
  {
    id: 'chaume', nom: 'Chaume', niveau: 1, texture: 'chaume', teinte: PALETTE.toitChaume, teinteClaire: eclaircir(PALETTE.toitChaume, 0.18),
    usure: 0.55, debord: 0.42, faitage: 'paille', aretier: 'paille', rapiecages: 1.1, mousse: 0.35,
  },
  {
    id: 'bardeaux', nom: 'Bardeaux de bois', niveau: 2, texture: 'bardeaux', teinte: PALETTE.toitBardeau, teinteClaire: eclaircir(PALETTE.toitBardeau, 0.12),
    usure: 0.5, debord: 0.42, faitage: 'planches', aretier: 'planches', rapiecages: 0.5, mousse: 0.4,
  },
  {
    id: 'tuiles', nom: 'Tuiles rouges', niveau: 3, texture: 'tuiles', teinte: assombrir(PALETTE.toitRouge, 0.04), teinteClaire: PALETTE.toitRougeClair,
    usure: 0.35, debord: 0.44, faitage: 'pierre', aretier: 'tuiles', rapiecages: 0.6, mousse: 0.3,
  },
  {
    id: 'ardoise', nom: 'Ardoise', niveau: 4, texture: 'ardoise', teinte: PALETTE.toitArdoise, teinteClaire: PALETTE.toitArdoiseClair,
    usure: 0.35, debord: 0.44, faitage: 'pierre', aretier: 'pierre', rapiecages: 0.3, mousse: 0.35,
  },
]);
