import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/rendu/contrat';
import { REPLANTER, ouReplanter } from '../../src/simulation/replanter';

const partout = (): boolean => true;
describe('replanter', () => {
  it('près de l’arbre coupé, et toujours au même endroit pour la même graine', () => {
    for (let g = 1; g < 60; g++) {
      const p = ouReplanter({ x: 20, y: 20 }, [], partout, g)!;
      expect(Math.hypot(p.x - 20, p.y - 20)).toBeLessThanOrEqual(REPLANTER.autour + 0.02);
      expect(ouReplanter({ x: 20, y: 20 }, [], partout, g)).toEqual(p);
    }
  });
  it('une rangée coupée ne redonne pas une rangée', () => {
    const mis: Vec[] = [];
    for (let i = 0; i < 10; i++) { const p = ouReplanter({ x: 10 + i * 4, y: 10 }, mis, partout, 100 + i); if (p) mis.push(p); }
    expect(mis.length).toBeGreaterThan(7);
    const moyenne = mis.reduce((s, p) => s + p.y, 0) / mis.length;
    expect(Math.sqrt(mis.reduce((s, p) => s + (p.y - moyenne) ** 2, 0) / mis.length)).toBeGreaterThan(0.8);
  });
  it('jamais collé à un autre arbre, ni là où ce n’est pas libre', () => {
    const tronc = { x: 21, y: 20 };
    for (let g = 1; g < 60; g++) {
      const p = ouReplanter({ x: 20, y: 20 }, [tronc], (q) => q.y > 20, g);
      if (!p) continue;
      expect(Math.hypot(p.x - 21, p.y - 20)).toBeGreaterThanOrEqual(REPLANTER.ecart);
      expect(p.y).toBeGreaterThan(20);
    }
    expect(ouReplanter({ x: 20, y: 20 }, [], () => false, 3)).toBeNull();
  });
});
