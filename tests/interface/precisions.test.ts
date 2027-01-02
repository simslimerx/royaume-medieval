import { expect, it } from 'vitest';
import { PRECISION } from '../../src/jeu/interface/royaume/gens';
import { BOUQUETS, TRAVAUX_A_CONFIER } from '../../src/simulation';

it('sous chaque travail, une ligne au plus : assez courte pour un petit téléphone', () => {
  const connus = new Set<string>([...BOUQUETS.map((b) => b.id), ...TRAVAUX_A_CONFIER]);
  for (const [cle, dit] of Object.entries(PRECISION)) { expect(connus.has(cle), cle).toBe(true); expect(dit.length, dit).toBeLessThanOrEqual(38); }
});
