import type { PlanMaison } from '../../modele/plan';
import type { Vec } from '../../rendu/contrat';
import { courbe } from '../../rendu/formes';
import { PALETTE } from '../../rendu/palette';
import { type EtatJeu, type ExterieurPose, type Marque, type MeublePose, VERSION_ETAT } from '../contrat';

/** Scène d'essai écrite à la main, avec les seuls types du contrat. */
const v = (...pts: [number, number][]): Vec[] => pts.map(([x, y]) => ({ x, y }));

const CHAUMIERE: PlanMaison = {
  id: 'chaumiere', x: 1.6, y: 13.1, angle: -0.07, toit: 'chaume', graine: 12,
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
  id: 'artisan', x: 8.6, y: 3.1, angle: 0, toit: 'tuiles', graine: 5,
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

type Pose = [type: string, x: number, y: number, angle: number, options?: Partial<MeublePose>];
const poser = (maisonId: string | null, poses: Pose[]): MeublePose[] =>
  poses.map(([type, x, y, angle, o], i) => ({ id: `${maisonId ?? 'dehors'}-${i}`, type, modele: 0, graine: i + 1, maisonId, x, y, angle, ...o }));

const MEUBLES: MeublePose[] = [
  ...poser('chaumiere', [
    ['paillasse', 0.75, 1.25, 0.05, { graine: 3 }],
    ['foyer', 2.85, 1.75, 0.2, { graine: 2 }],
    ['souche', 3.75, 2.3, 0.4, { graine: 5 }],
    ['souche', 2.1, 2.4, 1.3, { graine: 8, modele: 1 }],
    ['coffre', 4.3, 0.5, 0.03, { graine: 4 }],
    ['bougie', 4.42, 0.5, 0.4, { graine: 6 }],
    ['coffre', 6.75, 1.5, Math.PI / 2, { graine: 9, modele: 1 }],
    ['tonneau', 5.6, 2.6, 0.3, { graine: 21 }],
  ]),
  ...poser('artisan', [
    ['atre_pierre', 2.8, 0.55, 0, { graine: 3 }],
    ['tapis', 2.7, 2.35, 0, { l: 3, h: 1.9, graine: 4, teinte: PALETTE.tissuRouge }],
    ['table_bois', 2.7, 2.35, 0.03, { graine: 6 }],
    ['chaise', 2.2, 1.65, Math.PI, { graine: 1 }],
    ['chaise', 3.2, 1.67, Math.PI + 0.1, { graine: 2 }],
    ['chaise', 2.25, 3.05, 0.08, { graine: 3 }],
    ['chaise', 3.25, 3.08, -0.25, { graine: 4 }],
    ['etagere', 0.42, 3.4, -Math.PI / 2, { graine: 7 }],
    ['coffre', 4.75, 0.52, 0, { graine: 8 }],
    ['lit_bois', 6.55, 1.25, 0, { graine: 5 }],
    ['tapis', 7.85, 2.6, 0, { l: 1.3, h: 1.9, graine: 9, teinte: PALETTE.tissuBleu }],
    ['coffre', 8.7, 3.6, Math.PI / 2, { graine: 11 }],
    ['etagere', 7.4, 3.98, Math.PI, { graine: 12 }],
    ['bougie', 8.68, 3.42, 0.6, { graine: 13, modele: 1 }],
    ['table_bois', 1.85, 6.15, 0, { graine: 14, modele: 1 }],
    ['souche', 1.9, 7.1, 0.3, { graine: 15 }],
    ['etagere', 0.42, 5.85, -Math.PI / 2, { graine: 16, modele: 1 }],
    ['coffre', 1.25, 4.82, 0, { graine: 17, modele: 2 }],
    ['lanterne', 2.52, 6.12, 0.15, { graine: 18 }],
    ['baquet', 3.2, 5.2, 0, { graine: 19 }],
    ['plante_pot', 5.1, 3.95, 0, { graine: 20 }],
  ]),
  ...poser(null, [['banc', 5.2, 11.9, 0.1, { graine: 22 }]]),
];

const ext = (type: string, x: number, y: number, modele: number, graine: number, angle = 0, echelle?: number): ExterieurPose => ({ id: `${type}-${graine}`, type, modele, graine, x, y, angle, echelle });

export const ETAT_ESSAI: EtatJeu = {
  version: VERSION_ETAT,
  terrain: { largeur: 20, hauteur: 20, graine: 2 },
  maisons: [CHAUMIERE, ARTISAN],
  meubles: MEUBLES,
  exterieurs: [
    ext('chene', 3.4, 3.4, 0, 12),
    ext('chene', 16.4, 16.8, 1, 17),
    ext('chene', 1.9, 9.4, 2, 8, 0.4, 0.8),
    ext('arbre_bleu', 12.9, 17.3, 0, 4),
    ext('buisson', 6.7, 1.1, 0, 2),
    ext('buisson', 9.9, 12.9, 2, 14),
    ext('buisson', 18.6, 13.2, 1, 6),
    ext('massif_fleurs', 7.2, 8.3, 0, 5),
    ext('massif_fleurs', 15.5, 9.3, 1, 9, -0.25),
    ext('lampadaire', 6.9, 5.6, 0, 3, 0.5),
    ext('lampadaire', 10.6, 14.9, 1, 9, -0.25),
  ],
  traces: [
    { id: 'cloture', type: 'cloture_piquets', modele: 0, graine: 4, ferme: false, trace: [...courbe(v([0.6, 6.6], [0.7, 11.9], [1.6, 12.2])), ...v([4.2, 11.9])] },
    { id: 'muret', type: 'muret_pierre', modele: 0, graine: 3, ferme: false, trace: courbe(v([10.4, 1], [13.4, 0.8], [16.2, 1.5], [19.1, 1.1])) },
    { id: 'haie', type: 'haie', modele: 0, graine: 5, ferme: false, trace: courbe(v([1.6, 18.7], [4.4, 18.5], [6.6, 19], [8.9, 18.6])) },
  ],
  horloge: { heure: 15, vitesse: 0 },
};

/** Une marque de chaque style, posée sur la scène. */
export const MARQUES_ESSAI: Marque[] = [
  { style: 'selection', points: v([14.2, 3.1], [16.5, 3.1], [17.8, 4.4], [17.8, 7.5], [14.2, 7.5]), ferme: true },
  ...v([14.2, 3.1], [16.5, 3.1], [17.8, 4.4], [14.2, 7.5]).map((p): Marque => ({ style: 'poignee', points: [p] })),
  { style: 'poigneeActive', points: v([17.8, 7.5]), texte: '3,1 m' },
  { style: 'aimant', points: v([17.8, 0.4], [17.8, 11.5]) },
  { style: 'aimant', points: v([8, 7.5], [19.6, 7.5]) },
  { style: 'fantome', points: v([13.6, 9.6], [16.4, 9.6], [16.4, 12], [13.6, 12]), ferme: true, texte: '2,8 × 2,4 m' },
  { style: 'erreur', points: v([8.4, 9.6], [11.4, 9.9], [11.2, 12.1], [8.2, 11.8]), ferme: true },
  { style: 'poignee', points: v([10.4, 1], [13.4, 0.8]), texte: '4,5 m' },
];

/** Beaucoup de lumières : trente lampadaires, une guirlande de vingt mètres et un foyer ou une lanterne dans chaque pièce. */
export const ETAT_FETE: EtatJeu = {
  ...ETAT_ESSAI,
  meubles: [...MEUBLES, ...poser('chaumiere', [['lanterne', 6, 1.4, 0, { id: 'fete-1', graine: 31 }]]), ...poser('artisan', [['lanterne', 6.2, 3.2, 0, { id: 'fete-2', graine: 32 }]])],
  exterieurs: [...ETAT_ESSAI.exterieurs, ...Array.from({ length: 28 }, (_, i) => ext('lampadaire', i < 14 ? 0.7 + i * 1.42 : 0.7 + (i - 14) * 1.42, i < 14 ? 0.5 : 12.6 + 0.5 * Math.sin(i), i % 2, 200 + i, i))],
  traces: [...ETAT_ESSAI.traces, { id: 'guirlande', type: 'guirlande_lanternes', modele: 1, graine: 77, ferme: false, trace: courbe(v([0.4, 12.3], [7, 11.2], [13.5, 12.6], [19.6, 11.6])) }],
};

/** Maisons riches : or, cuivre et vernis, pour juger l'éclat des métaux la nuit. */
export const ETAT_RICHE: EtatJeu = {
  ...ETAT_ESSAI,
  maisons: [
    { ...CHAUMIERE, toit: 'cuivre', pieces: CHAUMIERE.pieces.map((p) => ({ ...p, sol: 'carreaux', mur: 'pierre_taille' })), ouvertures: CHAUMIERE.ouvertures.map((o) => ({ ...o, style: o.type === 'porte' ? 'porte_double' : 'fenetre_saillie', largeur: o.id === 'f1' ? 1.4 : o.largeur })) },
    { ...ARTISAN, toit: 'toit_dore', pieces: ARTISAN.pieces.map((p) => ({ ...p, sol: p.id === 'atelier' ? 'carreaux' : 'marbre', mur: 'marbre' })), ouvertures: ARTISAN.ouvertures.map((o) => ({ ...o, style: o.type === 'porte' ? 'porte_ferree' : o.id === 'f1' ? 'fenetre_saillie' : 'vitrail' })) },
  ],
};

const ECRITS = ['Le moulin', "Auberge de l'Âtre", 'Ferme des Tilleuls', 'Pain frais', 'Défense de nourrir les oies du seigneur après la tombée de la nuit', 'Puits', 'Marché du jeudi', 'Chez Aubin'];
const PANCARTES = ['pancarte_piquet', 'pancarte_poteaux', 'ecriteau_suspendu', 'ardoise_chevalet', 'pierre_gravee', 'plaque_bronze', 'panneau'];

/** Quarante pancartes écrites, plusieurs assez serrées pour que leurs étiquettes se gênent, et une banderole. */
export const ETAT_PANCARTES: EtatJeu = {
  ...ETAT_ESSAI,
  exterieurs: [
    ...ETAT_ESSAI.exterieurs,
    ...Array.from({ length: 40 }, (_, i): ExterieurPose => ({ ...ext(PANCARTES[i % PANCARTES.length]!, 8.3 + (i % 8) * 1.5 + 0.35 * Math.sin(i * 2), 11.6 + Math.floor(i / 8) * 1.6 + 0.3 * Math.cos(i), i % 3, 500 + i, i % 5 === 0 ? 0.25 : 0), texte: ECRITS[i % ECRITS.length] })),
    { ...ext('pancarte_poteaux', 10.5, 5, 0, 600), texte: 'Sous le toit' },
  ],
  traces: [...ETAT_ESSAI.traces, { id: 'banderole', type: 'banderole', modele: 1, graine: 5, ferme: false, trace: v([2, 11.6], [7.4, 11]), texte: 'Fête de la moisson' }],
};
