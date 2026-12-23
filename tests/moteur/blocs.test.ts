import { describe, expect, it } from 'vitest';
import { Cadence, Jeu, UTILE, retardSoleil } from '../../src/jeu/moteur/blocs';
import { Finesse, NIVEAUX } from '../../src/jeu/moteur/diagnostic';
import type { Surface } from '../../src/jeu/moteur/gl';

describe('blocs de carte', () => {
  const jeu = new Jeu(50);
  it('recouvrent la zone demandée, sans dépasser la limite', () => {
    const zone = { x0: -3, y0: 1, x1: 14, y1: 9 };
    const cases = jeu.cases(zone, { x0: 0, y0: 0, x1: 20, y1: 20 });
    expect(jeu.cote).toBeCloseTo(UTILE / 50);
    const xs = cases.map((c) => c.i);
    expect(Math.min(...xs)).toBe(0);
    expect((Math.max(...xs) + 1) * jeu.cote).toBeGreaterThanOrEqual(14);
    expect(new Set(cases.map((c) => Jeu.cle(c.i, c.j))).size).toBe(cases.length);
  });

  it('ne salissent que ce qui est touché', () => {
    for (let i = -1; i < 3; i++) jeu.blocs.set(Jeu.cle(i, 0), { i, j: 0, s: {} as Surface, ne: 0, peint: true, sale: null, urgent: false, soleil: { dx: 0, dy: 0, force: 0 }, gain: 1, vu: 0 });
    jeu.salir({ x0: 5.5, y0: 1, x1: 6, y1: 2 }, true);
    expect(jeu.lire(0, 0)!.sale).toBeNull();
    expect(jeu.lire(1, 0)).toMatchObject({ sale: { x0: 5.5, y0: 1, x1: 6, y1: 2 }, urgent: true });
    jeu.salir({ x0: 7, y0: 0.5, x1: 7.2, y1: 1 }, false);
    expect(jeu.lire(1, 0)!.sale).toEqual({ x0: 5.5, y0: 0.5, x1: 7.2, y1: 2 });
    expect(jeu.lire(-1, 0)!.sale).toBeNull();
  });
});

describe('retard du soleil', () => {
  it('grandit avec le zoom et s’annule sans ombre', () => {
    const [a, b] = [{ dx: 0.1, dy: 0.6, force: 0.9 }, { dx: 0.12, dy: 0.6, force: 0.9 }];
    expect(retardSoleil(a, a, 100)).toBe(0);
    expect(retardSoleil(a, b, 100)).toBeGreaterThan(retardSoleil(a, b, 40));
    expect(retardSoleil({ ...a, force: 0 }, { ...b, force: 0 }, 100)).toBe(0);
  });
});

describe('réglages automatiques', () => {
  it('la cadence baisse quand l’image rame et remonte quand elle tient', () => {
    const c = new Cadence();
    for (let i = 0; i < 20; i++) c.noter(40, c.blocs);
    expect(c.blocs).toBe(1);
    for (let i = 0; i < 60; i++) c.noter(16.7, c.blocs);
    expect(c.blocs).toBeGreaterThan(10);
    const avant = c.blocs;
    for (let i = 0; i < 60; i++) c.noter(40, 0); // lent sans rien peindre : ce n'est pas la faute des blocs
    expect(c.blocs).toBeGreaterThanOrEqual(avant * 0.7);
  });

  it('la finesse descend sous une charge durable, remonte au calme, et pas à la première secousse', () => {
    const f = new Finesse();
    let t = 0;
    const passer = (ecart: number, n: number): void => {
      for (let i = 0; i < n; i++) f.noter(ecart, (t += ecart));
    };
    passer(16.7, 60);
    passer(60, 6);
    passer(16.7, 60);
    expect(f.part).toBe(1);
    passer(25, 200);
    expect(f.part).toBe(NIVEAUX[NIVEAUX.length - 1]);
    passer(16.7, 3000);
    expect(f.part).toBe(1);
  });
});
