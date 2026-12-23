import { describe, expect, it } from 'vitest';
import {
  type OptionsAimant, aimanterAngle, aimanterArete, aimanterDeplacement, aimanterMeuble, aimanterPoint, aimanterSommet, angleDeTrace, creerPiece, deplacerArete, deplacerMaison, deplacerPiece,
  deplacerSommet, etatInitial, poserMeuble, tournerMaison, versMonde,
} from '../../src/modele';
import { avecPieces, cloisons, maison, monde, ok, p, verifierInvariants } from './outils';

const o = (distance = 0.3, plus: Partial<OptionsAimant> = {}): OptionsAimant => ({ aimant: true, distance, ...plus });
const libre: OptionsAimant = { aimant: false, distance: 1 };

describe('aimanter un point', () => {
  it('sur la grille de 0,5 m', () => {
    const r = aimanterPoint(etatInitial(), p(3.1, 4.42), o());
    expect(r.point).toEqual(p(3, 4.5));
    expect(r.aimants.map((a) => a.genre)).toEqual(['grille', 'grille']);
  });
  it('rien quand l’aimant est coupé, ou trop loin', () => {
    const e = avecPieces([2, 2, 6, 6]);
    expect(aimanterPoint(e, p(3.1, 4.42), libre)).toEqual({ point: p(3.1, 4.42), aimants: [] });
    expect(aimanterPoint(e, p(3.25, 9.25), o(0.1)).aimants).toEqual([]);
  });
  it('un coin l’emporte sur la grille, un mur aussi', () => {
    const e = avecPieces([2.2, 2.3, 6.2, 6.3]);
    expect(aimanterPoint(e, p(6.05, 6.1), o())).toEqual({ point: monde(e)[2], aimants: [{ genre: 'sommet', points: [monde(e)[2]] }] });
    const mur = aimanterPoint(e, p(6.35, 4.4), o());
    expect(mur.point).toEqual({ x: expect.closeTo(6.2), y: expect.closeTo(4.5) });
    expect(mur.aimants.map((a) => a.genre)).toEqual(['arete', 'grille']);
  });
  it('s’aligne sur un sommet lointain', () => {
    const e = avecPieces([2.2, 2.3, 6.2, 6.3]);
    const r = aimanterPoint(e, p(12.1, 6.35), o(0.2));
    expect(r.point.y).toBeCloseTo(6.3);
    expect(r.aimants.some((a) => a.genre === 'alignement')).toBe(true);
  });
  it('suit la grille d’une maison de biais', () => {
    const e = ok(tournerMaison(avecPieces([6, 6, 11, 10]), 'maison-1', 0.4)).etat;
    const m = maison(e);
    const r = aimanterPoint(e, versMonde(m, p(7.06, 1.4)), o(0.2, { maisonId: m.id }));
    expect(r.point).toEqual({ x: expect.closeTo(versMonde(m, p(7, 1.5)).x), y: expect.closeTo(versMonde(m, p(7, 1.5)).y) });
  });
});

describe('accoler', () => {
  it('une pièce tracée à la main contre une maison droite partage exactement son mur', () => {
    const e = avecPieces([2.2, 2.3, 6.2, 6.3]);
    const a = aimanterPoint(e, p(6.32, 2.45), o()).point;
    const b = aimanterPoint(e, p(9.1, 6.2), o()).point;
    const r = ok(creerPiece(e, a, b)).etat;
    expect(r.maisons).toHaveLength(1);
    expect(cloisons(maison(r))).toBeCloseTo(4, 9);
  });
  it('… et contre une maison de biais', () => {
    for (const angle of [0.3, -0.7, 1.2, 2.5]) {
      const e = ok(tournerMaison(avecPieces([7, 7, 12, 11]), 'maison-1', angle)).etat;
      const m = maison(e);
      const doigt = versMonde(m, p(5.15, 0.9));
      const repere = angleDeTrace(e, doigt);
      expect(repere).toBeCloseTo(m.angle);
      const a = aimanterPoint(e, doigt, o(0.3, { angle: repere })).point;
      const b = aimanterPoint(e, versMonde(m, p(7.4, 3.1)), o(0.3, { angle: repere })).point;
      const r = ok(creerPiece(e, a, b, { angle: repere })).etat;
      expect(r.maisons).toHaveLength(1);
      expect(cloisons(maison(r))).toBeCloseTo(2, 6);
      verifierInvariants(r);
    }
  });
  it('une maison glissée près d’une autre se colle mur contre mur, coins alignés', () => {
    const e = avecPieces([2, 2, 6, 6], [10.3, 3.2, 14.3, 7.2]);
    const r = aimanterDeplacement(e, { maisonId: 'maison-1' }, p(4.15, 1.05), o());
    expect(r.d).toEqual({ x: expect.closeTo(4.3), y: expect.closeTo(1.2) });
    expect(cloisons(maison(ok(deplacerMaison(e, 'maison-1', r.d)).etat))).toBeCloseTo(4);
    const glisse = aimanterDeplacement(e, { maisonId: 'maison-1' }, p(4.2, 2.45), o(0.25));
    expect(glisse.d.x).toBeCloseTo(4.3);
    expect(glisse.aimants[0]!.genre).toBe('arete');
  });
  it('une pièce détachée se recolle à sa maison', () => {
    const e = avecPieces([2, 2, 6, 6], [6, 2, 9, 6]);
    const piece = maison(e).pieces[1]!.id;
    const { d } = aimanterDeplacement(e, { maisonId: 'maison-1', pieceId: piece }, p(-3.9, 4.1), o());
    const r = ok(deplacerPiece(e, 'maison-1', piece, d)).etat;
    expect(r.maisons).toHaveLength(1);
    expect(cloisons(maison(r))).toBeGreaterThan(2.9);
  });
});

describe('coins, murs, angles', () => {
  it('un coin tiré trouve l’angle droit et les 45°', () => {
    const e = ok(deplacerSommet(avecPieces([2.2, 2.2, 6.2, 6.2]), 'maison-1', 'piece-2', 2, p(7.1, 7.3))).etat;
    const droit = aimanterSommet(e, 'maison-1', 'piece-2', 2, p(6.3, 6.1), o(0.2));
    expect(droit.point).toEqual({ x: expect.closeTo(6.2), y: expect.closeTo(6.2) });
    const biais = aimanterSommet(e, 'maison-1', 'piece-2', 2, p(7.72, 3.8), o(0.2, { pas: 100 }));
    expect(biais.point.x - 6.2).toBeCloseTo(biais.point.y - 2.2);
    expect(biais.aimants[0]!.genre).toBe('angle');
    expect(aimanterSommet(e, 'maison-1', 'piece-2', 2, p(7.72, 3.8), libre).point).toEqual(p(7.72, 3.8));
  });
  it('un coin tiré se pose sur celui de la voisine', () => {
    const e = avecPieces([2, 2, 5.8, 6], [6.2, 2, 10, 6.4]);
    const r = aimanterSommet(e, 'maison-1', 'piece-2', 2, p(6.05, 6.3), o());
    expect(r.point).toEqual({ x: expect.closeTo(6.2), y: expect.closeTo(6.4) });
  });
  it('un mur poussé s’aligne sur un coin voisin, puis sur la grille', () => {
    const e = avecPieces([2, 2, 6, 6], [8.3, 2, 12.3, 6]);
    const r = aimanterArete(e, 'maison-1', 'piece-2', 1, 2.2, o());
    expect(r.distance).toBeCloseTo(2.3);
    expect(cloisons(maison(ok(deplacerArete(e, 'maison-1', 'piece-2', 1, r.distance)).etat))).toBeCloseTo(4);
    expect(aimanterArete(e, 'maison-1', 'piece-2', 1, 0.9, o())).toMatchObject({ distance: expect.closeTo(1), aimants: [{ genre: 'grille' }] });
    expect(aimanterArete(e, 'maison-1', 'piece-2', 1, 0.9, libre).distance).toBe(0.9);
  });
  it('la rotation s’arrête sur les angles du terrain et des voisines', () => {
    let e = avecPieces([2, 2, 6, 6], [12, 12, 16, 16]);
    e = ok(tournerMaison(e, 'maison-3', 0.35)).etat;
    expect(aimanterAngle(e, 'maison-1', 0.74, { aimant: true }).delta).toBeCloseTo(Math.PI / 4);
    expect(aimanterAngle(e, 'maison-1', 0.33, { aimant: true }).delta).toBeCloseTo(0.35);
    expect(aimanterAngle(e, 'maison-1', 0.55, { aimant: true }).aimants).toEqual([]);
  });
});

describe('meuble contre un mur', () => {
  const e = avecPieces([2, 2, 7, 6]);
  const coffre = { type: 'coffre' };
  const op = { aimant: true, distance: 0.4 };
  it.each([
    ['haut', p(4, 2.6), 0, p(4, 2 + 0.135 + 0.25)],
    ['droite', p(6.5, 4), Math.PI / 2, p(7 - 0.385, 4)],
    ['bas', p(4, 5.4), Math.PI, p(4, 6 - 0.385)],
    ['gauche', p(2.7, 4), -Math.PI / 2, p(2.385, 4)],
  ])('mur du %s : dos au mur', (_n, point, angle, attendu) => {
    const r = aimanterMeuble(e, coffre, point, 1, op);
    expect(r.angle).toBeCloseTo(angle);
    expect(r.point).toEqual({ x: expect.closeTo(attendu.x), y: expect.closeTo(attendu.y) });
    const pose = ok(poserMeuble(e, { type: 'coffre', point: r.point, angle: r.angle })).etat.meubles[0]!;
    expect(pose.x + 2).toBeCloseTo(attendu.x);
  });
  it('se range dans le coin sans mordre', () => {
    const r = aimanterMeuble(e, coffre, p(2.3, 2.4), 0, op);
    expect(Math.min(r.point.x, r.point.y)).toBeGreaterThan(2.38);
  });
  it('laisse tranquilles les autres meubles, sauf demande', () => {
    expect(aimanterMeuble(e, { type: 'souche' }, p(4, 2.6), 1, op).aimants).toEqual([]);
    expect(aimanterMeuble(e, { type: 'banc' }, p(4, 2.6), 1, { ...op, contreMur: true }).angle).toBeCloseTo(0);
    expect(aimanterMeuble(e, coffre, p(4.5, 4), 1, op).angle).toBe(1);
  });
  it('dehors aussi, le long de la façade', () => {
    const r = aimanterMeuble(e, coffre, p(4, 6.6), 0, op);
    expect(r.point.y).toBeCloseTo(6 + 0.135 + 0.25);
    expect(r.angle).toBeCloseTo(0);
  });
});
