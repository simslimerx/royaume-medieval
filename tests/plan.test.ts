import { describe, expect, it } from 'vitest';
import { type Piece, type PlanMaison, contoursExterieurs, estConvexe, noeudsMur, placerOuvertures, segmentsMur } from '../src/modele/plan';
import type { Vec } from '../src/rendu/contrat';
import { aire } from '../src/rendu/formes';

const piece = (id: string, pts: [number, number][]): Piece => ({ id, sol: 'bois', mur: 'bois', contour: pts.map(([x, y]) => ({ x, y })) });
const rect = (id: string, x0: number, y0: number, x1: number, y1: number): Piece => piece(id, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const l = (s: { a: Vec; b: Vec }): number => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
const somme = (pieces: Piece[], type: string): number => segmentsMur({ pieces }).filter((s) => s.type === type).reduce((t, s) => t + l(s), 0);

describe('segments de mur', () => {
  it('une pièce seule n’a que des murs extérieurs', () => {
    expect(segmentsMur({ pieces: [rect('a', 0, 0, 4, 3)] }).map((s) => s.type)).toEqual(Array(4).fill('exterieur'));
  });
  it('un mur commun devient une seule cloison', () => {
    const s = segmentsMur({ pieces: [rect('a', 0, 0, 4, 3), rect('b', 4, 0, 6, 3)] });
    expect(s.filter((m) => m.type === 'cloison')).toMatchObject([{ piece: 'a', autre: 'b' }]);
    expect(s).toHaveLength(7);
  });
  it('un mur partagé en partie est découpé (maison en L)', () => {
    const pieces = [rect('a', 0, 0, 5, 4), rect('b', 1, 4, 3, 7)];
    expect(somme(pieces, 'cloison')).toBeCloseTo(2);
    expect(somme(pieces, 'exterieur')).toBeCloseTo(18 + 10 - 4);
  });
  it('accepte un petit écart et un contour tourné dans l’autre sens', () => {
    const b = rect('b', 4.03, 0.02, 6, 3);
    b.contour.reverse();
    const pieces = [rect('a', 0, 0, 4, 3), b];
    expect(somme(pieces, 'cloison')).toBeCloseTo(3, 1);
    expect(contoursExterieurs(segmentsMur({ pieces }))).toHaveLength(1);
  });
  it('des pièces qui se touchent par un coin ne partagent rien', () => {
    expect(somme([rect('a', 0, 0, 2, 2), rect('b', 2, 2, 4, 4)], 'cloison')).toBe(0);
  });
  it('fonctionne de biais, et les normales sortent de la pièce', () => {
    const tourner = (p: Vec): Vec => ({ x: p.x * 0.8 - p.y * 0.6, y: p.x * 0.6 + p.y * 0.8 });
    const pieces = [rect('a', 0, 0, 4, 3), rect('b', 4, 1, 6, 2)].map((p) => ({ ...p, contour: p.contour.map(tourner) }));
    expect(somme(pieces, 'cloison')).toBeCloseTo(1);
    const c = tourner({ x: 2, y: 1.5 });
    for (const s of segmentsMur({ pieces }).filter((m) => m.piece === 'a')) expect((s.a.x - c.x) * s.normale.x + (s.a.y - c.y) * s.normale.y).toBeGreaterThan(0);
  });
});

describe('contours, nœuds, ouvertures', () => {
  const pieces = [rect('a', 0, 0, 5, 4), rect('b', 0, 4, 3, 7)];
  it('le contour extérieur a l’aire de la maison, sans point inutile', () => {
    const [c, ...reste] = contoursExterieurs(segmentsMur({ pieces }));
    expect(reste).toHaveLength(0);
    expect(aire(c!)).toBeCloseTo(29);
    expect(c).toHaveLength(6);
  });
  it('un poteau par angle ou jonction', () => {
    expect(noeudsMur(segmentsMur({ pieces }))).toHaveLength(7);
  });
  it('reconnaît un polygone convexe', () => {
    expect(estConvexe(pieces[0]!.contour)).toBe(true);
    expect(estConvexe([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 4 }])).toBe(false);
  });
  it('place une porte dans la bonne portion de mur, loin des angles', () => {
    const plan: PlanMaison = {
      id: 'm', x: 0, y: 0, angle: 0, toit: 'chaume', graine: 1, pieces,
      ouvertures: [
        { id: 'p', type: 'porte', pieceId: 'a', cote: 2, position: 0.02, largeur: 1 },
        { id: 'q', type: 'porte', pieceId: 'b', cote: 0, position: 0.5, largeur: 1 },
        { id: 'x', type: 'porte', pieceId: 'absente', cote: 0, position: 0.5, largeur: 1 },
      ],
    };
    const [p, q, ...rien] = placerOuvertures(plan);
    expect(rien).toHaveLength(0);
    expect(p!.segment.type).toBe('exterieur');
    expect(p!.centre.x).toBeLessThan(4.3);
    expect(q!.segment).toMatchObject({ type: 'cloison', piece: 'a', autre: 'b' });
    expect(q!.centre).toMatchObject({ x: 1.5, y: 4 });
  });
});
