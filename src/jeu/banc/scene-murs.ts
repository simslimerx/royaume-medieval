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
export function murs(x0 = 0, y0 = 0): Pick<EtatJeu, 'maisons' | 'enceintes' | 'meubles'> {
  const enclos = bati('enclos', x0 + 1, y0 + 1, [[0, 0], [6, 0], [6, 4.5], [0, 4.5]], [[0, 1, 'bois'], [1, 2, 'bois'], [2, 3, 'bois', 'muret']], { ouvertures: [[0, { largeur: 1.2 }], [2, { style: 'portillon_lattes', largeur: 1.1 }]] });
  const muret = bati('muret', x0 + 9, y0 + 1.5, [[0, 0], [4, 0.6], [7, 0]], [[0, 1, 'pierre', 'muret'], [1, 2, 'pierre', 'muret']], { ouvertures: [[0, { style: 'portillon_lattes', largeur: 1.1 }]] });
  const bout = bati('bout', x0 + 10, y0 + 4.5, [[0, 0], [5, 0]], [[0, 1, 'brique']], { angle: 0.3, ouvertures: [[0, { type: 'fenetre', surMur: 0.3 }], [0, { libre: true, surMur: 0.72 }]] });
  const coude = bati('coude', x0 + 1.5, y0 + 9, [[0, 0], [6, 0], [6, 3], [3.2, 3], [3.2, 6], [0, 6], [9.5, 0], [9.5, 3]], [[0, 1, 'pierre'], [1, 2, 'pierre'], [2, 3, 'pierre'], [3, 4, 'pierre'], [4, 5, 'pierre'], [5, 0, 'pierre'], [1, 6, 'pierre'], [6, 7, 'pierre']], { toit: 'tuiles', ouvertures: [[2, {}], [0, { type: 'fenetre', style: 'volet_bois' }]] });
  const ouverte = bati('ouverte', x0 + 13, y0 + 11, PIECE, [[0, 1, 'colombages'], [1, 2, 'colombages'], [3, 0, 'colombages']], { souvenirs: [{ id: 'ouverte-s', sol: 'bois', contour: PIECE.map(([x, y]) => ({ x, y })) }], ouvertures: [[1, {}]] });
  return { maisons: [coude], enceintes: [enclos, muret, bout, ouverte], meubles: [meuble('lit', 'lit_bois', 'ouverte', 1.2, 1.5), meuble('table', 'table_bois', 'ouverte', 3.4, 2.6), meuble('lampe', 'lanterne', 'coude', 1.5, 1.5)] };
}
export const ETAT_MURS: EtatJeu = { ...ETAT_ESSAI, exterieurs: ETAT_ESSAI.exterieurs.slice(0, 0), traces: [], ...murs() };
