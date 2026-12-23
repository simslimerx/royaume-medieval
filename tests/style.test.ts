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

  it('montre chaque famille de meubles sur les neuf niveaux', () => {
    const familles = listerCatalogue().sections.find((s) => s.id === 'meubles')!.groupes;
    // Les tapis et les plantes décorent : ils ne forment pas une famille qui monte.
    const montantes = familles.filter((g) => g.titre !== 'Plantes et décor');
    expect(montantes).toHaveLength(8);
    for (const g of montantes) expect([...new Set(g.entrees.map((e) => e.niveau))], g.titre).toEqual(NIVEAUX.map((n) => n.numero));
  });
});
