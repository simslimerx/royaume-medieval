import { describe, expect, it } from 'vitest';
import { listerCatalogue } from '../src/catalogue';
import { NIVEAUX } from '../src/donnees/niveaux';
import { TITRES_MAISONS, maison, type Maison } from '../src/style/scenes';

describe('planche de style', () => {
  it('retrouve les maisons approuvées de la planche de référence', () => {
    for (const nom of Object.keys(TITRES_MAISONS) as Maison[]) {
      for (const toit of ['ferme', 'ouvert'] as const) expect(maison(nom, toit).length).toBeGreaterThan(0);
    }
  });

  it('montre sur les neuf niveaux chaque famille de meubles qui va jusqu’au roi', () => {
    const familles = listerCatalogue().sections.find((s) => s.id === 'meubles')!.groupes;
    // Déduit des données : les tapis, les plantes et les réserves s'arrêtent avant.
    const montantes = familles.filter((g) => g.entrees.at(-1)!.niveau === NIVEAUX.length);
    expect(montantes.length).toBeGreaterThanOrEqual(9);
    for (const g of montantes) expect([...new Set(g.entrees.map((e) => e.niveau))], g.titre).toEqual(NIVEAUX.map((n) => n.numero));
  });
});
