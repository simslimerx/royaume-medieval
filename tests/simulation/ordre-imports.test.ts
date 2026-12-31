import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Les règles et le modèle s'appellent l'un l'autre : aucune constante d'un autre fichier de règles ne doit se lire au chargement, sinon tout dépend de qui est importé le premier. */
describe('l’ordre des imports n’y change rien', { timeout: 60_000 }, () => {
  beforeEach(() => vi.resetModules());
  const ENTREES = {
    'les règles d’abord': () => import('../../src/simulation'),
    'le vin d’abord': () => import('../../src/simulation/vin'),
    'les rangs d’abord': () => import('../../src/simulation/treilles'),
    'la cuisine d’abord': () => import('../../src/simulation/cuisine'),
    'le modèle d’abord': () => import('../../src/modele'),
    'le plan de travail d’abord': () => import('../../src/simulation/monde'),
    'les ateliers d’abord': () => import('../../src/simulation/fours'),
    'la soif d’abord': () => import('../../src/simulation/soif'),
    'l’avoir d’abord': () => import('../../src/simulation/avoir'),
    'la richesse d’abord': () => import('../../src/simulation/richesse'),
    'le rangement d’abord': () => import('../../src/simulation/rangement'),
    'les chantiers d’abord': () => import('../../src/simulation/chantiers'),
  } as const;
  it.each(Object.keys(ENTREES) as (keyof typeof ENTREES)[])('%s', async (qui) => {
    expect(Object.keys(await ENTREES[qui]()).length).toBeGreaterThan(0);
    expect((await import('../../src/simulation')).avancer).toBeTypeOf('function');
  });
});
