import { polygoneRegulier } from '../rendu/formes';
import type { MeublePose } from '../jeu/contrat';
import type { PlanMaison } from '../modele/plan';

/**
 * Plans tout faits, prêts à poser puis à modifier. Aucune logique ici.
 * Tout est dans le repère de la maison ; les identifiants sont refaits à chaque pose.
 */
export interface PlanTout {
  id: string;
  /** Nom français montré au joueur. */
  nom: string;
  /** Rang de richesse à partir duquel le plan est proposé (voir `niveaux.ts`). */
  niveau: number;
  /** En pièces, comme ci-dessous ; ou faite de murs (`coins`, `murs`, `salles`), pour un plan gardé par le joueur. */
  maison: Pick<PlanMaison, 'pieces' | 'ouvertures' | 'toit' | 'habitude' | 'habitudeVolets' | 'coins' | 'murs' | 'salles' | 'dalles' | 'etages' | 'liaisons' | 'lucarnes'>;
  meubles: readonly Omit<MeublePose, 'id' | 'graine' | 'maisonId'>[];
}

const v = (...pts: [number, number][]): PlanMaison['pieces'][number]['contour'] => pts.map(([x, y]) => ({ x, y }));
type Pose = [type: string, x: number, y: number, angle: number, plus?: Partial<Pick<MeublePose, 'modele' | 'l' | 'h' | 'teinte'>>];
const meubles = (...poses: Pose[]): PlanTout['meubles'] => poses.map(([type, x, y, angle, plus]) => ({ type, x, y, angle, modele: 0, ...plus }));

/** Dos contre le mur : du haut, de droite, du bas, de gauche. */
const [HAUT, DROITE, BAS, GAUCHE] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
/** Rayon de la tour : ses côtés mesurent 2 m. */
const TOUR = polygoneRegulier(2.6, 2.6, 2.6, 8, Math.PI / 8);

export const PLANS: readonly PlanTout[] = [
  {
    id: 'chaumiere_simple',
    nom: 'Chaumière d’une pièce',
    niveau: 1,
    maison: {
      toit: 'chaume',
      pieces: [{ id: 'salle', contour: v([0, 0], [5, 0], [5, 4], [0, 4]), sol: 'terre_battue', mur: 'bois' }],
      ouvertures: [
        { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.4, largeur: 0.95, style: 'porte_planches' },
        { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.7, largeur: 0.7, style: 'volet_bois' },
        { id: 'f2', type: 'fenetre', pieceId: 'salle', cote: 1, position: 0.55, largeur: 0.6, style: 'volet_bois' },
      ],
    },
    meubles: meubles(['paillasse', 0.7, 1.2, 0], ['foyer', 2.5, 1.8, 0.2], ['souche', 3.5, 2.1, 0.4], ['souche', 1.75, 2.6, 1.3, { modele: 1 }], ['bougie', 4.6, 0.45, 0.4]),
  },
  {
    id: 'chaumiere_double',
    nom: 'Chaumière de deux pièces',
    niveau: 2,
    maison: {
      toit: 'chaume',
      pieces: [
        { id: 'salle', contour: v([0, 0], [5, 0], [5, 4], [0, 4]), sol: 'terre_battue', mur: 'bois' },
        { id: 'chambre', contour: v([5, 0.5], [8, 0.5], [8, 3.5], [5, 3.5]), sol: 'bois', mur: 'bois' },
      ],
      ouvertures: [
        { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.4, largeur: 0.95, style: 'porte_planches' },
        { id: 'passage', type: 'porte', pieceId: 'chambre', cote: 3, position: 0.35, largeur: 0.8, style: 'porte_planches' },
        { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.2, largeur: 0.7, style: 'toile_ciree' },
        { id: 'f2', type: 'fenetre', pieceId: 'salle', cote: 3, position: 0.5, largeur: 0.6, style: 'toile_ciree' },
        { id: 'f3', type: 'fenetre', pieceId: 'chambre', cote: 1, position: 0.5, largeur: 0.6, style: 'toile_ciree' },
      ],
    },
    meubles: meubles(
      ['atre_pierre', 2.6, 0.49, HAUT], ['banc', 2.5, 2.3, BAS], ['tonneau', 0.55, 0.55, 0], ['coffre', 4.4, 3.6, BAS],
      ['paillasse', 7.35, 1.65, 0, { modele: 2 }], ['tapis', 6.2, 2.0, 0, { modele: 2, l: 1.4, h: 1 }], ['coffre', 6.4, 3.1, BAS, { modele: 1 }], ['bougie', 6.4, 3.1, 0.4],
    ),
  },
  {
    id: 'maison_artisan',
    nom: 'Maison d’artisan en L',
    niveau: 3,
    maison: {
      toit: 'tuiles',
      pieces: [
        { id: 'salle', contour: v([0, 0], [5.5, 0], [5.5, 4.5], [0, 4.5]), sol: 'bois', mur: 'pierre' },
        { id: 'chambre', contour: v([5.5, 0], [8, 0], [9, 1], [9, 4.5], [5.5, 4.5]), sol: 'bois', mur: 'pierre' },
        { id: 'atelier', contour: v([0, 4.5], [4, 4.5], [4, 7], [3, 8], [1, 8], [0, 7]), sol: 'pierre', mur: 'pierre' },
      ],
      ouvertures: [
        { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.13, largeur: 1, style: 'porte_cloutee' },
        { id: 'p-chambre', type: 'porte', pieceId: 'chambre', cote: 4, position: 0.3, largeur: 0.9, style: 'porte_planches' },
        { id: 'p-atelier', type: 'porte', pieceId: 'atelier', cote: 0, position: 0.72, largeur: 0.95, style: 'porte_planches' },
        { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.17, largeur: 0.9, style: 'fenetre_croisillons' },
        { id: 'f2', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.84, largeur: 0.9, style: 'fenetre_croisillons' },
        { id: 'f3', type: 'fenetre', pieceId: 'salle', cote: 3, position: 0.6, largeur: 1, style: 'fenetre_croisillons' },
        { id: 'f4', type: 'fenetre', pieceId: 'chambre', cote: 2, position: 0.4, largeur: 0.9, style: 'fenetre_croisillons' },
        { id: 'f5', type: 'fenetre', pieceId: 'atelier', cote: 3, position: 0.5, largeur: 1, style: 'fenetre_croisillons' },
      ],
    },
    meubles: meubles(
      ['atre_pierre', 2.8, 0.54, HAUT], ['tapis', 2.7, 2.35, 0, { l: 3, h: 1.9 }], ['table_bois', 2.7, 2.35, 0], ['chaise', 2.2, 1.65, HAUT], ['chaise', 3.2, 1.65, HAUT],
      ['chaise', 2.2, 3.05, BAS], ['chaise', 3.2, 3.05, BAS], ['etagere', 0.4, 3.6, GAUCHE], ['lanterne', 2.7, 2.35, 0.2],
      ['lit_bois', 6.6, 1.25, HAUT], ['coffre', 8.55, 3.7, DROITE], ['etagere', 7.3, 4.1, BAS], ['bougie', 8.55, 3.7, 0.6, { modele: 1 }], ['baquet', 6.35, 3.4, 0],
      ['table_bois', 2, 6.15, 0, { modele: 1 }], ['souche', 2, 7.1, 0.3], ['tonneau', 0.6, 5.1, 0, { modele: 1 }], ['lanterne', 2.5, 6.15, 0.15, { modele: 1 }],
    ),
  },
  {
    id: 'tour_octogonale',
    nom: 'Petite tour octogonale',
    niveau: 5,
    maison: {
      toit: 'ardoise',
      pieces: [{ id: 'tour', contour: TOUR, sol: 'pierre', mur: 'pierre' }],
      ouvertures: [
        { id: 'entree', type: 'porte', pieceId: 'tour', cote: 1, position: 0.5, largeur: 0.95 },
        { id: 'f1', type: 'fenetre', pieceId: 'tour', cote: 3, position: 0.5, largeur: 0.7 },
        { id: 'f2', type: 'fenetre', pieceId: 'tour', cote: 7, position: 0.5, largeur: 0.7 },
      ],
    },
    meubles: meubles(['tapis', 2.6, 2.6, 0, { l: 2, h: 1.5, modele: 1 }], ['table_bois', 2.6, 2.5, 0], ['chaise', 2.6, 3.25, BAS], ['etagere', 2.6, 0.58, HAUT], ['lanterne', 3.1, 2.5, 0.2, { modele: 1 }]),
  },
];
