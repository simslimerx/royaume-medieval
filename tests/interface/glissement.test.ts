import { describe, expect, it } from 'vitest';
import { butee, choisir, direction } from '../../src/jeu/interface/glissement';

describe('glisser de côté', () => {
  it('attend que le doigt choisisse, et laisse la page défiler', () => {
    expect(direction(6, 5)).toBe('attendre');
    expect(direction(-20, 6)).toBe('cote');
    expect(direction(20, 18)).toBe('defile');
    expect(direction(4, 30)).toBe('defile');
  });
  it('tourne la page après un vrai trajet ou un geste vif, vers le bon côté', () => {
    expect(choisir(-120, 0, 390)).toBe(1);
    expect(choisir(120, 0, 390)).toBe(-1);
    expect(choisir(-45, -0.8, 390)).toBe(1);
    expect(choisir(-45, -0.1, 390)).toBe(0);
  });
  it('un retour vif du doigt annule', () => expect(choisir(-150, 0.6, 390)).toBe(0));
  it('la butée résiste et ne va jamais loin', () => {
    expect(butee(-60)).toBe(-15);
    expect(butee(900)).toBe(40);
  });
});
