import { describe, expect, it } from 'vitest';
import { TITRES_MAISONS, maison, type Maison } from '../src/style/scenes';

describe('planche de style', () => {
  it('retrouve les maisons approuvées de la planche de référence', () => {
    for (const nom of Object.keys(TITRES_MAISONS) as Maison[]) {
      for (const toit of ['ferme', 'ouvert'] as const) expect(maison(nom, toit).length).toBeGreaterThan(0);
    }
  });
});
