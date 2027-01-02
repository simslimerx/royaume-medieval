import { expect, it } from 'vitest';
import { estConvexe } from '../../src/modele/plan';
import { contours, etatDemeure } from '../../src/rendu/terrain/maquette/demeure';

it('la demeure se creuse pièce par pièce, sans jamais revenir en arrière', () => {
  let avant = 0;
  for (let a = 0; a <= 1.0001; a += 0.01) {
    const e = etatDemeure(Math.min(1, a));
    expect(e.finies).toBeGreaterThanOrEqual(avant);
    avant = e.finies;
  }
  expect(etatDemeure(0)).toEqual({ finies: 0, creux: null, finition: 0 });
  expect(etatDemeure(1).finies).toBe(8);
  for (const c of contours(8, 0)) expect(estConvexe(c)).toBe(true);
});
