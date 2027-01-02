import { describe, expect, it } from 'vitest';
import { anneesDOubli, attraitsDe, avancerEstime, avancerReputation, bonsTraitements, estimeParJour, marchandVient, marquerDepart, marquerEstime, marquerReputation, motDeReputation, phraseDeReputation } from '../../src/simulation/estime';

const partir = (combien: number, total: number, poids = 60, r = 50): number => { for (let i = 0; i < combien; i++) r = marquerDepart(r, i, total, poids); return r; };

describe('l’estime : ceux qui vivent chez toi', () => {
  it('sans impôt elle monte vite ; un peu de moins à 30 %, beaucoup à 60 %, d’un coup à 100 %', () => {
    expect(avancerEstime(50, { poids: 0 }, 48)).toBeGreaterThan(85);
    expect(estimeParJour({ poids: 10 })).toBeGreaterThan(0);
    expect(estimeParJour({ poids: 25 })).toBe(0);
    expect(avancerEstime(50, { poids: 30 }, 12)).toBeGreaterThan(47);
    expect(avancerEstime(50, { poids: 60 }, 12)).toBeLessThan(20);
    expect(avancerEstime(50, { poids: 100 }, 2)).toBe(0);
    for (let p = 1; p <= 100; p++) expect(estimeParJour({ poids: p })).toBeLessThan(estimeParJour({ poids: p - 1 }));
  });
  it('un lieu commun gratuit la fait monter ; en panne, elle baisse doucement', () => {
    expect(avancerEstime(50, { poids: 25, gratuits: 2 }, 48)).toBeCloseTo(59.6);
    const panne = avancerEstime(50, { poids: 25, pannes: 1 }, 12);
    expect(panne).toBeLessThan(50);
    expect(panne).toBeGreaterThan(47);
    expect(estimeParJour({ poids: 25, gratuits: 40 })).toBe(estimeParJour({ poids: 25, gratuits: 4 }));
  });
  it('faire grâce la remonte beaucoup ; elle reste entre 0 et 100', () => {
    expect(marquerEstime(40, 'grace')).toBe(55);
    expect(marquerEstime(98, 'grace')).toBe(100);
    expect(marquerEstime(1, 'renvoi')).toBe(0);
  });
});

describe('la réputation : elle dure', () => {
  it('un an pour une famille, trois à quatre pour la moitié du village, cinq à six si tout le monde est parti', () => {
    expect(anneesDOubli(partir(1, 12))).toBeCloseTo(1, 1);
    expect(anneesDOubli(partir(6, 12))).toBeGreaterThan(3);
    expect(anneesDOubli(partir(6, 12))).toBeLessThan(4);
    expect(anneesDOubli(partir(12, 12))).toBeGreaterThan(5);
    expect(anneesDOubli(partir(12, 12, 100))).toBeLessThanOrEqual(6);
    // Dans un tout petit village, une famille reste une famille.
    expect(anneesDOubli(partir(1, 1))).toBeCloseTo(1, 1);
  });
  it('chassée à 100 %, elle fait bien plus de bruit que partie après deux années difficiles', () => {
    expect(50 - partir(1, 12, 100)).toBeGreaterThan(1.5 * (50 - partir(1, 12, 35)));
  });
  it('le temps la répare, les bons traitements vont deux fois plus vite, jamais plus', () => {
    const jusque = (soins: number): number => { let [r, j] = [0, 0]; while (r < 50 - 1e-9) { r = avancerReputation(r, soins, 1); j++; } return j / 48; };
    expect(jusque(0)).toBeCloseTo(5.5, 1);
    expect(jusque(1)).toBeCloseTo(2.75, 1);
    expect(jusque(9)).toBe(jusque(1));
    expect(bonsTraitements({ estime: 100, poids: 0, fetes: 5, dons: 5, hotes: 5 })).toBe(1);
    expect(bonsTraitements({ estime: 50, poids: 30 })).toBe(0);
  });
  it('au-dessus de l’ordinaire, elle se mérite : sans soins, elle y revient', () => {
    expect(avancerReputation(50, 1, 48 * 20)).toBe(100);
    expect(avancerReputation(50, 0.5, 48 * 20)).toBe(75);
    expect(avancerReputation(90, 0, 48 * 20)).toBe(50);
    expect(avancerReputation(50, 0, 480)).toBe(50);
  });
  it('les mots et les phrases', () => {
    expect([0, 24, 25, 44, 45, 54, 55, 74, 75, 100].map(motDeReputation)).toEqual(['tres_mauvaise', 'tres_mauvaise', 'mauvaise', 'mauvaise', 'ordinaire', 'ordinaire', 'bonne', 'bonne', 'tres_bonne', 'tres_bonne']);
    expect(phraseDeReputation(44)).toMatch(/On dit du mal de toi/);
    expect(phraseDeReputation(60)).toBe('On dit du bien de toi dans le pays.');
    expect(phraseDeReputation(32)).toBe('On dit du mal de toi dans le pays : peu de gens viendront avant 2 ans.');
    expect(phraseDeReputation(41)).toMatch(/avant un an\.$/);
    expect(marquerReputation(50, 'injustice')).toBeLessThan(50);
  });
});

describe('ce que cela change', () => {
  it('à l’ordinaire, rien', () => {
    expect(attraitsDe(50, 50)).toEqual({ familles: 1, metiers: 1, visiteurs: 1, marchand: 1, habilete: 1, achat: 1, vente: 1 });
  });
  it('mauvaise : moitié moins de monde ; très mauvaise : presque personne, le marchand saute un passage sur deux, jamais tous', () => {
    expect(attraitsDe(50, 25)).toMatchObject({ familles: 0.5, metiers: 0.5, visiteurs: 0.5 });
    const pire = attraitsDe(0, 0);
    expect(pire.familles).toBeGreaterThan(0);
    expect(pire.familles).toBeLessThan(0.1);
    expect(Array.from({ length: 10 }, (_, i) => marchandVient(0, i)).filter(Boolean)).toHaveLength(5);
    expect(Array.from({ length: 10 }, (_, i) => marchandVient(50, i)).every(Boolean)).toBe(true);
    expect(marchandVient(0, 0)).toBe(true);
  });
  it('estime ET réputation hautes : plus de familles, de meilleurs ouvriers, des prix plus doux ; une seule des deux ne suffit pas', () => {
    const haut = attraitsDe(100, 100);
    expect(haut).toMatchObject({ familles: 2, habilete: 1.15, achat: 0.9, vente: 1.1 });
    expect(attraitsDe(100, 55)).toMatchObject({ habilete: 1, achat: 1, vente: 1 });
    expect(attraitsDe(55, 100)).toMatchObject({ habilete: 1, achat: 1, vente: 1 });
  });
});
