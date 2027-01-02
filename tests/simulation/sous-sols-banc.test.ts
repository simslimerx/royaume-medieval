import { expect, it } from 'vitest';
import * as M from '../../src/modele';
import { hameauSouterrain } from '../../src/jeu/banc/sous-sols';
import { casesCreusees } from '../../src/simulation/trous';
import { brancher } from './joueur';

brancher();
it('le hameau des essais : deux sous-sols finis, un chantier à trois moments, et tout se relit', { timeout: 120_000 }, () => {
  const h = hameauSouterrain();
  expect([h.debut, h.moitie, h.murs].map((e) => casesCreusees(e, -1).size)).toEqual([...[h.debut, h.moitie, h.murs].map((e) => casesCreusees(e, -1).size)].sort((a, b) => a - b));
  for (const e of [h.e, h.debut, h.moitie, h.murs]) { const r = M.deserialiser(M.serialiser(e)); expect(r.ok && r.reparations).toEqual([]); if (r.ok) expect(M.serialiser(r.etat)).toBe(M.serialiser(e)); }
});
