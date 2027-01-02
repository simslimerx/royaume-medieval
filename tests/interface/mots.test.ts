import { describe, expect, it } from 'vitest';
import { de } from '../../src/economie/elision';
import { jugementDe, metierPour } from '../../src/jeu/interface/lectures';

describe('les mots justes', () => {
  it('« de » s’élide devant une voyelle et un h muet, jamais devant un h aspiré', () => {
    expect(['Lise', 'Alix', 'Aubin', 'Élise', 'Hélène', 'Hugues', 'éleveur', 'herboriste', 'hache', 'étain'].map(de))
      .toEqual(['de Lise', 'd’Alix', 'd’Aubin', 'd’Élise', 'd’Hélène', 'd’Hugues', 'd’éleveur', 'd’herboriste', 'de hache', 'd’étain']);
  });
  it('un métier suit le sexe de celle ou celui qui l’exerce', () => {
    const lise = { id: 'e1', nom: 'Lise', vie: { sexe: 'femme' as const, ne: 0, visage: 1 } };
    expect([metierPour('paysan', lise), metierPour('boulanger', lise), metierPour('fileuse', { ...lise, vie: { ...lise.vie, sexe: 'homme' } })]).toEqual(['paysanne', 'boulangère', 'fileur']);
  });
  it('un seul mot par taux d’impôt', () => {
    expect([0, 10, 25, 26, 40, 41].map(jugementDe)).toEqual(['libre', 'supportable', 'supportable', 'lourd', 'lourd', 'insoutenable']);
  });
});
