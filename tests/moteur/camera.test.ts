import { describe, expect, it } from 'vitest';
import { ENTIERE_MAX, PALIERS, TUILE, choisirPalier, ecranVersMonde, grilleDe, mondeVersEcran, palierEntier, zoneVisible } from '../../src/jeu/moteur/camera';

describe('conversions écran ↔ monde', () => {
  it('font un aller-retour exact, à tout zoom', () => {
    for (const echelle of [12, 37.5, 160]) {
      const c = { cx: 7.3, cy: 12.1, echelle };
      for (const p of [{ x: 0, y: 0 }, { x: 390, y: 844 }, { x: 101.5, y: 3 }]) {
        const q = mondeVersEcran(c, 390, 844, ecranVersMonde(c, 390, 844, p));
        expect(q.x).toBeCloseTo(p.x, 9);
        expect(q.y).toBeCloseTo(p.y, 9);
      }
    }
  });
  it('placent le centre de la caméra au milieu, y vers le bas', () => {
    const c = { cx: 5, cy: 6, echelle: 20 };
    expect(mondeVersEcran(c, 400, 800, { x: 5, y: 6 })).toEqual({ x: 200, y: 400 });
    expect(mondeVersEcran(c, 400, 800, { x: 6, y: 8 })).toEqual({ x: 220, y: 440 });
    expect(zoneVisible(c, 400, 800, 1)).toEqual({ x0: -6, y0: -15, x1: 16, y1: 27 });
  });
});

describe('paliers de zoom', () => {
  it('prennent une image au moins presque aussi fine que l’écran', () => {
    for (let e = 10; e < 270; e += 3) expect(choisirPalier(e)).toBeGreaterThanOrEqual(Math.min(256, e * 0.92));
  });
  it('gardent le palier en place tant qu’il convient, sans osciller', () => {
    const p = choisirPalier(40);
    expect(p).toBe(45);
    expect(choisirPalier(44, p)).toBe(p);
    expect(choisirPalier(32, p)).toBe(p);
    expect(choisirPalier(60, p)).toBe(64);
    expect(choisirPalier(20, p)).toBe(22);
  });
});

describe('découpage en cases', () => {
  const b = { x0: -1, y0: -1, x1: 9, y1: 4 };
  it('laisse entière une petite image et couvre toute une grande', () => {
    expect(grilleDe(b, 45)).toEqual({ l: 450, h: 225, colonnes: 1, lignes: 1 });
    const g = grilleDe(b, 180);
    expect([g.l, g.h]).toEqual([1800, 900]);
    expect(g.colonnes * TUILE).toBeGreaterThanOrEqual(g.l);
    expect(g.lignes * TUILE).toBeGreaterThanOrEqual(g.h);
  });
  it('trouve le plus grand palier qui tient d’un morceau', () => {
    expect(palierEntier(b, 256)).toBe(64);
    expect(palierEntier(b, 32)).toBe(32);
    expect(10 * palierEntier(b, 256)).toBeLessThanOrEqual(ENTIERE_MAX);
    expect(PALIERS).toContain(palierEntier({ x0: 0, y0: 0, x1: 500, y1: 1 }, 90));
  });
});
