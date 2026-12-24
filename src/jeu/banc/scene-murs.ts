import { accorder } from '../../modele/pont';
import type { GenreMur, Ouverture, PlanMurs, SalleOuverte } from '../../modele/plan';
import type { EtatJeu, MeublePose } from '../contrat';
import { ETAT_ESSAI } from './scene-essai';

/** Murs tracés un à un : `murs` = [coin, coin, matériau, genre]. Les coins sont dans le repère du bâti. */
function bati(id: string, x: number, y: number, coins: [number, number][], murs: [number, number, string, GenreMur?][], plus: { angle?: number; toit?: string; sol?: string; ouvertures?: [mur: number, plus: Partial<Ouverture>][]; souvenirs?: SalleOuverte[] } = {}): PlanMurs {
  let n = 0;
  const neuf = (g: string): string => `${id}-${g}-${++n}`;
  const nu = accorder({
    id, x, y, angle: plus.angle ?? 0, graine: 7, toit: plus.toit ?? 'chaume', pieces: [], ouvertures: [], salles: [],
    coins: coins.map(([cx, cy], i) => ({ id: `${id}-c${i}`, x: cx, y: cy })), murs: murs.map(([a, b, materiau, genre], i) => ({ id: `${id}-m${i}`, a: `${id}-c${a}`, b: `${id}-c${b}`, materiau, ...(genre && { genre }) })),
    ...(plus.souvenirs && { souvenirs: plus.souvenirs }),
  }, neuf, null, plus.sol ?? 'bois');
  const ouvertures = (plus.ouvertures ?? []).map(([m, o], i): Ouverture => ({ id: `${id}-o${i}`, type: 'porte', pieceId: '', cote: 0, position: 0.5, largeur: 1, surMur: 0.5, ...o, murId: `${id}-m${m}` }));
  return { ...accorder({ ...nu, ouvertures }, neuf, nu), ...(plus.souvenirs && { souvenirs: plus.souvenirs }) };
}

const meuble = (id: string, type: string, maisonId: string, x: number, y: number): MeublePose => ({ id, type, modele: 0, graine: 5, maisonId, x, y, angle: 0 });
const PIECE = [[0, 0], [5, 0], [5, 4], [0, 4]] as [number, number][];

/** Un enclos à portillon, un muret, un bout de mur, une maison en L prolongée d'une cour ouverte, une maison rouverte. */
export function murs(x0 = 0, y0 = 0): Pick<EtatJeu, 'maisons' | 'enceintes' | 'meubles' | 'exterieurs'> {
  const enclos = bati('enclos', x0 + 1, y0 + 1, [[0, 0], [6, 0], [6, 4.5], [0, 4.5]], [[0, 1, 'bois'], [1, 2, 'bois'], [2, 3, 'bois', 'muret']], { ouvertures: [[0, { largeur: 1.2 }], [2, { style: 'portillon_lattes', largeur: 1.1 }]] });
  const muret = bati('muret', x0 + 9, y0 + 1.5, [[0, 0], [4, 0.6], [7, 0]], [[0, 1, 'pierre', 'muret'], [1, 2, 'pierre', 'muret']], { ouvertures: [[0, { style: 'portillon_lattes', largeur: 1.1 }]] });
  const bout = bati('bout', x0 + 10, y0 + 4.5, [[0, 0], [5, 0]], [[0, 1, 'brique']], { angle: 0.3, ouvertures: [[0, { type: 'fenetre', surMur: 0.3 }], [0, { libre: true, surMur: 0.72 }]] });
  const coude = bati('coude', x0 + 1.5, y0 + 9, [[0, 0], [6, 0], [6, 3], [3.2, 3], [3.2, 6], [0, 6], [9.5, 0], [9.5, 3]], [[0, 1, 'pierre'], [1, 2, 'pierre'], [2, 3, 'pierre'], [3, 4, 'pierre'], [4, 5, 'pierre'], [5, 0, 'pierre'], [1, 6, 'pierre'], [6, 7, 'pierre']], { toit: 'tuiles', ouvertures: [[2, {}], [0, { type: 'fenetre', style: 'volet_bois' }]] });
  const ouverte = bati('ouverte', x0 + 13, y0 + 11, PIECE, [[0, 1, 'colombages'], [1, 2, 'colombages'], [3, 0, 'colombages']], { souvenirs: [{ id: 'ouverte-s', sol: 'bois', contour: PIECE.map(([x, y]) => ({ x, y })) }], ouvertures: [[1, {}]] });
  // Une lanterne à son mur ; une autre, une enseigne et une torche qui n'en ont plus.
  const mural = (id: string, type: string, x: number, y: number) => ({ id, type, modele: 0, graine: 3, x: x0 + x, y: y0 + y, angle: 0 });
  const exterieurs = [mural('lan', 'lanterne_murale', 5.4, 1.17), mural('lan2', 'lanterne_murale', 8.5, 7), mural('ens', 'enseigne', 10, 7)];
  return { maisons: [coude], enceintes: [enclos, muret, bout, ouverte], meubles: [meuble('lit', 'lit_bois', 'ouverte', 1.2, 1.5), meuble('table', 'table_bois', 'ouverte', 3.4, 2.6), meuble('lampe', 'lanterne', 'coude', 1.5, 1.5), { ...meuble('torche', 'torche', '', x0 + 11.5, y0 + 8), maisonId: null, modele: 1 }], exterieurs };
}

const angles = (l: number, h: number): [number, number][] => [[0, 0], [l, 0], [l, h], [0, h]];
/** De nuit : une salle en L éclairée d'un coin, une halle et sa lanterne, une maison et sa galerie, une salle à colonnes. */
export function halles(x0 = 0, y0 = 0): Pick<EtatJeu, 'maisons' | 'enceintes' | 'meubles' | 'exterieurs'> {
  const p = 'poteaux' as const;
  const coude = bati('coude', x0 + 1.5, y0 + 1.5, [[0, 0], [7, 0], [7, 3], [3, 3], [3, 7], [0, 7]], [[0, 1, 'pierre'], [1, 2, 'pierre'], [2, 3, 'pierre'], [3, 4, 'pierre'], [4, 5, 'pierre'], [5, 0, 'pierre']], { toit: 'tuiles', ouvertures: [[2, {}]] });
  const halle = bati('halle', x0 + 12, y0 + 2.5, angles(5, 4), [[0, 1, 'bois', p], [1, 2, 'bois', p], [2, 3, 'bois', p], [3, 0, 'bois', p]], { toit: 'chaume', sol: 'terre_battue', angle: 0.2 });
  const galerie = bati('galerie', x0 + 2, y0 + 11.5, [...angles(6, 3.5), [6, 5.5], [0, 5.5]], [[0, 1, 'torchis'], [1, 2, 'torchis'], [2, 3, 'torchis'], [3, 0, 'torchis'], [2, 4, 'bois', p], [4, 5, 'bois', p], [5, 3, 'bois', p]], { sol: 'bois', ouvertures: [[2, {}]] });
  const colonnes = bati('colonnes', x0 + 12, y0 + 11.5, [[0, 0], [4, 0], [8, 0], [8, 5], [4, 5], [0, 5]], [[0, 1, 'pierre'], [1, 2, 'pierre'], [2, 3, 'pierre'], [3, 4, 'pierre'], [4, 5, 'pierre'], [5, 0, 'pierre'], [1, 4, 'pierre', p]], { toit: 'ardoise', sol: 'pierre' });
  return { maisons: [coude, halle, galerie, colonnes], enceintes: [], exterieurs: [], meubles: [meuble('l1', 'lanterne', 'coude', 6, 1.5), meuble('l2', 'lanterne', 'halle', 2.5, 2), meuble('l3', 'lanterne', 'galerie', 4.5, 4.5), meuble('l4', 'lanterne', 'colonnes', 3, 2.5)] };
}
export const ETAT_MURS: EtatJeu = { ...ETAT_ESSAI, traces: [], ...murs() };
