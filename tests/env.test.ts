import { describe, expect, it } from 'vitest';
import { envPourHeure } from '../src/rendu/env';
import { lireCouleur } from '../src/rendu/palette';

const longueur = (h: number) => {
  const { dx, dy } = envPourHeure(h).ombre;
  return Math.hypot(dx, dy);
};

describe('envPourHeure', () => {
  it('reste continu et borné sur 24 h, minuit compris', () => {
    const pas = 1 / 60;
    for (let h = 0; h < 24; h += pas) {
      const a = envPourHeure(h);
      const b = envPourHeure(h + pas);
      expect(a.nuit).toBeGreaterThanOrEqual(0);
      expect(a.nuit).toBeLessThanOrEqual(1);
      expect(a.ombre.force).toBeGreaterThanOrEqual(0);
      expect(a.ombre.force).toBeLessThanOrEqual(1);
      expect(Math.abs(a.nuit - b.nuit)).toBeLessThan(0.03);
      expect(Math.abs(a.ombre.dx - b.ombre.dx)).toBeLessThan(0.04);
      expect(Math.abs(a.ombre.dy - b.ombre.dy)).toBeLessThan(0.04);
      expect(Math.abs(a.ombre.force - b.ombre.force)).toBeLessThan(0.03);
      const ca = lireCouleur(a.ambiance);
      lireCouleur(b.ambiance).forEach((v, i) => expect(Math.abs(v - ca[i]!)).toBeLessThanOrEqual(4));
    }
  });

  it('a des ombres longues matin et soir, courtes à midi, qui changent de côté', () => {
    expect(longueur(8)).toBeGreaterThan(longueur(13));
    expect(longueur(18)).toBeGreaterThan(longueur(13));
    expect(envPourHeure(8).ombre.dx).toBeLessThan(0);
    expect(envPourHeure(17).ombre.dx).toBeGreaterThan(0);
  });

  it('est blanc et sans nuit à midi, sombre et bleu à minuit', () => {
    expect(envPourHeure(12).nuit).toBe(0);
    expect(lireCouleur(envPourHeure(12).ambiance)).toEqual([255, 255, 255]);
    const [r, , b] = lireCouleur(envPourHeure(0).ambiance);
    expect(envPourHeure(0).nuit).toBe(1);
    expect(b).toBeGreaterThan(r);
  });
});
