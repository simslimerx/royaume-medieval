import type { PlanMaison } from '../modele/plan';
import type { ObjetScene, Vec } from '../rendu/contrat';
import { creerMaison, meublerMaison } from '../rendu/maison';
import { type OptionsMeuble, creerMeuble } from '../rendu/meubles';
import { PALETTE } from '../rendu/palette';
import type { Vignette } from './vignette';

/** Deux maisons témoins, chacune avec puis sans son toit. */
const v = (...pts: [number, number][]): Vec[] => pts.map(([x, y]) => ({ x, y }));

const CHAUMIERE: PlanMaison = {
  id: 'chaumiere', x: 0.85, y: 1.45, angle: -0.07, toit: 'chaume', graine: 12,
  pieces: [
    { id: 'salle', contour: v([0, 0], [5, 0], [5, 3.7], [0, 3.7]), sol: 'terre_battue', mur: 'bois' },
    { id: 'reserve', contour: v([5, 0.9], [7.2, 0.9], [7.2, 3.1], [5, 3.1]), sol: 'terre_battue', mur: 'bois' },
  ],
  ouvertures: [
    { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.36, largeur: 0.95 },
    { id: 'passage', type: 'porte', pieceId: 'reserve', cote: 3, position: 0.35, largeur: 0.8 },
    { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.62, largeur: 0.7 },
    { id: 'f2', type: 'fenetre', pieceId: 'salle', cote: 3, position: 0.45, largeur: 0.6 },
    { id: 'f3', type: 'fenetre', pieceId: 'reserve', cote: 1, position: 0.5, largeur: 0.5 },
  ],
};

const ARTISAN: PlanMaison = {
  id: 'artisan', x: 0.85, y: 0.9, angle: 0, toit: 'tuiles', graine: 5,
  pieces: [
    { id: 'salle', contour: v([0, 0], [5.6, 0], [5.6, 4.4], [0, 4.4]), sol: 'bois', mur: 'pierre' },
    { id: 'chambre', contour: v([5.6, 0], [7.9, 0], [9.2, 1.3], [9.2, 4.4], [5.6, 4.4]), sol: 'bois', mur: 'pierre' },
    { id: 'atelier', contour: v([0, 4.4], [3.9, 4.4], [3.9, 7], [2.8, 8.1], [1.1, 8.1], [0, 7]), sol: 'pierre', mur: 'pierre' },
  ],
  ouvertures: [
    { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.14, largeur: 1 },
    { id: 'p-chambre', type: 'porte', pieceId: 'chambre', cote: 4, position: 0.3, largeur: 0.9 },
    { id: 'p-atelier', type: 'porte', pieceId: 'atelier', cote: 0, position: 0.72, largeur: 0.95 },
    { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.17, largeur: 0.9 },
    { id: 'f2', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.84, largeur: 0.9 },
    { id: 'f3', type: 'fenetre', pieceId: 'salle', cote: 3, position: 0.5, largeur: 1 },
    { id: 'f4', type: 'fenetre', pieceId: 'chambre', cote: 1, position: 0.5, largeur: 0.9 },
    { id: 'f5', type: 'fenetre', pieceId: 'chambre', cote: 2, position: 0.6, largeur: 0.9 },
    { id: 'f6', type: 'fenetre', pieceId: 'atelier', cote: 3, position: 0.5, largeur: 1 },
    { id: 'f7', type: 'fenetre', pieceId: 'atelier', cote: 1, position: 0.55, largeur: 0.9 },
  ],
};

type Pose = [type: string, x: number, y: number, angle: number, options?: OptionsMeuble];
const meubler = (plan: PlanMaison, pieceId: string, poses: Pose[]): ObjetScene[] =>
  meublerMaison(plan, pieceId, poses.flatMap(([type, x, y, angle, o]) => creerMeuble(type, x, y, angle, o)));

const interieurChaumiere = (): ObjetScene[] => [
  ...creerMaison(CHAUMIERE, { opaciteToit: 0, piecesEclairees: ['salle'] }),
  ...meubler(CHAUMIERE, 'salle', [
    ['paillasse', 0.75, 1.25, 0.05, { graine: 3 }],
    ['foyer', 2.85, 1.75, 0.2, { graine: 2 }],
    ['souche', 3.75, 2.3, 0.4, { graine: 5 }],
    ['souche', 2.1, 2.4, 1.3, { graine: 8, modele: 1 }],
    ['coffre', 4.3, 0.5, 0.03, { graine: 4 }],
  ]),
  ...meubler(CHAUMIERE, 'reserve', [['coffre', 6.75, 1.5, Math.PI / 2, { graine: 9, modele: 1 }]]),
];

const interieurArtisan = (): ObjetScene[] => [
  ...creerMaison(ARTISAN, { opaciteToit: 0, piecesEclairees: ['salle', 'atelier'] }),
  ...meubler(ARTISAN, 'salle', [
    ['atre_pierre', 2.8, 0.55, 0, { graine: 3 }],
    ['tapis', 2.7, 2.35, 0, { l: 3, h: 1.9, graine: 4, teinte: PALETTE.tissuRouge }],
    ['table_bois', 2.7, 2.35, 0.03, { graine: 6 }],
    ['chaise', 2.2, 1.65, Math.PI, { graine: 1 }],
    ['chaise', 3.2, 1.67, Math.PI + 0.1, { graine: 2 }],
    ['chaise', 2.25, 3.05, 0.08, { graine: 3 }],
    ['chaise', 3.25, 3.08, -0.25, { graine: 4 }],
    ['etagere', 0.42, 3.4, -Math.PI / 2, { graine: 7 }],
    ['coffre', 4.75, 0.52, 0, { graine: 8 }],
  ]),
  ...meubler(ARTISAN, 'chambre', [
    ['lit_bois', 6.55, 1.25, 0, { graine: 5 }],
    ['tapis', 7.85, 2.6, 0, { l: 1.3, h: 1.9, graine: 9, teinte: PALETTE.tissuBleu }],
    ['coffre', 8.7, 3.6, Math.PI / 2, { graine: 11 }],
    ['etagere', 7.4, 3.98, Math.PI, { graine: 12 }],
  ]),
  ...meubler(ARTISAN, 'atelier', [
    ['table_bois', 1.85, 6.15, 0, { graine: 14, modele: 1 }],
    ['souche', 1.9, 7.1, 0.3, { graine: 15 }],
    ['etagere', 0.42, 5.85, -Math.PI / 2, { graine: 16, modele: 1 }],
    ['coffre', 1.25, 4.82, 0, { graine: 17, modele: 2 }],
  ]),
];

export const vignettes: Vignette[] = [
  { titre: 'Chaumière : le toit', largeurM: 9, hauteurM: 7, construire: () => creerMaison(CHAUMIERE, { piecesEclairees: ['salle'] }) },
  { titre: "Chaumière : l'intérieur", largeurM: 9, hauteurM: 7, construire: interieurChaumiere },
  {
    titre: "Maison d'artisan : le toit", largeurM: 10.9, hauteurM: 10.2,
    construire: () => creerMaison(ARTISAN, { piecesEclairees: ['salle', 'atelier'], cheminees: [{ x: 2.8, y: 0.75, fume: true }] }),
  },
  { titre: "Maison d'artisan : l'intérieur", largeurM: 10.9, hauteurM: 10.2, construire: interieurArtisan },
];
