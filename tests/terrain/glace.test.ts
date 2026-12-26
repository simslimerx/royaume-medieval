import { describe, expect, it } from 'vitest';
import { EAUX, SOLS, type Climat } from '../../src/carte/contrat';
import { genererCarte, guesDe } from '../../src/carte';
import { GEL_PORTEUR } from '../../src/simulation/donnees/travaux';
import { peindreAplats } from '../../src/rendu/terrain/ancien';
import { C, Champs, pasDuReseau } from '../../src/rendu/terrain/champs';
import { glaceDeRiviere, glaceEn, peindreSol } from '../../src/rendu/terrain/sol';
import { climatEssai, paysage } from './cartes';

const CARTE = genererCarte(3, 'moyenne');
const G = guesDe(CARTE)[0]!;
const hiver = (gel: number): Climat => climatEssai({ hiver: 1 }, 1, gel);
const eau = (x: number, y: number): string | null => {
  const k = Math.floor(y) * CARTE.cote + Math.floor(x);
  return CARTE.sols[k] === SOLS.indexOf('eau') ? EAUX[CARTE.eaux[k]!]! : null;
};
/** Clarté moyenne de l'eau d'une sorte, à plus d'un mètre des rives, dans un carré de 40 m. */
function clarte(gel: number, sorte: string, cx: number, cy: number, peintre: typeof peindreSol = peindreSol, e = 8): number {
  const [px, py, n] = [Math.round((cx - 20) * e), Math.round((cy - 20) * e), 40 * e];
  const ch = new Champs(CARTE, cx - 23, cy - 23, cx + 23, cy + 23, pasDuReseau(e));
  const im = peintre(ch, px, py, n, n, e, hiver(gel));
  let [s, nb] = [0, 0];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [x, y] = [(px + i + 0.5) / e, (py + j + 0.5) / e];
    if (eau(x, y) !== sorte || ch.lire(C.berge, x, y) < 1) continue;
    s += im[(j * n + i) * 4]!;
    nb++;
  }
  expect(nb).toBeGreaterThan(200);
  return s / nb;
}
/** Un endroit de la carte entouré de cette eau. */
function large(sorte: string): { x: number; y: number } {
  for (let y = 24; y < CARTE.cote - 24; y += 4) for (let x = 24; x < CARTE.cote - 24; x += 4) {
    if ([[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].every(([a, b]) => eau(x + a!, y + b!) === sorte)) return { x, y };
  }
  throw new Error(sorte);
}

describe('les deux glaces', () => {
  for (const [nom, peintre, e] of [['de près', peindreSol, 8], ['de loin', peindreAplats, 4]] as const) {
    it(`${nom}, la rivière n’est blanche que si elle porte`, () => {
      const f = (gel: number): number => clarte(gel, 'riviere', G.x, G.y, peintre, e);
      for (const gel of [0.26, 0.5, 0.74, 0.9]) expect(f(gel)).toBeLessThan(125);
      for (const gel of [GEL_PORTEUR, 1]) expect(f(gel)).toBeGreaterThan(170);
    });
  }

  it('l’eau reste libre au milieu du lit tant que la glace ne porte pas, puis plus nulle part', () => {
    const ch = new Champs(CARTE, G.x - 20, G.y - 20, G.x + 20, G.y + 20, 0.5);
    const milieu = (gel: number): number[] => {
      const v: number[] = [];
      for (let y = -20; y <= 20; y += 0.5) for (let x = -20; x <= 20; x += 0.5) {
        if (ch.rivieres() && ch.lire(C.milieu, G.x + x, G.y + y) > 0.75) v.push(glaceEn(ch, G.x + x, G.y + y, gel));
      }
      return v;
    };
    const moyenne = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
    expect(milieu(0.9).length).toBeGreaterThan(50);
    expect(moyenne(milieu(0.74))).toBeLessThan(0.1);
    expect(moyenne(milieu(0.9))).toBeLessThan(0.2);
    expect(Math.min(...milieu(GEL_PORTEUR))).toBeGreaterThan(0.99);
  });

  it('lacs et mer gardent la glace bleue : jamais blanche', () => {
    const p = large('ocean');
    expect(clarte(1, 'ocean', p.x, p.y)).toBeLessThan(160);
    // Au milieu du lac du paysage d'essai, aucune part de rivière, même là où elle s'y jette.
    const ch = new Champs(paysage(200), 90, 105, 145, 150, 0.5);
    expect(ch.rivieres()).toBe(true);
    for (const [x, y] of [[118, 128], [108, 126], [126, 130]] as const) expect(ch.lire(C.riviere, x, y)).toBeLessThan(0.001);
  });

  it('la glace croît avec le gel, sans saut', () => {
    for (let g = 0; g < 1; g += 0.001) {
      const pas = glaceDeRiviere(g + 0.001) - glaceDeRiviere(g);
      expect(pas).toBeGreaterThanOrEqual(0);
      expect(pas).toBeLessThan(0.02);
    }
  });

  it('se raccorde d’un bloc à l’autre', () => {
    for (const [e, peintre] of [[2, peindreAplats], [8, peindreSol], [20, peindreSol], [48, peindreSol]] as const) {
      for (const gel of [0.74, 0.92, 1]) {
        const [px, py] = [Math.round(G.x * e) - 40, Math.round(G.y * e) - 30];
        const bloc = (x: number, y: number, l: number, h: number): Uint8ClampedArray =>
          peintre(new Champs(CARTE, x / e - 3, y / e - 3, (x + l) / e + 3, (y + h) / e + 3, pasDuReseau(e)), x, y, l, h, e, hiver(gel));
        const [grand, petit] = [bloc(px, py, 80, 60), bloc(px + 31, py + 17, 30, 25)];
        for (let j = 0; j < 25; j++) for (let i = 0; i < 120; i++) {
          expect(Math.abs(petit[j * 120 + i]! - grand[(j + 17) * 320 + 124 + i]!)).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
