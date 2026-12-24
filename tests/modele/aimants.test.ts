import { describe, expect, it } from 'vitest';
import {
  type OptionsAimant, aimanterAngle, aimanterDeplacement, aimanterMeuble, deplacerMaison,   poserMeuble, tournerMaison } from '../../src/modele';
import { avecPieces, cloisons, maison, ok, p } from './outils';

const o = (distance = 0.3, plus: Partial<OptionsAimant> = {}): OptionsAimant => ({ aimant: true, distance, ...plus });


describe('accoler', () => {
  it('une maison glissée près d’une autre se colle mur contre mur, coins alignés', () => {
    const e = avecPieces([2, 2, 6, 6], [10.3, 3.2, 14.3, 7.2]);
    const r = aimanterDeplacement(e, { maisonId: 'maison-1' }, p(4.15, 1.05), o());
    expect(r.d).toEqual({ x: expect.closeTo(4.3), y: expect.closeTo(1.2) });
    expect(cloisons(maison(ok(deplacerMaison(e, 'maison-1', r.d)).etat))).toBeCloseTo(4);
    const glisse = aimanterDeplacement(e, { maisonId: 'maison-1' }, p(4.2, 2.45), o(0.25));
    expect(glisse.d.x).toBeCloseTo(4.3);
    expect(glisse.aimants[0]!.genre).toBe('arete');
  });
});

describe('coins, murs, angles', () => {
  it('la rotation s’arrête sur les angles du terrain et des voisines', () => {
    let e = avecPieces([2, 2, 6, 6], [12, 12, 16, 16]);
    e = ok(tournerMaison(e, maison(e, 1).id, 0.35)).etat;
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
