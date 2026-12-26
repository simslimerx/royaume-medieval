import { describe, expect, it } from 'vitest';
import { hacher } from '../../src/rendu/alea';
import { type Bien, type Gains, avancerColere, bagages, joursAvantDeMenager, jugementDe, leverImpots, preavis, rapporteParAn, tauxLeves, tauxLu, versementsEntre } from '../../src/simulation/impots';
import { DEPARTS, IMPOTS_FAMILLE } from '../../src/simulation/donnees/impots';

/** De fausses familles : 900 pièces par an, soit 112,5 tous les six jours. */
const GAINS: Gains = { revenu: 900 / 8 };

describe('les impôts, l’un après l’autre', () => {
  it('chacun sur ce qui reste : l’exemple de la conception', () => {
    const v = leverImpots({ revenu: 900 }, { loyer: 60, taille: 60 });
    expect(v.lignes.map((l) => [l.impot, l.base, l.pris])).toEqual([['loyer', 900, 540], ['taille', 360, 216]]);
    expect(v).toMatchObject({ pris: 756, reste: 144, poids: 84 });
  });
  it('banalités, marché, loyer, taille : dans cet ordre, et seulement sur ce qui les concerne', () => {
    const v = leverImpots({ revenu: 100, banalites: 40, marche: 50 }, { taille: 10, loyer: 10, marche: 20, banalites: 50 });
    expect(v.lignes.map((l) => l.impot)).toEqual([...IMPOTS_FAMILLE]);
    expect(v.lignes.map((l) => l.base)).toEqual([40, 50, 70, 63]);
    expect(v.reste).toBeCloseTo(56.7);
  });
  it('aucun plafond, mais jamais plus que ce qu’elle gagne', () => {
    expect(leverImpots({ revenu: 100, banalites: 500, marche: 500 }, { banalites: 100, marche: 100, loyer: 100, taille: 100 })).toMatchObject({ pris: 100, reste: 0, poids: 100 });
    expect(leverImpots({ revenu: 0 }, { loyer: 50 })).toMatchObject({ pris: 0, poids: 0 });
    expect([-5, 12.4, 250, NaN, 'x'].map(tauxLu)).toEqual([0, 12, 100, 0, 0]);
  });
  it('on ne lève que ce que son rang permet ; faire grâce arrête ceux des familles, pas le péage', () => {
    const t = { loyer: 10, marche: 5, taille: 5, banalites: 10, peage: 5 };
    expect(tauxLeves(t, 1)).toEqual({});
    expect(tauxLeves(t, 2)).toEqual({ loyer: 10 });
    expect(tauxLeves(t, 4)).toEqual({ loyer: 10, marche: 5 });
    expect(tauxLeves(t, 6, true)).toEqual({ peage: 5 });
  });
  it('un versement tous les six jours, huit par an ; le découpage du temps ne change rien', () => {
    expect(versementsEntre(0, 48)).toBe(8);
    expect([versementsEntre(0, 5.9), versementsEntre(5.9, 6), versementsEntre(6, 12)]).toEqual([0, 1, 1]);
    expect(Array.from({ length: 480 }, (_, i) => versementsEntre(i / 10, (i + 1) / 10)).reduce((a, b) => a + b, 0)).toBe(8);
    expect(rapporteParAn(Array(6).fill(GAINS), { loyer: 10 })).toBeCloseTo(540);
  });
  it('les quatre mots', () => {
    expect([0, 10, 25, 26, 40, 41, 100].map(jugementDe)).toEqual(['libre', 'supportable', 'supportable', 'lourd', 'lourd', 'insoutenable', 'insoutenable']);
  });
});

describe('plus on prend, plus elles partent vite', () => {
  const entre = (poids: number, min: number, max: number): void => {
    expect(joursAvantDeMenager(poids, 0)!, `${poids} %, la plus pressée`).toBeGreaterThanOrEqual(min);
    expect(joursAvantDeMenager(poids, 0.5)!, `${poids} %`).toBeLessThanOrEqual(max);
  };
  it('les durées du créateur : un à deux ans, une saison, une semaine, un ou deux jours', () => {
    expect(joursAvantDeMenager(25)).toBeNull();
    expect(joursAvantDeMenager(26)! / 48).toBeCloseTo(1.9, 1);
    expect(joursAvantDeMenager(40)! / 48).toBe(1);
    entre(50, 10, 20);
    entre(70, 5, 10);
    entre(100, 1, 2);
    expect(joursAvantDeMenager(100, 1)).toBe(joursAvantDeMenager(100, 0));
  });
  it('sans marche ni retour en arrière, de 26 à 100 %', () => {
    for (const p of [0, 0.5, 1]) for (let n = 27; n <= 100; n++) expect(joursAvantDeMenager(n, p)!).toBeLessThan(joursAvantDeMenager(n - 1, p)!);
    expect(DEPARTS.every(([p], i) => !i || p > DEPARTS[i - 1]![0])).toBe(true);
  });
  it('baisser à temps les retient ; on est toujours prévenu', () => {
    let c = avancerColere(0, 50, 8);
    expect(c).toBeGreaterThan(0.6);
    expect(preavis(c, 50)).toBeLessThan(4);
    expect(preavis(0, 30)).toBeNull();
    expect(preavis(0.7, 30)).toBeGreaterThan(20);
    expect(preavis(0, 70)).toBeLessThan(8);
    c = avancerColere(c, 0, 24);
    expect(c).toBe(0);
    // À 25 %, elle ne monte ni ne retombe.
    expect(avancerColere(0.5, 25, 100)).toBe(0.5);
    // Le découpage ne change rien.
    let d = 0;
    for (let i = 0; i < 80; i++) d = avancerColere(d, 50, 0.1);
    expect(d).toBeCloseTo(avancerColere(0, 50, 8));
  });
  it('elle emporte ce qu’elle peut ; la maison et les gros meubles restent', () => {
    const biens: Bien[] = [
      { id: 'maison', genre: 'maison', quantite: 1 }, { id: 'lit', genre: 'gros_meuble', quantite: 1 }, { id: 'pieces', genre: 'pieces', quantite: 300 }, { id: 'vache', genre: 'bete', quantite: 1 },
      { id: 'tabouret', genre: 'petit_meuble', quantite: 4, poids: 3 }, { id: 'ble', genre: 'reserve', quantite: 60, poids: 0.5 }, { id: 'hache', genre: 'outil', quantite: 2, poids: 2 },
    ];
    const { emporte, laisse } = bagages(biens, 40);
    expect(emporte.map((b) => [b.id, b.quantite])).toEqual([['pieces', 300], ['vache', 1], ['hache', 2], ['ble', 60], ['tabouret', 2]]);
    expect(laisse.map((b) => [b.id, b.quantite])).toEqual([['tabouret', 2], ['maison', 1], ['lit', 1]]);
    for (const b of biens) expect([...emporte, ...laisse].filter((x) => x.id === b.id).reduce((s, x) => s + x.quantite, 0)).toBe(b.quantite);
  });
});

/** Six familles sur cinq ans, à ce taux : ce que cela rapporte, et combien restent. */
export function village(taux: number, annees = 5): { premiere: number; tout: number; restent: number; departs: number[] } {
  const f = Array.from({ length: 6 }, (_, i) => ({ colere: 0, patience: (i + hacher(i, 3)) / 6, la: true }));
  const departs: number[] = [];
  let [tout, premiere, verse] = [0, 0, false];
  for (let h = 1; h <= annees * 48 * 24; h++) {
    const j = h / 24;
    if (versementsEntre(j - 1 / 24, j)) for (const x of f) if (x.la) { verse = true; tout += leverImpots(GAINS, { loyer: taux }).pris; }
    for (const x of f) if (x.la && verse && (x.colere = avancerColere(x.colere, taux, 1 / 24, x.patience)) >= 1 - 1e-9) { x.la = false; departs.push(j); }
    if (h === 48 * 24) premiere = tout;
  }
  return { premiere, tout, restent: f.filter((x) => x.la).length, departs };
}
describe('un vrai choix, pas une machine à pièces : six familles pendant cinq ans', () => {
  const [v0, v10, v25, v40, v100] = [0, 10, 25, 40, 100].map((t) => village(t));
  it('serrer fort rapporte vite et une seule fois ; rester modéré, longtemps', () => {
    expect(v0).toMatchObject({ tout: 0, restent: 6 });
    expect(v10!.tout).toBeCloseTo(2700);
    expect(v25!.tout).toBeCloseTo(6750);
    expect(v40!.premiere).toBeGreaterThan(v25!.premiere);
    expect(v40!.tout).toBeLessThan(v25!.tout);
    expect(v100!.tout).toBeCloseTo(675);
    expect([v10, v25, v40, v100].map((v) => v!.restent)).toEqual([6, 6, 0, 0]);
    expect(v100!.departs.at(-1)!).toBeLessThan(6 + 2);
  });
});
