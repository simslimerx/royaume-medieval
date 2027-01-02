import { describe, expect, it } from 'vitest';
import { bruit2, bruitFractal, creerAlea, hacher } from '../src/rendu/alea';

describe('hasard à graine', () => {
  it('redonne la même suite pour la même graine, une autre sinon', () => {
    const suite = (g: number) => {
      const a = creerAlea(g);
      return Array.from({ length: 20 }, () => a.suivant());
    };
    expect(suite(42)).toEqual(suite(42));
    expect(suite(42)).not.toEqual(suite(43));
  });

  it('reste borné et bien réparti', () => {
    const v = Array.from({ length: 4000 }, (_, i) => hacher(i, -i, 3));
    expect(Math.min(...v)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...v)).toBeLessThan(1);
    expect(v.reduce((a, b) => a + b) / v.length).toBeCloseTo(0.5, 1);
  });

  it('respecte les bornes des entiers', () => {
    const a = creerAlea(1);
    const v = new Set(Array.from({ length: 300 }, () => a.entier(2, 5)));
    expect([...v].sort()).toEqual([2, 3, 4, 5]);
  });

  it('donne un bruit continu et sans couture', () => {
    for (let x = -3; x < 3; x += 0.37) expect(Math.abs(bruit2(x, 1.2, 5) - bruit2(x + 0.001, 1.2, 5))).toBeLessThan(0.01);
    expect(bruitFractal(0.3, 1.7, 2, 4, 5)).toBeCloseTo(bruitFractal(5.3, 6.7, 2, 4, 5), 9);
  });
});
