import { describe, expect, it } from 'vitest';
import { CacheBorne } from '../../src/jeu/moteur/cache';

describe('CacheBorne', () => {
  it('jette les plus anciennes, en les libérant, quand le plafond est dépassé', () => {
    const jetes: string[] = [];
    const c = new CacheBorne<number>(100, (_, cle) => jetes.push(cle));
    c.ecrire('a', 1, 40, 1);
    c.ecrire('b', 2, 40, 1);
    c.ecrire('c', 3, 40, 2);
    expect(c.lire('a', 3)).toBe(1); // « a » vient de servir : « b » est maintenant la plus ancienne
    expect(c.evincer(4)).toBe(1);
    expect(jetes).toEqual(['b']);
    expect(c.poids).toBe(80);
    expect(c.a('b')).toBe(false);
  });

  it("ne jette jamais ce qui sert à l'image en cours, même au-dessus du plafond", () => {
    const c = new CacheBorne<number>(10);
    c.ecrire('a', 1, 50, 7);
    c.ecrire('b', 2, 50, 7);
    expect(c.evincer(7)).toBe(0);
    expect(c.taille).toBe(2);
    expect(c.evincer(8)).toBe(2);
    expect(c.poids).toBe(0);
  });

  it('remplace une clé sans compter deux fois son poids, et `voir` ne prolonge pas la vie', () => {
    const libres: number[] = [];
    const c = new CacheBorne<number>(60, (v) => libres.push(v));
    c.ecrire('a', 1, 30, 1);
    c.ecrire('a', 2, 50, 1);
    expect([c.poids, c.taille, libres]).toEqual([50, 1, [1]]);
    c.ecrire('b', 3, 30, 1);
    expect(c.voir('a')).toBe(2);
    c.evincer(5);
    expect(c.a('a')).toBe(false);
    c.vider();
    expect(c.poids).toBe(0);
  });
});
