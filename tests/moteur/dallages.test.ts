import { describe, expect, it } from 'vitest';
import { type Dallage, COTE_DALLE } from '../../src/jeu/contrat';
import { aplatsDe, cleIlots, ilotsDe, ilotsSous } from '../../src/jeu/moteur/dallages';
import { Pavage } from '../../src/jeu/moteur/pavage';
import { ETAPES } from '../../src/jeu/moteur/etapes';
import { ETAT_MURS } from '../../src/jeu/banc/scene-murs';
import { mursLibres } from '../../src/jeu/moteur/loin';
import type { Image } from '../../src/jeu/moteur/gl';

const sol = (nom: string, ...rects: [x: number, y: number, l: number, h: number][]): Dallage => ({
  id: nom, sol: nom, graine: 3,
  cases: { largeur: 200, hauteur: 200, lignes: Array.from({ length: 200 }, (_, y) => rects.filter((r) => y >= r[1] && y < r[1] + r[3]).sort((a, b) => a[0] - b[0]).flatMap((r) => [r[0], r[0] + r[2]])) },
});
const metres = (x: number, y: number, c = 1) => ({ x0: x * COTE_DALLE, y0: y * COTE_DALLE, x1: (x + c) * COTE_DALLE, y1: (y + c) * COTE_DALLE });

describe('sols peints dehors', () => {
  it('ce qui se touche, même par un coin et même d’un autre sol, forme un seul îlot', () => {
    const l = ilotsDe([sol('paves', [10, 10, 40, 4], [100, 100, 3, 3]), sol('terre_battue', [50, 14, 4, 30])]);
    expect(l).toHaveLength(2);
    expect(l[0]!.dallages.map((d) => d.sol)).toEqual(['paves', 'terre_battue']);
    expect(l[1]!.dallages[0]!.cases.lignes[100]).toEqual([100, 103]);
  });
  it('un anneau n’est qu’un îlot, et son trou n’en touche aucun', () => {
    const l = [sol('paves', [20, 20, 40, 2], [20, 22, 2, 36], [58, 22, 2, 36], [20, 58, 40, 2])];
    expect(ilotsDe(l)).toHaveLength(1);
    expect(ilotsSous(l, metres(35, 35, 5))).toHaveLength(0);
    expect(ilotsSous(l, metres(21, 35, 5))).toHaveLength(1);
  });
  it('un coup de pinceau ne change que la clé de son îlot', () => {
    const [a, b] = [ilotsDe([sol('paves', [10, 10, 40, 4], [100, 100, 3, 3])]), ilotsDe([sol('paves', [10, 10, 41, 4], [100, 100, 3, 3])])];
    expect(b[0]!.cle).not.toBe(a[0]!.cle);
    expect(b[1]!.cle).toBe(a[1]!.cle);
    expect(cleIlots([])).toBe('');
  });
  it('vu de loin, il tient en peu de rectangles, qui le couvrent exactement', () => {
    const a = aplatsDe([sol('paves', [10, 10, 40, 4], [20, 14, 4, 30])]);
    expect(a).toHaveLength(2);
    expect(a.reduce((s, { r }) => s + (r.x1 - r.x0) * (r.y1 - r.y0), 0)).toBeCloseTo((160 + 120) * COTE_DALLE ** 2);
  });
  it('les murs libres se voient de loin ; ceux d’une maison fermée, non', () => {
    expect(mursLibres({ maisons: [], enceintes: ETAT_MURS.enceintes }).length).toBeGreaterThan(6);
    // La maison en L n'y met que les deux murs de sa cour.
    expect(mursLibres({ maisons: ETAT_MURS.maisons, enceintes: [] })).toHaveLength(2);
  });
  it('la tuile d’avant reste montrée tant que la nouvelle n’est pas peinte', () => {
    const images = new Map<string, Image>();
    const voulues: string[] = [];
    const p = new Pavage(100, 'x', { lire: (c) => images.get(c), voir: (c) => images.get(c), vouloir: (c) => { voulues.push(c); } });
    const couvrir = () => p.couvrir('sol', { x0: 1, y0: 1, x1: 7, y1: 7 }, 32, ETAPES[0]!, 1, () => false);
    const nue = p.cle('sol', 32, 0, 0, ETAPES[0]!.cle);
    images.set(nue, { no: 1 } as Image);
    expect(couvrir().inexactes).toBe(0);
    p.poserDallages([sol('paves', [4, 4, 6, 6])]);
    voulues.length = 0;
    const r = couvrir();
    expect(r).toMatchObject({ inexactes: 1, manquent: [] });
    expect(r.poses[0]!.image).toMatchObject({ no: 1 });
    expect(p.niveauUni('sol', { x0: 1, y0: 1, x1: 7, y1: 7 }, 32, 32, ETAPES[0]!, () => false)).toBe(32);
    expect(voulues[0]).toBe(p.cle('sol', 32, 0, 0, ETAPES[0]!.cle));
    images.set(voulues[0]!, { no: 2 } as Image);
    expect(couvrir()).toMatchObject({ inexactes: 0, poses: [{ image: { no: 2 } }] });
    // Gommé : la tuile nue, encore en mémoire, revient tout de suite.
    p.poserDallages([]);
    expect(couvrir()).toMatchObject({ inexactes: 0, poses: [{ image: { no: 1 } }] });
  });
});
