import { describe, expect, it } from 'vitest';
import { JOURS_ANNEE, SAISONS, climatPour } from '../../src/carte';

const HEURE = 1 / 24;

describe('calendrier', () => {
  it.each([
    [0, 'printemps', 1, 1], [11.99, 'printemps', 12, 1], [12, 'ete', 1, 1], [26, 'automne', 1, 1], [38, 'hiver', 1, 1],
    [47.9, 'hiver', 10, 1], [48, 'printemps', 1, 2], [48 * 3 + 38.5, 'hiver', 1, 4],
  ] as const)('jour %f : %s, jour %i, année %i', (jour, saison, jourDeSaison, annee) => {
    expect(climatPour(jour)).toMatchObject({ saison, jourDeSaison, annee });
  });

  it('en douceur : aucun saut d’une heure à l’autre pendant trois ans', () => {
    let avant = climatPour(0);
    for (let h = 1; h <= 3 * JOURS_ANNEE * 24; h++) {
      const c = climatPour(h * HEURE);
      for (const s of SAISONS) {
        expect(Math.abs(c.poids[s] - avant.poids[s])).toBeLessThan(0.0125);
        expect(c.poids[s]).toBeGreaterThanOrEqual(0);
        expect(c.poids[s]).toBeLessThanOrEqual(1);
      }
      expect(SAISONS.reduce((n, s) => n + c.poids[s], 0)).toBeCloseTo(1, 9);
      expect(Math.abs(c.neige - avant.neige)).toBeLessThan(0.0175);
      expect(Math.abs(c.gel - avant.gel)).toBeLessThan(0.0175);
      avant = c;
    }
  });

  it('chaque saison est pure en son milieu, à égalité avec la suivante au changement', () => {
    for (const [i, milieu] of [6, 19, 32, 43].entries()) expect(climatPour(milieu).poids[SAISONS[i]!]).toBe(1);
    for (const [i, bord] of [12, 26, 38, 48].entries()) {
      const { poids } = climatPour(bord);
      expect(poids[SAISONS[i]!]).toBeCloseTo(0.5, 9);
      expect(poids[SAISONS[(i + 1) % 4]!]).toBeCloseTo(0.5, 9);
    }
  });

  it('la neige couvre le cœur de l’hiver, le gel la suit, l’été n’a ni l’un ni l’autre', () => {
    expect(climatPour(43)).toMatchObject({ neige: 1, gel: 1 });
    for (let j = 4; j < 36.9; j += 0.5) expect(climatPour(JOURS_ANNEE + j)).toMatchObject({ neige: 0, gel: 0 });
    expect(climatPour(39).neige).toBeGreaterThan(climatPour(39).gel);
    expect(climatPour(48).gel).toBeGreaterThan(climatPour(48).neige);
    expect(climatPour(48).neige).toBeGreaterThan(0);
  });

  it('la partie commence en plein printemps', () => {
    expect(climatPour(0)).toMatchObject({ neige: 0, gel: 0, poids: { printemps: 1 } });
    expect(climatPour(-3)).toEqual(climatPour(0));
    expect(climatPour(Number.NaN)).toEqual(climatPour(0));
  });
});
