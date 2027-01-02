import { expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { MIGRATIONS, migrer } from '../../src/modele/sauvegarde';
import { avecPieces } from './outils';

/** Un seul réglage, `VERSION_DEMEURES`, ferme les parties aux étages à une page restée sur l'ancienne version. Ici, il vaut 7. */
vi.mock('../../src/jeu/contrat', async (vrai) => ({ ...(await vrai<typeof import('../../src/jeu/contrat')>()), VERSION_DEMEURES: 7 }));
const version = (e: EtatJeu): number => (JSON.parse(M.serialiser(e)) as { version: number }).version;
it('sans le réglage des maisons, rien ne change ; avec, l’ancienne page refuse et la neuve ouvre', () => {
  const e = avecPieces([3, 3, 8, 8]);
  expect(version(e)).toBe(6);
  const avec = { ...e, simulation: { demeures: { depuis: 0, soins: [], ruines: [] } } } as unknown as EtatJeu;
  expect(version(avec)).toBe(7);
  // L'ancienne page ne connaît que 6.
  expect(migrer({ version: 7 }, MIGRATIONS, 6)).toBe('Cette sauvegarde vient d’une version plus récente du jeu.');
  const r = M.deserialiser(M.serialiser(e).replace('"version":6', '"version":7'));
  expect(r.ok && r.etat).toEqual(M.deserialiser(M.serialiser(e)).ok && (M.deserialiser(M.serialiser(e)) as { etat: EtatJeu }).etat);
});
