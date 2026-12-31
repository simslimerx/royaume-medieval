import { describe, expect, it } from 'vitest';
import { ajouterPlages, masqueRectangle, masqueVide, plagesDe, unir } from '../../src/modele/masque';
import { coinDeMaison } from '../../src/simulation/zones-formes';
import { type Fait, couleurs } from '../../src/simulation/sommaire';

const [L, H] = [60, 60];
const rect = (x: number, y: number, l: number, h: number) => masqueRectangle(L, H, x, y, l, h);

describe('où la famille bâtit, dans la forme peinte', () => {
  it('un rectangle : tout', () => expect(coinDeMaison(rect(10, 12, 9, 8), 7)).toEqual({ x: 10, y: 12, l: 9, h: 8 }));
  it('longue et étroite : elle s’y tient, dans les deux sens', () => {
    expect(coinDeMaison(rect(0, 0, 7, 30), 7)).toEqual({ x: 0, y: 0, l: 7, h: 30 });
    expect(coinDeMaison(rect(0, 0, 30, 7), 7)).toEqual({ x: 0, y: 0, l: 30, h: 7 });
  });
  it('en L : dans la plus grande branche', () => expect(coinDeMaison(unir(rect(0, 0, 8, 20), rect(8, 12, 9, 8)), 7)).toEqual({ x: 0, y: 0, l: 8, h: 20 }));
  it('une forme bizarre : la plus belle partie, jamais une case hors de la zone', () => {
    const trou = unir(rect(5, 5, 20, 6), rect(9, 11, 9, 9));
    expect(coinDeMaison(trou, 7)).toEqual({ x: 9, y: 5, l: 9, h: 15 });
  });
  it('trop étroit, ou rien : on le dit', () => {
    expect(coinDeMaison(rect(0, 0, 6, 40), 7)).toBeNull();
    expect(coinDeMaison(masqueVide(L, H), 7)).toBeNull();
  });
  it('comparée à une recherche complète sur des taches tirées au sort', () => {
    let g = 7;
    const de = (n: number) => { g = (g * 48271) % 2147483647; return g % n; };
    for (let essai = 0; essai < 40; essai++) {
      const cases = Array.from({ length: 14 * 14 }, (_, i) => ({ x: i % 14, y: Math.floor(i / 14) })).filter(() => de(12));
      const m = ajouterPlages(masqueVide(14, 14), plagesDe(cases, 14, 14));
      const dedans = new Set(cases.map((c) => `${c.x},${c.y}`));
      let mieux = 0;
      for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) for (let h = 3; y + h <= 14; h++) for (let l = 3; x + l <= 14; l++) {
        if (l * h <= mieux) continue;
        let plein = true;
        for (let j = y; plein && j < y + h; j++) for (let i = x; plein && i < x + l; i++) plein = dedans.has(`${i},${j}`);
        if (plein) mieux = l * h;
      }
      const r = coinDeMaison(m, 3);
      expect(r ? r.l * r.h : 0).toBe(mieux);
    }
  });
});

describe('les couleurs de sa liste', () => {
  const f = (x: Partial<Fait> = {}): Fait => ({ phrase: 'x', possible: true, ...x });
  it('ce qu’il fait est vert, le reste possible attend en bleu', () => expect(couleurs([f(), f(), f()], 1).map((c) => c.couleur)).toEqual(['bleu', 'vert', 'bleu']));
  it('bloqué : jaune si quelqu’un y peut quelque chose, rouge sinon', () => {
    expect(couleurs([f({ possible: false, phrase: 'Attend du bois', viendra: true }), f({ possible: false, phrase: 'Personne ne coupe' })], null).map((c) => [c.couleur, c.phrase])).toEqual([['jaune', 'Attend du bois'], ['rouge', 'Personne ne coupe']]);
  });
  it('assez, ou l’hiver : gris, même si rien n’est possible', () => expect(couleurs([f({ possible: false, repos: true, phrase: 'Il y en a assez' })], null)[0]!.couleur).toBe('gris'));
  it('une phrase dit toujours la couleur', () => {
    expect(couleurs([f({ phrase: '' }), f({ phrase: '' })], 0).map((c) => c.phrase)).toEqual(['En ce moment', 'Attend son tour']);
  });
});
