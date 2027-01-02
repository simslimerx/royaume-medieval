import { describe, expect, it } from 'vitest';
import { aire, boite, decaler, rectangle, tourner } from '../src/rendu/formes';
import { placer } from '../src/rendu/volume';
import { envPourHeure } from '../src/rendu/env';

describe('formes', () => {
  it('décale vers dehors ou dedans, quel que soit le sens des points', () => {
    const r = rectangle(1, 2, 4, 2);
    for (const p of [r, [...r].reverse()]) {
      expect(Math.abs(aire(decaler(p, 0.5)))).toBeCloseTo(5 * 3);
      expect(Math.abs(aire(decaler(p, -0.5)))).toBeCloseTo(3 * 1);
    }
    expect(boite(r)).toEqual({ x0: -1, y0: 1, x1: 3, y1: 3 });
  });

  it('place les lumières et garde l’ombre dans la direction du soleil', () => {
    const env = envPourHeure(15);
    let recu = { dx: 0, dy: 0, force: 0 };
    const o = placer({ couche: 'meuble', dessiner: () => {}, lumieres: (e) => ((recu = e.ombre), [{ x: 1, y: 0, rayon: 2, couleur: '#fff', intensite: 1 }]) }, 10, 5, Math.PI / 2, 2);
    const [l] = o.lumieres!(env);
    expect(l!.x).toBeCloseTo(10);
    expect(l!.y).toBeCloseTo(7);
    expect(l!.rayon).toBe(4);
    const v = tourner({ x: recu.dx, y: recu.dy }, Math.PI / 2);
    expect(v.x).toBeCloseTo(env.ombre.dx);
    expect(v.y).toBeCloseTo(env.ombre.dy);
  });
});
