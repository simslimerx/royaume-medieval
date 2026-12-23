import { PALETTE, assombrir, eclaircir, melanger } from '../rendu/palette';

/** Modèles de portes et de fenêtres : noms, niveaux et paramètres de dessin. Aucune logique ici. */
interface ModeleOuverture {
  id: string;
  nom: string;
  /** Rang à partir duquel le modèle est disponible (1 = paysan). */
  niveau: number;
  /** Largeur conseillée (m). */
  largeur: number;
}

export interface ModelePorte extends ModeleOuverture {
  type: 'porte';
  /** Bois du vantail. */
  teinte: string;
  vantaux: 1 | 2;
  /** Épaisseur du vantail (m). */
  epaisseur: number;
  /** Clous, pentures, anneau. */
  ferrures: string;
  decor: 'planches' | 'clous' | 'panneaux' | 'sculpte' | 'ferrures' | 'lattes' | 'barreaux' | 'grille';
  seuil: 'terre' | 'bois' | 'pierre';
  /** Devant une porte extérieure. */
  perron: 'terre' | 'dalle' | 'marches' | 'marche' | 'arrondi';
  /** Largeur des montants (m). */
  montant: number;
  /** Encadrement en deux ressauts, avec un filet de la couleur des ferrures. */
  mouluree?: boolean;
  /** Portillon : battant bas, fait pour un muret et pour lui seul. */
  muret?: true;
}

export interface ModeleFenetre extends ModeleOuverture {
  type: 'fenetre';
  garniture: 'volet' | 'toile' | 'croisillons' | 'losanges' | 'saillie' | 'vitrail';
  /** Couleur le jour. */
  verre: string;
  /** Verres colorés, dans l'ordre de pose. */
  verres?: readonly string[];
  /** Avancée au-delà du mur (m). */
  saillie?: number;
  coussin?: string;
  /** Lumière qui sort la nuit, d'après la clarté de la pièce : part qui passe (0..1), et teintes, étalées sur la largeur. */
  lueur: { part: number; teintes?: readonly string[] };
}

const parId = <T extends { id: string }>(liste: T[]): Readonly<Record<string, T>> => Object.fromEntries(liste.map((m) => [m.id, m]));
const VERRE = melanger(PALETTE.eauClaire, PALETTE.jour, 0.45);

export const PORTES = parId<ModelePorte>([
  {
    id: 'porte_planches', type: 'porte', nom: 'Porte de planches', niveau: 1, largeur: 0.85, teinte: melanger(PALETTE.bois, PALETTE.pierreGrise, 0.3),
    vantaux: 1, epaisseur: 0.13, ferrures: PALETTE.boisClair, decor: 'planches', seuil: 'terre', perron: 'terre', montant: 0.12,
  },
  {
    id: 'porte_cloutee', type: 'porte', nom: 'Porte cloutée', niveau: 2, largeur: 0.95, teinte: PALETTE.bois,
    vantaux: 1, epaisseur: 0.15, ferrures: PALETTE.fer, decor: 'clous', seuil: 'bois', perron: 'dalle', montant: 0.14,
  },
  {
    id: 'porte_chene', type: 'porte', nom: 'Porte de chêne', niveau: 4, largeur: 1, teinte: '#a8703a',
    vantaux: 1, epaisseur: 0.17, ferrures: PALETTE.fer, decor: 'panneaux', seuil: 'pierre', perron: 'marches', montant: 0.17,
  },
  {
    id: 'porte_double', type: 'porte', nom: 'Double porte sculptée', niveau: 6, largeur: 1.5, teinte: '#8f4f2a',
    vantaux: 2, epaisseur: 0.18, ferrures: '#b98a45', decor: 'sculpte', seuil: 'pierre', perron: 'marche', montant: 0.2,
  },
  {
    id: 'porte_ferree', type: 'porte', nom: 'Porte à ferrures dorées', niveau: 8, largeur: 1.6, teinte: '#6a3024',
    vantaux: 2, epaisseur: 0.2, ferrures: PALETTE.or, decor: 'ferrures', seuil: 'pierre', perron: 'arrondi', montant: 0.24, mouluree: true,
  },
]);

/** Portillons : ils ferment un muret, jamais un mur plein. */
export const PORTILLONS = parId<ModelePorte>([
  {
    id: 'portillon_lattes', type: 'porte', nom: 'Portillon de lattes', niveau: 1, largeur: 0.85, teinte: melanger(PALETTE.boisClair, PALETTE.pierreGrise, 0.25),
    vantaux: 1, epaisseur: 0.1, ferrures: PALETTE.boisFonce, decor: 'lattes', seuil: 'terre', perron: 'terre', montant: 0.17, muret: true,
  },
  {
    id: 'portillon_barreaux', type: 'porte', nom: 'Portillon à barreaux tournés', niveau: 4, largeur: 0.95, teinte: '#a8703a',
    vantaux: 1, epaisseur: 0.13, ferrures: PALETTE.fer, decor: 'barreaux', seuil: 'pierre', perron: 'dalle', montant: 0.2, muret: true,
  },
  {
    id: 'grille_forgee', type: 'porte', nom: 'Grille de fer forgé', niveau: 6, largeur: 1.4, teinte: PALETTE.fer,
    vantaux: 2, epaisseur: 0.07, ferrures: PALETTE.fer, decor: 'grille', seuil: 'pierre', perron: 'dalle', montant: 0.24, muret: true,
  },
]);

export const FENETRES = parId<ModeleFenetre>([
  { id: 'volet_bois', type: 'fenetre', nom: 'Baie à volet de bois', niveau: 1, largeur: 0.6, garniture: 'volet', verre: assombrir(PALETTE.boisFonce, 0.45), lueur: { part: 0.9 } },
  { id: 'toile_ciree', type: 'fenetre', nom: 'Fenêtre de toile cirée', niveau: 2, largeur: 0.7, garniture: 'toile', verre: '#d9c48c', lueur: { part: 0.4, teintes: ['#f3dcae'] } },
  { id: 'fenetre_croisillons', type: 'fenetre', nom: 'Fenêtre à croisillons', niveau: 3, largeur: 0.9, garniture: 'croisillons', verre: VERRE, lueur: { part: 1 } },
  { id: 'fenetre_losanges', type: 'fenetre', nom: 'Fenêtre à losanges', niveau: 5, largeur: 1, garniture: 'losanges', verre: melanger(VERRE, PALETTE.mousse, 0.12), lueur: { part: 0.9 } },
  { id: 'fenetre_saillie', type: 'fenetre', nom: 'Fenêtre en saillie', niveau: 6, largeur: 1.5, garniture: 'saillie', verre: VERRE, saillie: 0.5, coussin: PALETTE.tissuRouge, lueur: { part: 1 } },
  {
    id: 'vitrail', type: 'fenetre', nom: 'Vitrail', niveau: 8, largeur: 1.2, garniture: 'vitrail', verre: VERRE, verres: ['#2f62b8', '#c23a34', eclaircir(PALETTE.or, 0.1), '#3d8f5a', '#8a4aa0'],
    lueur: { part: 0.8, teintes: ['#7fa4ff', '#ff7a66', '#ffd45e'] },
  },
]);

export type Modele = ModelePorte | ModeleFenetre;
/** Tous les modèles : portillons, portes, fenêtres. À niveau égal, le dernier l'emporte quand le jeu choisit une porte de maison : les portes après les portillons. */
export const OUVERTURES: Readonly<Record<string, Modele>> = { ...PORTILLONS, ...PORTES, ...FENETRES };
