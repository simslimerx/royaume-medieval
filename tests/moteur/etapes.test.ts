import { describe, expect, it } from 'vitest';
import { climatPour } from '../../src/carte';
import { SAISONS } from '../../src/carte/contrat';
import { GEL_PORTEUR } from '../../src/simulation/donnees/travaux';
import { ETAPES, NB_ETAPES, Saisons, situer } from '../../src/jeu/moteur/etapes';

describe('étapes de l’année', () => {
  it('avance sans saut toute l’année, et reste sur place au cœur des saisons', () => {
    const glace = (m: ReturnType<typeof situer>): boolean => (ETAPES[m.a]!.climat.gel >= GEL_PORTEUR) !== (ETAPES[m.b]!.climat.gel >= GEL_PORTEUR);
    let avant = situer(48);
    for (let j = 48; j < 144; j += 0.05) {
      const m = situer(j);
      if (m.a === avant.a) expect(m.t).toBeGreaterThanOrEqual(avant.t - 0.02);
      else expect([m.a, avant.t > 0.8 || avant.t === 0 || m.t < 0.05]).toEqual([(avant.a + 1) % NB_ETAPES, true]);
      // D'une glace à l'autre, on change d'un coup, au moment où elle porte.
      if (!glace(m) && !glace(avant)) expect(Math.abs(m.a === avant.a ? m.t - avant.t : 1 - avant.t + m.t)).toBeLessThan(0.12);
      avant = m;
    }
    expect(situer(20).t).toBe(0);
    expect(situer(0)).toEqual({ a: 0, b: 1, t: 0 });
  });
  it('montre la glace entièrement blanche quand elle porte, et pas après', () => {
    const porte = (j: number): boolean => climatPour(j).gel >= GEL_PORTEUR;
    const blanche = (j: number): boolean => { const { a, b, t } = situer(j); return (t === 1 || ETAPES[a]!.climat.gel >= GEL_PORTEUR) && (t === 0 || ETAPES[b]!.climat.gel >= GEL_PORTEUR); };
    let ecarts = 0;
    for (let j = 84; j < 98; j += 0.01) if (porte(j) !== blanche(j)) ecarts++;
    // Deux fois une demi-heure de jeu, le temps du changement.
    expect(ecarts).toBeLessThan(5);
    const mince = (j: number): boolean => { const { a, b, t } = situer(j); return ETAPES[t > 0.5 ? b : a]!.climat.gel < GEL_PORTEUR; };
    expect([89.7, 89.85, 95.15, 95.3].every(mince)).toBe(true);
  });
  it('mêle deux étapes au plus près du vrai climat', () => {
    let pire = 0;
    for (let j = 6; j < 100; j += 0.1) {
      const { a, b, t } = situer(j);
      const c = climatPour(j);
      const mele = (f: (q: typeof c) => number): number => f(ETAPES[a]!.climat) * (1 - t) + f(ETAPES[b]!.climat) * t;
      for (const s of SAISONS) pire = Math.max(pire, Math.abs(mele((q) => q.poids[s]) - c.poids[s]));
      pire = Math.max(pire, Math.abs(mele((q) => q.neige) - c.neige), Math.abs(mele((q) => q.gel) - c.gel));
    }
    expect(pire).toBeLessThan(0.17);
  });
});

describe('climat affiché', () => {
  const finir = (s: Saisons, jour: number, max = 400): number[] => {
    const vues = [s.a];
    for (let i = 0; i < max; i++) {
      s.avancer(situer(jour), 16, true);
      if (vues[vues.length - 1] !== s.a) vues.push(s.a);
    }
    return vues;
  };
  it('suit le temps qui coule', () => {
    const s = new Saisons(situer(20));
    for (let j = 20; j < 26; j += 0.01) s.avancer(situer(j), 16, true);
    expect(s.a).toBe(2);
    expect(s.part).toBeCloseTo(situer(26).a === 2 ? situer(26).t : 1, 0);
    expect(s.presse).toBe(false);
  });
  it('saute droit au but, sans montrer les étapes d’entre deux', () => {
    const s = new Saisons(situer(20));
    expect(finir(s, 41.9)).toEqual([2, 10]);
    expect(s.part).toBe(0);
    expect(s.presse).toBe(false);
    expect(finir(s, 26.5).length).toBeLessThanOrEqual(3);
  });
  it('ne montre jamais une étape qui n’est pas peinte', () => {
    const s = new Saisons(situer(20));
    for (let i = 0; i < 50; i++) s.avancer(situer(43.6), 16, false);
    expect(s.a).toBe(2);
    expect(s.part).toBe(0);
    expect(s.b).toBe(situer(43.6).a);
  });
  it('change d’avis en cours de fondu sans à-coup', () => {
    const s = new Saisons(situer(20));
    let avant = 0;
    for (let i = 0; i < 300; i++) {
      const a = s.a;
      s.avancer(situer(i < 30 ? 43 : 12), 16, true);
      if (s.a === a) expect(Math.abs(s.part - avant)).toBeLessThan(0.1);
      avant = s.part;
    }
    expect(s.a).toBe(1);
  });
});
