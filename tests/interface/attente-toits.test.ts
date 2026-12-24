import { expect, it } from 'vitest';
import { AttenteToits, DELAI_ATTENTE, toitsEnAttente } from '../../src/jeu/interface/attenteToits';
import type { MoteurJeu } from '../../src/jeu/moteur';

it('rien si l’ouverture est rapide ; sinon un pouls, jusqu’à ce que le toit s’efface', () => {
  const a = new AttenteToits();
  a.suivre(['m-1'], 1000);
  expect(a.pouls(1000 + DELAI_ATTENTE)).toEqual([]);
  const forces = Array.from({ length: 30 }, (_, i) => a.pouls(1600 + i * 100)[0]!.force);
  expect(Math.min(...forces)).toBeGreaterThan(0.05);
  expect(Math.max(...forces)).toBeLessThanOrEqual(1);
  expect(Math.max(...forces) - Math.min(...forces)).toBeGreaterThan(0.6);
  a.suivre([], 5000);
  expect(a.pouls(9000)).toEqual([]);
  a.suivre(['m-1'], 9000);
  expect(a.pouls(9100)).toEqual([]);
});

it('ne bouge pas quand le joueur a demandé moins de mouvement', () => {
  const a = new AttenteToits();
  a.suivre(['m-1'], 0);
  expect(a.pouls(2000, true)).toEqual(a.pouls(2600, true));
});

it('ne casse rien si le moteur ne dit pas ce qui attend', () => {
  const lire = (toits: unknown): string[] => toitsEnAttente({ toits } as unknown as MoteurJeu);
  expect([lire(undefined), lire([]), lire(new Map<string, unknown>([['a', null], ['b', { t: 1, attente: 0 }], ['c', { t: 1, attente: 12 }]]))]).toEqual([[], [], ['c']]);
});
