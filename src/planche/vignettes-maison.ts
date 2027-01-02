import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { FENETRES, PORTES } from '../donnees/ouvertures';
import type { Ouverture, PlanMaison } from '../modele/plan';
import type { ObjetScene, Vec } from '../rendu/contrat';
import { creerMaison } from '../rendu/maison';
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
const poser = (poses: Pose[]): ObjetScene[] => poses.flatMap(([type, x, y, angle, o]) => creerMeuble(type, x, y, angle, o));

/** Les sources de lumière font la clarté : un foyer et une bougie ; personne ne veille dans la réserve. */
const MEUBLES_CHAUMIERE: Record<string, ObjetScene[]> = {
  salle: poser([
    ['paillasse', 0.75, 1.25, 0.05, { graine: 3 }],
    ['foyer', 2.85, 1.75, 0.2, { graine: 2 }],
    ['souche', 3.75, 2.3, 0.4, { graine: 5 }],
    ['souche', 2.1, 2.4, 1.3, { graine: 8, modele: 1 }],
    ['coffre', 4.3, 0.5, 0.03, { graine: 4 }],
    ['bougie', 4.42, 0.5, 0.4, { graine: 6 }],
  ]),
  reserve: poser([
    ['coffre', 6.75, 1.5, Math.PI / 2, { graine: 9, modele: 1 }],
  ]),
};

/** Un âtre pour la salle, une lanterne pour l'atelier, une seule bougie pour la chambre. */
const MEUBLES_ARTISAN: Record<string, ObjetScene[]> = {
  salle: poser([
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
  chambre: poser([
    ['lit_bois', 6.55, 1.25, 0, { graine: 5 }],
    ['tapis', 7.85, 2.6, 0, { l: 1.3, h: 1.9, graine: 9, teinte: PALETTE.tissuBleu }],
    ['coffre', 8.7, 3.6, Math.PI / 2, { graine: 11 }],
    ['etagere', 7.4, 3.98, Math.PI, { graine: 12 }],
    ['bougie', 8.68, 3.42, 0.6, { graine: 13, modele: 1 }],
  ]),
  atelier: poser([
    ['table_bois', 1.85, 6.15, 0, { graine: 14, modele: 1 }],
    ['souche', 1.9, 7.1, 0.3, { graine: 15 }],
    ['etagere', 0.42, 5.85, -Math.PI / 2, { graine: 16, modele: 1 }],
    ['coffre', 1.25, 4.82, 0, { graine: 17, modele: 2 }],
    ['lanterne', 2.52, 6.12, 0.15, { graine: 18 }],
  ]),
};

const chaumiere = (opaciteToit: number): ObjetScene[] => creerMaison(CHAUMIERE, { opaciteToit, piecesEclairees: ['salle'], meubles: MEUBLES_CHAUMIERE });
const artisan = (opaciteToit: number): ObjetScene[] =>
  creerMaison(ARTISAN, { opaciteToit, piecesEclairees: ['salle', 'chambre', 'atelier'], meubles: MEUBLES_ARTISAN, cheminees: [{ x: 2.8, y: 0.75, fume: true }] });

/** Identifiants d'une famille, du plus modeste au plus riche. */
const parNiveau = <T extends { id: string; niveau: number }>(liste: Readonly<Record<string, T>>): T[] => Object.values(liste).sort((a, b) => a.niveau - b.niveau);
const lampe = (x: number, y: number, graine: number): ObjetScene[] => creerMeuble('lanterne', x, y, 0.2, { graine });

/** La même petite maison en L sous chacun des toits. */
const echantillonsToits = (): ObjetScene[] =>
  parNiveau(TOITS).flatMap((toit, i) =>
    creerMaison({
      id: `toit-${toit.id}`, x: 0.65 + (i % 5) * 4.5, y: 0.6 + Math.floor(i / 5) * 5, angle: 0, toit: toit.id, graine: 21 + i,
      pieces: [
        { id: 'salle', contour: v([0, 0], [3.4, 0], [3.4, 2.5], [0, 2.5]), sol: 'bois', mur: 'pierre' },
        { id: 'aile', contour: v([0, 2.5], [2, 2.5], [2, 3.8], [0, 3.8]), sol: 'bois', mur: 'pierre' },
      ],
      ouvertures: [
        { id: 'p', type: 'porte', pieceId: 'salle', cote: 2, position: 0.2, largeur: 0.85 },
        { id: 'f', type: 'fenetre', pieceId: 'aile', cote: 2, position: 0.5, largeur: 0.8 },
      ],
    }, { piecesEclairees: ['aile'], meubles: { aile: creerMeuble('atre_pierre', 1, 3.1, 0, { graine: 3 }) } }));

/** Une salle de 4 m par sol, celle du parquet avec un pan coupé. */
const echantillonsSols = (): ObjetScene[] =>
  parNiveau(SOLS).flatMap((sol, i) => {
    const coupe = sol.id === 'parquet';
    return creerMaison({
      id: `sol-${sol.id}`, x: 0.4 + (i % 5) * 4.5, y: 0.4 + Math.floor(i / 5) * 4.7, angle: 0, toit: 'chaume', graine: 31 + i,
      pieces: [{ id: 's', contour: coupe ? v([0, 0], [2.6, 0], [4, 1.4], [4, 4], [0, 4]) : v([0, 0], [4, 0], [4, 4], [0, 4]), sol: sol.id, mur: 'bois' }],
      ouvertures: [{ id: 'p', type: 'porte', pieceId: 's', cote: coupe ? 3 : 2, position: 0.5, largeur: 0.9 }],
    }, { opaciteToit: 0, piecesEclairees: ['s'], meubles: { s: lampe(0.5, 0.5, i + 2) } });
  });

/** Un angle de maison par mur : pan coupé, fenêtres, portes et cloison. */
const echantillonsMurs = (): ObjetScene[] =>
  parNiveau(MURS).flatMap((mur, i) =>
    creerMaison({
      id: `mur-${mur.id}`, x: 0.8 + (i % 4) * 5.6 + (i > 3 ? 2.8 : 0), y: 0.6 + Math.floor(i / 4) * 6.5, angle: 0, toit: 'chaume', graine: 41 + i,
      pieces: [
        { id: 's', contour: v([0, 0], [3.2, 0], [4.4, 1.2], [4.4, 3.4], [0, 3.4]), sol: 'pierre', mur: mur.id },
        { id: 'r', contour: v([0, 3.4], [4.4, 3.4], [4.4, 5], [0, 5]), sol: 'pierre', mur: mur.id },
      ],
      ouvertures: [
        { id: 'f', type: 'fenetre', pieceId: 's', cote: 0, position: 0.55, largeur: 0.85 },
        { id: 'g', type: 'fenetre', pieceId: 's', cote: 4, position: 0.5, largeur: 0.8 },
        { id: 'c', type: 'porte', pieceId: 's', cote: 3, position: 0.5, largeur: 0.85 },
        { id: 'p', type: 'porte', pieceId: 'r', cote: 2, position: 0.5, largeur: 1 },
      ],
    }, { opaciteToit: 0, piecesEclairees: ['s'], meubles: { s: lampe(3.6, 2.7, i + 2) } }));

/** Un bout de maison par modèle, dans le mur qui va avec son niveau, et une lanterne derrière. */
const echantillonsOuvertures = (): ObjetScene[] =>
  ([[parNiveau(PORTES), 4.5, 3.4, 0.4], [parNiveau(FENETRES), 3.75, 3, 5.1]] as const).flatMap(([modeles, pas, large, y]) =>
    modeles.flatMap((s, i) => {
      const mur = parNiveau(MURS).filter((m) => m.niveau <= s.niveau && m.id !== 'bois').pop()!;
      const ouverture: Ouverture = { id: 'o', type: s.type, pieceId: 's', cote: 2, position: 0.5, largeur: s.largeur, style: s.id };
      return creerMaison({
        id: s.id, x: 0.7 + i * pas, y, angle: 0, toit: 'chaume', graine: 61 + i,
        pieces: [{ id: 's', contour: v([0, 0], [large, 0], [large, 2.5], [0, 2.5]), sol: 'bois', mur: mur.id }],
        ouvertures: [ouverture],
      }, { opaciteToit: 0, piecesEclairees: ['s'], meubles: { s: [...lampe(large / 2 - 0.4, 0.6, i + 2), ...lampe(large / 2 + 0.4, 0.6, i + 5)] } });
    }));

export const vignettes: Vignette[] = [
  { titre: 'Chaumière : le toit', largeurM: 9, hauteurM: 7, construire: () => chaumiere(1) },
  { titre: "Chaumière : l'intérieur", largeurM: 9, hauteurM: 7, construire: () => chaumiere(0) },
  {
    titre: "Maison d'artisan : le toit", largeurM: 10.9, hauteurM: 10.2,
    construire: () => artisan(1),
  },
  { titre: "Maison d'artisan : l'intérieur", largeurM: 10.9, hauteurM: 10.2, construire: () => artisan(0) },
  { titre: "Toits, du chaume à l'or", largeurM: 22.6, hauteurM: 9.9, construire: echantillonsToits },
  { titre: 'Sols, de la terre battue à la mosaïque', largeurM: 22.8, hauteurM: 0.1 + 4.7 * Math.ceil(Object.keys(SOLS).length / 5), construire: echantillonsSols },
  { titre: 'Murs, du torchis au marbre', largeurM: 22.6, hauteurM: 13, construire: echantillonsMurs },
  { titre: 'Portes et fenêtres, de la planche au vitrail', largeurM: 22.6, hauteurM: 9.6, construire: echantillonsOuvertures },
];
