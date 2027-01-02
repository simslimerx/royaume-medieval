import { describe, expect, it } from 'vitest';
import { type Piece, segmentsMur } from '../src/modele/plan';
import { hacher } from '../src/rendu/alea';
import type { Vec } from '../src/rendu/contrat';
import { aire, boite, polygoneRegulier } from '../src/rendu/formes';
import { calculerToit, pansDePolygone } from '../src/rendu/maison/geometrie-toit';

const piece = (id: string, pts: [number, number][]): Piece => ({ id, sol: 'bois', mur: 'bois', contour: pts.map(([x, y]) => ({ x, y })) });
const toit = (pieces: Piece[], forme?: 'croupe' | 'pignons') => calculerToit(pieces, segmentsMur({ pieces }), 0.4, forme);
const total = (polys: Vec[][]): number => polys.reduce((s, p) => s + Math.abs(aire(p)), 0);
const contient = (p: readonly Vec[], v: Vec): boolean => {
  const s = Math.sign(aire(p));
  return p.every((a, i) => {
    const b = p[(i + 1) % p.length]!;
    return ((b.x - a.x) * (v.y - a.y) - (b.y - a.y) * (v.x - a.x)) * s >= -1e-6;
  });
};

const L: Piece[] = [
  piece('salle', [[0, 0], [5.6, 0], [5.6, 4.4], [0, 4.4]]),
  piece('chambre', [[5.6, 0], [8, 0], [9.2, 1.2], [9.2, 4.4], [5.6, 4.4]]),
  piece('aile', [[0, 4.4], [3.8, 4.4], [3.8, 7.1], [2.7, 8.2], [1.1, 8.2], [0, 7.1]]),
];

describe('toit d’une pièce', () => {
  it('rectangle : quatre pans et un faîtage central', () => {
    const t = toit([piece('a', [[0, 0], [6, 0], [6, 3], [0, 3]])]);
    expect(t.pans).toHaveLength(4);
    const f = t.lignes.filter((l) => l.type === 'faitage');
    expect(f).toHaveLength(1);
    expect(Math.abs(f[0]!.b.x - f[0]!.a.x)).toBeCloseTo(3);
    expect(f[0]!.a.y).toBeCloseTo(1.5);
    expect(t.lignes.filter((l) => l.type === 'aretier')).toHaveLength(4);
  });
  it('les pans couvrent exactement des polygones convexes variés', () => {
    const biais: Vec[] = [{ x: 0, y: 0 }, { x: 5, y: 1 }, { x: 6, y: 4 }, { x: 2, y: 5 }];
    for (const poly of [polygoneRegulier(1, 2, 3, 8), polygoneRegulier(0, 0, 2, 3, 0.3), L[1]!.contour, L[2]!.contour, biais, [...biais].reverse()]) {
      expect(total(pansDePolygone(poly).map((p) => p.poly))).toBeCloseTo(Math.abs(aire(poly)), 3);
    }
  });
  it('pignons : deux pans seulement, et le faîtage va d’un bout à l’autre', () => {
    const t = toit([piece('a', [[0, 0], [6, 0], [6, 3], [0, 3]])], 'pignons');
    expect(t.pans).toHaveLength(2);
    expect(t.lignes.find((l) => l.type === 'faitage')!).toBeDefined();
    expect(t.lignes.filter((l) => l.type === 'aretier')).toHaveLength(0);
    expect(total(t.pans.map((p) => p.poly))).toBeCloseTo(6.8 * 3.8);
  });
});

describe('toit d’une maison à plusieurs pièces', () => {
  const t = toit(L);
  const morceaux = t.pans.flatMap((p) => p.visibles.map((poly) => ({ poly, pan: p })));
  it('couvre tout, sans trou ni double couverture', () => {
    const b = boite(t.emprises.flat());
    let dansToit = 0;
    for (let i = 0; i < 4000; i++) {
      const v = { x: b.x0 + hacher(i, 1) * (b.x1 - b.x0), y: b.y0 + hacher(i, 2) * (b.y1 - b.y0) };
      const couvert = t.emprises.some((e) => contient(e, v));
      const n = morceaux.filter((m) => contient(m.poly, v)).length;
      expect(n, `(${v.x.toFixed(2)}, ${v.y.toFixed(2)})`).toBe(couvert ? 1 : 0);
      if (couvert) dansToit++;
    }
    expect(dansToit).toBeGreaterThan(1000);
  });
  it('montre toujours le toit le plus haut', () => {
    for (const { poly, pan } of morceaux) {
      const c = { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length };
      expect(pan.altitude.a * c.x + pan.altitude.b * c.y + pan.altitude.c).toBeCloseTo(t.altitude(c), 3);
    }
  });
  it('a une noue dans l’angle rentrant et un faîtage continu', () => {
    expect(t.lignes.filter((l) => l.type === 'noue').length).toBeGreaterThanOrEqual(1);
    const f = t.lignes.filter((l) => l.type === 'faitage').map((l) => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y));
    expect(f).toHaveLength(2);
    expect(Math.max(...f)).toBeGreaterThan(4);
  });
  it('a un arêtier à chaque angle saillant qui touche l’égout', () => {
    const pieds = t.lignes.filter((l) => l.type === 'aretier' && Math.min(t.altitude(l.a), t.altitude(l.b)) < 0.01);
    expect(pieds).toHaveLength(8);
  });
  it('l’ordre des pièces ne change pas la surface visible', () => {
    const inverse = toit([...L].reverse());
    expect(total(inverse.pans.flatMap((p) => p.visibles))).toBeCloseTo(total(morceaux.map((m) => m.poly)), 2);
  });
});
