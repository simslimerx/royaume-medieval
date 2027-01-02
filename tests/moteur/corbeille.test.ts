import { describe, expect, it } from 'vitest';
import { creerAlea } from '../../src/rendu/alea';
import { CacheBorne } from '../../src/jeu/moteur/cache';
import { Corbeille } from '../../src/jeu/moteur/corbeille';

interface Fiche {
  no: number;
  detruite: boolean;
}

describe('ne jamais détruire ce qui est affiché', () => {
  it('garde ce que la scène montre encore, détruit le reste', () => {
    const [a, b] = [{ no: 1, detruite: false }, { no: 2, detruite: false }];
    const c = new Corbeille<Fiche>((f) => (f.detruite = true));
    c.jeter(a);
    c.jeter(b);
    expect(a.detruite || b.detruite).toBe(false);
    c.vider(new Set([a]));
    expect([a.detruite, b.detruite]).toEqual([false, true]);
    c.vider(new Set());
    expect(a.detruite).toBe(true);
    expect(c.taille).toBe(0);
  });

  it('tient sur une longue suite de gestes, bien au-delà de la taille du cache', () => {
    const alea = creerAlea(7);
    const corbeille = new Corbeille<Fiche>((f) => {
      expect(f.detruite).toBe(false);
      f.detruite = true;
    });
    const cache = new CacheBorne<Fiche>(20, (f) => corbeille.jeter(f));
    const objets = Array.from({ length: 8 }, (_, i) => `o${i}`);
    let scene = new Map<string, Fiche>();
    let nees = 0;
    for (let image = 1; image < 4000; image++) {
      // Une image arrive, un brouillon est oublié, une fiche est refaite sous la même clé : sans que la scène change encore.
      const o = alea.choix(objets);
      const cle = `${o}|${alea.entier(0, 40)}`;
      if (alea.chance(0.7)) cache.ecrire(cle, { no: ++nees, detruite: false }, 1, image);
      if (alea.chance(0.2)) cache.oublier(cle);
      for (const f of scene.values()) expect(f.detruite).toBe(false);
      if (alea.chance(0.5)) continue;
      const suivante = new Map(scene);
      const neuve = cache.lire(cle, image);
      if (neuve) suivante.set(o, neuve);
      scene = suivante;
      cache.evincer(image);
      corbeille.vider(new Set(scene.values()));
      expect(corbeille.taille).toBeLessThanOrEqual(objets.length);
    }
    expect(nees).toBeGreaterThan(2000);
  });
});
