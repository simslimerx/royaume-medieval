import { expect, it } from 'vitest';
import { Compteur } from '../../src/apercu/compteur';

it('le compteur ne juge que les gestes, et mesure le retour à la netteté', () => {
  const c = new Compteur();
  c.image(0, false, true);
  expect(c.texte().avis).toBeNull();
  for (let k = 0; k <= 60; k++) c.image(1000 + k * 16.7, true, false);
  expect(c.texte().avis).toBe('Fluide');
  c.image(2600, false, true);
  expect(c.texte().lignes.at(-1)).toBe('Nette en 1,6 s');
  // Une longue pause entre deux gestes n'est pas une image lente.
  for (let k = 0; k <= 30; k++) c.image(8000 + k * 50, true, true);
  expect(c.texte().avis).toBe('Saccadé');
  expect(c.texte().lignes).toContain('Pire image : 50 ms');
});
