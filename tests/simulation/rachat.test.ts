import { describe, expect, it } from 'vitest';
import { TEXTES_ZONES } from '../../src/jeu/interface/construire/textesZones';
import { prixConseille, repondreRachat } from '../../src/simulation/rachat';

describe('racheter une parcelle', () => {
  it('au moins sa valeur, un peu plus avec les années et s’ils y sont bien', () => {
    expect(prixConseille(200, 0, 40)).toBe(200);
    expect(prixConseille(200, 3.9, 40)).toBe(230);
    expect(prixConseille(200, 2, 80)).toBe(240);
    expect(prixConseille(200, 50, 80)).toBe(280);
  });
  it('au prix conseillé, c’est oui ; en dessous, non ; jamais plus que sa bourse', () => {
    expect(repondreRachat(230, 230, 500, null)).toEqual({ oui: true });
    expect(repondreRachat(229, 230, 500, null).oui).toBe(false);
    expect(repondreRachat(300, 230, 100, null)).toEqual({ oui: false, raison: 'Tu n’as que 100 pièces.' });
  });
  it('après un refus, on attend douze jours', () => {
    expect(repondreRachat(300, 230, 500, 11)).toEqual({ oui: false, raison: 'Ils viennent de refuser : redemande dans 1 jour.' });
    expect(repondreRachat(300, 230, 500, 12).oui).toBe(true);
  });
});
it('chaque sorte de zone a sa bulle : quoi, pourquoi, comment', () => {
  for (const t of Object.values(TEXTES_ZONES)) expect(t.lignes.map((l) => l[0])).toEqual(['C’est quoi', 'Pourquoi', 'Comment']);
});
