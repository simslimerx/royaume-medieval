import { describe, expect, it } from 'vitest';
import { OmbreAuSol } from '../../src/jeu/moteur/ombre-au-sol';
import { utileDe } from '../../src/jeu/moteur/foule';

/** Des nombres au hasard, toujours les mêmes. */
const hasard = (graine: number) => (): number => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };

describe('Un passant à l’ombre', () => {
  it('la grille répond comme si l’on essayait chaque triangle, à toute heure', () => {
    const h = hasard(7);
    const v: number[] = [];
    for (let i = 0; i < 300; i++) { const [x, y] = [h() * 12 - 6, h() * 9 - 4]; for (let k = 0; k < 3; k++) v.push(x + h() * 1.5, y + h() * 1.5, h() * 5); }
    const o = new OmbreAuSol(v);
    let couverts = 0;
    for (const [ux, uy] of [[0, 0], [0.4, 0.6], [-1.7, 0.2], [0, -2.5], [2.1, 2.1]] as const) for (let n = 0; n < 400; n++) {
      const [px, py] = [h() * 40 - 20, h() * 40 - 20];
      let un = false;
      for (let i = 0; i < v.length && !un; i += 9) {
        const [a, b, c] = [0, 3, 6].map((k) => [v[i + k]! + ux * v[i + k + 2]! - px, v[i + k + 1]! + uy * v[i + k + 2]! - py] as const) as [readonly [number, number], readonly [number, number], readonly [number, number]];
        const d = [a[0] * b[1] - a[1] * b[0], b[0] * c[1] - b[1] * c[0], c[0] * a[1] - c[1] * a[0]];
        un = d.every((x) => x >= 0) || d.every((x) => x <= 0);
      }
      couverts += Number(un);
      expect(o.couvre(px, py, ux, uy)).toBe(un);
    }
    expect(couverts).toBeGreaterThan(100);
  });
});

describe('La place d’une attitude dans sa case', () => {
  it('serre ce qui est peint, un point de marge autour, et ne sort jamais de la case', () => {
    const image = (t: number, points: [number, number][]): number[] => { const p = new Array<number>(t * t * 4).fill(0); for (const [x, y] of points) p[(y * t + x) * 4 + 3] = 9; return p; };
    expect(utileDe(image(8, [[3, 2], [4, 5]]), 8)).toEqual({ x0: -0.5, y0: -0.75, x1: 0.5, y1: 0.75 });
    expect(utileDe(image(8, [[0, 0], [7, 7]]), 8)).toEqual({ x0: -1, y0: -1, x1: 1, y1: 1 });
    expect(utileDe(image(8, []), 8)).toEqual({ x0: 0, y0: 0, x1: 0, y1: 0 });
  });
});
