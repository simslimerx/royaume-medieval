import { describe, expect, it } from 'vitest';
import { FLOTTANTS_LUMIERE } from '../../src/jeu/moteur/gl';
import { distanceAuBord, ecrireLumiere } from '../../src/jeu/moteur/lumieres-gl';
import { contient } from '../../src/jeu/moteur/placement';
import { enConvexe, sommetsEntoures, trianguler } from '../../src/jeu/moteur/triangles';
import type { Vec } from '../../src/rendu/contrat';
import { aire } from '../../src/rendu/formes';
import { lumiereFlamme } from '../../src/rendu/lumieres';

const poly = (...p: [number, number][]): Vec[] => p.map(([x, y]) => ({ x, y }));
const COUDE = poly([0, 0], [7, 0], [7, 3], [3, 3], [3, 7], [0, 7]);
const U = poly([0, 0], [6, 0], [6, 6], [4, 6], [4, 2], [2, 2], [2, 6], [0, 6]);
const CARRE = poly([-10, -10], [10, -10], [10, 10], [-10, 10]);
const TROU = poly([-2, -1], [2, -2], [3, 2], [-1, 3]);

const remplir = (tour: Vec[], trous: Vec[][] = []): Vec[][] => {
  const t = sommetsEntoures(tour, trous);
  return trianguler(t.map((q) => q.map((s) => s.p))).map((x) => x.map(([i, k]) => t[i]![k]!.p));
};

describe('surfaces de lumière', () => {
  it.each([['un L', COUDE, []], ['un L à l’envers', [...COUDE].reverse(), []], ['un U', U, []], ['un trou', CARRE, [TROU]], ['deux trous', CARRE, [TROU, TROU.map((p) => ({ x: p.x + 5.5, y: p.y - 4 }))]], ['un trou en L', CARRE, [COUDE]]] as [string, Vec[], Vec[][]][])('%s se remplit exactement, une seule fois', (_, tour, trous) => {
    const t = remplir(tour, trous);
    expect(t.reduce((s, q) => s + Math.abs(aire(q)), 0)).toBeCloseTo(Math.abs(aire(tour)) - trous.reduce((s, q) => s + Math.abs(aire(q)), 0), 6);
    for (let k = 0; k < 400; k++) {
      const p = { x: ((k * 7.317) % 20) - 10 + 0.0013, y: ((k * 3.791) % 20) - 10 + 0.0017 };
      expect(t.filter((q) => contient(q, p)).length).toBe(contient(tour, p) && !trous.some((q) => contient(q, p)) ? 1 : 0);
    }
  });
  it('reconnaît un convexe, et mesure la distance au bord même dans un coude', () => {
    expect(enConvexe(CARRE)).toBe(true);
    expect(enConvexe(COUDE)).toBe(false);
    expect(distanceAuBord(COUDE, { x: 1.5, y: 1.5 })).toBeCloseTo(1.5);
    expect(distanceAuBord(COUDE, { x: 4, y: 4 })).toBeCloseTo(-1);
  });
  it('n’éclaire jamais un trou', () => {
    const v: number[] = [];
    ecrireLumiere({ ajouter: (...q) => void v.push(...q) }, { l: lumiereFlamme(0, 0, 4), part: 1, trous: [TROU] }, 0);
    // Distance du centre au bord négative : la carte prend toujours la découpe, jamais le carré.
    for (let i = 0; i < v.length; i += FLOTTANTS_LUMIERE) expect(v[i + 13]).toBeLessThan(0);
  });
});
