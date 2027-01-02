import { describe, expect, it } from 'vitest';
import { TEXTES_ZONES } from '../../src/jeu/interface/construire/textesZones';
import { prixConseille } from '../../src/simulation/rachat';

describe('racheter une parcelle', () => {
  it('au moins sa valeur, un peu plus avec les années et s’ils y sont bien', () => {
    expect(prixConseille(200, 0, 40)).toBe(200);
    expect(prixConseille(200, 3.9, 40)).toBe(230);
    expect(prixConseille(200, 2, 80)).toBe(240);
    expect(prixConseille(200, 50, 80)).toBe(280);
  });
});
it('chaque sorte de zone a sa bulle : quoi, pourquoi, comment', () => {
  for (const t of Object.values(TEXTES_ZONES)) expect(t.lignes.map((l) => l[0])).toEqual(['C’est quoi', 'Pourquoi', 'Comment']);
});
