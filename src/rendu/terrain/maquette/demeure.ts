import type { PlanMaison } from '../../../modele/plan';
import type { ObjetScene, Vec } from '../../contrat';
import { centre } from '../../formes';
import { creerMaison } from '../../maison';
import { type OptionsMeuble, creerMeuble } from '../../meubles';
import { PALETTE } from '../../palette';
import { palier } from '../bruit';

/**
 * Demeure creusée dans la roche : un couloir depuis la façade, une grande salle, puis des pièces reliées par
 * des couloirs de biais. Sols, murs et meubles sont ceux des maisons du jeu.
 */

const v = (...p: [number, number][]): Vec[] => p.map(([x, y]) => ({ x, y }));
type Pose = [type: string, x: number, y: number, angle: number, options?: OptionsMeuble];

interface Etape {
  piece: PlanMaison['pieces'][number];
  portes: PlanMaison['ouvertures'];
  meubles: Pose[];
  /** D'où l'on creuse. */
  depuis: Vec;
}
const porte = (id: string, pieceId: string, cote: number, position: number, largeur = 0.95) => ({ id, type: 'porte' as const, pieceId, cote, position, largeur });
const H = Math.PI / 2;

/** Dans l'ordre où les pièces se creusent. */
const ETAPES: readonly Etape[] = [
  {
    piece: { id: 'entree', contour: v([14, 17.2], [16.2, 17.2], [16.2, 20.9], [14, 20.9]), sol: 'pierre', mur: 'pierre' },
    portes: [porte('facade', 'entree', 2, 0.5, 1.1)],
    depuis: { x: 15.1, y: 20.9 },
    meubles: [['torche', 14.38, 18.6, -H, { graine: 2, modele: 1 }], ['tonneau', 15.72, 17.75, 0, { graine: 4 }], ['tapis', 15.05, 19.3, H, { l: 2, h: 0.9, graine: 3, teinte: PALETTE.tissuRouge }]],
  },
  {
    piece: { id: 'salle', contour: v([12.2, 11.6], [17.8, 11.2], [19.4, 13], [19, 15.6], [17.2, 17.2], [13, 17.2], [11.4, 15.4], [11.2, 13]), sol: 'bois', mur: 'pierre' },
    portes: [porte('p-salle', 'entree', 0, 0.5, 1.2)],
    depuis: { x: 15.1, y: 17.2 },
    meubles: [
      ['atre_pierre', 16.5, 11.75, -0.07, { graine: 3 }], ['tapis', 15.2, 14.3, 0.04, { l: 3.6, h: 2.3, graine: 4, teinte: PALETTE.tissuBleu }], ['table_sculptee', 15.2, 14.3, 0.04, { graine: 6 }],
      ['chaise_haut_dossier', 14.5, 13.35, Math.PI, { graine: 1 }], ['chaise_haut_dossier', 15.8, 13.4, Math.PI - 0.1, { graine: 2 }], ['chaise_haut_dossier', 14.6, 15.28, 0.1, { graine: 3 }], ['chaise_haut_dossier', 15.9, 15.3, -0.15, { graine: 5 }],
      ['fauteuil', 18.2, 13.6, 1.2, { graine: 7 }], ['etagere', 18.1, 15.9, 2.28, { graine: 9 }], ['lanterne', 15.3, 14.3, 0.2, { graine: 8 }], ['plante_pot', 12.5, 16.1, 0, { graine: 5 }], ['chien', 16.7, 12.75, 0.5, { graine: 2 }],
    ],
  },
  {
    piece: { id: 'passage', contour: v([11.2, 13], [11.4, 15.4], [9, 16.2], [8.6, 14.2]), sol: 'pierre', mur: 'pierre' },
    portes: [porte('p-passage', 'salle', 6, 0.5)],
    depuis: { x: 11.3, y: 14.2 },
    meubles: [['torche', 10.2, 15.46, 2.82, { graine: 5, modele: 1 }]],
  },
  {
    piece: { id: 'cuisine', contour: v([8.6, 14.2], [9, 16.2], [8.2, 18.2], [5.8, 18.7], [3.8, 17.2], [4.1, 14.4], [6.3, 13.2]), sol: 'brique', mur: 'pierre' },
    portes: [porte('p-cuisine', 'cuisine', 0, 0.5)],
    depuis: { x: 8.8, y: 15.2 },
    meubles: [
      ['four_pain', 5.45, 14.85, -0.5, { graine: 3 }], ['table_cuisine', 6.6, 16.2, 0.1, { graine: 5 }], ['tonneau', 4.65, 16.5, 0, { graine: 7 }], ['tonneau', 5.1, 17.35, 0, { graine: 8, modele: 1 }],
      ['garde_manger', 7.05, 17.98, Math.PI - 0.2, { graine: 9 }], ['sacs_grain', 7.75, 14.35, 0.3, { graine: 4 }], ['lanterne', 6.9, 16.15, 0, { graine: 2 }],
    ],
  },
  {
    piece: { id: 'montee', contour: v([17.8, 11.2], [19.6, 9.6], [21.2, 11.4], [19.4, 13]), sol: 'pierre', mur: 'pierre' },
    portes: [porte('p-montee', 'salle', 1, 0.5)],
    depuis: { x: 18.6, y: 12.1 },
    meubles: [['torche', 20.1, 12.05, 2.4, { graine: 6, modele: 1 }]],
  },
  {
    piece: { id: 'chambre', contour: v([19.6, 9.6], [18.6, 7], [20.4, 5], [23, 5.4], [24.4, 8], [23.6, 10.6], [21.2, 11.4]), sol: 'parquet', mur: 'pierre' },
    portes: [porte('p-chambre', 'montee', 1, 0.5)],
    depuis: { x: 20.4, y: 10.5 },
    meubles: [
      ['lit_rideaux', 21.8, 6.5, 0.15, { graine: 5 }], ['tapis', 21.7, 8.7, 0.1, { l: 2.2, h: 1.5, graine: 9, teinte: PALETTE.tissuRouge }], ['commode', 23.35, 8.95, H + 0.25, { graine: 3 }], ['bougie', 23.35, 9.0, 0, { graine: 13, modele: 1 }],
      ['coffre', 19.65, 7.0, -0.85, { graine: 4 }], ['chandelier', 20.6, 7.0, 0, { graine: 6 }],
    ],
  },
  {
    piece: { id: 'degre', contour: v([13.4, 11.5143], [12.6, 8.9], [14.4, 8.6], [15.2, 11.3857]), sol: 'pierre', mur: 'pierre' },
    portes: [porte('p-degre', 'degre', 3, 0.5)],
    depuis: { x: 14.3, y: 11.45 },
    meubles: [['torche', 14.52, 10, 1.3, { graine: 7, modele: 1 }]],
  },
  {
    piece: { id: 'cabinet', contour: v([12.6, 8.9], [10.4, 8], [10.2, 5.2], [13.4, 4], [16, 5.3], [15.8, 7.6], [14.4, 8.6]), sol: 'damier', mur: 'pierre' },
    portes: [porte('p-cabinet', 'degre', 1, 0.5)],
    depuis: { x: 13.5, y: 8.75 },
    meubles: [
      ['tapis', 13.1, 6.4, 0, { l: 2.8, h: 1.8, graine: 2, teinte: PALETTE.tissuVert }], ['bureau_casiers', 13.1, 6.2, 0.05, { graine: 3 }], ['fauteuil', 13.1, 7.15, 0, { graine: 4 }],
      ['etagere', 11.55, 5.08, -0.36, { graine: 5 }], ['etagere', 14.9, 5.12, 0.46, { graine: 6, modele: 1 }], ['coffre_serrure', 10.85, 6.7, -H - 0.07, { graine: 7 }], ['candelabre', 15.1, 6.9, 0, { graine: 8 }],
    ],
  },
];

export const FACADE: Vec = { x: 15.1, y: 20.9 };
/** Part de l'avancement consacrée à la façade seule, avant la première pièce. */
const DEBUT = 0.03;

export interface EtatDemeure {
  /** Pièces finies. */
  finies: number;
  /** Creusement de la pièce suivante, 0..1 ; null s'il n'y en a plus. */
  creux: Vec[] | null;
  /** Apparition des murs, du sol et des meubles de cette pièce, 0..1. */
  finition: number;
}

export function etatDemeure(avancement: number): EtatDemeure {
  const t = Math.max(0, (avancement - DEBUT) / (0.99 - DEBUT)) * ETAPES.length;
  const finies = Math.min(ETAPES.length, Math.floor(t));
  const e = ETAPES[finies];
  if (!e || t <= 0) return { finies, creux: null, finition: 0 };
  const u = t - finies;
  const c = palier(0, 0.62, u);
  // On creuse depuis la porte : les coins proches arrivent les premiers.
  const loin = Math.max(...e.piece.contour.map((p) => Math.hypot(p.x - e.depuis.x, p.y - e.depuis.y)));
  const creux = e.piece.contour.map((p) => {
    const d = Math.hypot(p.x - e.depuis.x, p.y - e.depuis.y) || 1;
    const k = Math.min(1, (c * loin * 1.02) / d);
    return { x: e.depuis.x + (p.x - e.depuis.x) * k, y: e.depuis.y + (p.y - e.depuis.y) * k };
  });
  return { finies, creux: c > 0.02 ? creux : null, finition: palier(0.62, 0.98, u) };
}

/** Les `n` premières pièces, finies et meublées, sans toit : c'est la roche qui en tient lieu. */
export function pieces(n: number): ObjetScene[] {
  if (!n) return [];
  const faites = ETAPES.slice(0, n);
  const plan: PlanMaison = { id: 'demeure', x: 0, y: 0, angle: 0, toit: 'ardoise', graine: 31, pieces: faites.map((e) => e.piece), ouvertures: faites.flatMap((e) => e.portes) };
  return creerMaison(plan, {
    opaciteToit: 0,
    piecesEclairees: faites.map((e) => e.piece.id),
    meubles: Object.fromEntries(faites.map((e) => [e.piece.id, e.meubles.flatMap(([type, x, y, a, o]) => creerMeuble(type, x, y, a, o))])),
  });
}

/** Contours des pièces, grossis de `marge` depuis leur centre. */
export const contours = (n: number, marge: number): Vec[][] =>
  ETAPES.slice(0, n).map((e) => {
    const c = centre(e.piece.contour);
    return e.piece.contour.map((p) => {
      const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
      return { x: p.x + ((p.x - c.x) / d) * marge, y: p.y + ((p.y - c.y) / d) * marge };
    });
  });

/** Éclats de roche tombés dans la pièce que l'on creuse. */
export const eclats = (creux: readonly Vec[]): Vec[] => {
  const c = centre([...creux]);
  return creux.flatMap((p, i) => [0.5, 0.74].map((k, j) => ({ x: c.x + (p.x - c.x) * k + (i % 2 ? 0.2 : -0.15), y: c.y + (p.y - c.y) * k + (j ? 0.15 : -0.1) })));
};
