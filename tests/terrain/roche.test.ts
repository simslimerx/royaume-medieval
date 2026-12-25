import { describe, expect, it } from 'vitest';
import type { VueRoche } from '../../src/simulation/montagne';
import { clesRoche, contourCases, lumieresRoche } from '../../src/rendu/terrain/roche';
import { creuxEn, peindreCreuxRoche } from '../../src/rendu/terrain/roche';
import { lumiereFlamme } from '../../src/rendu/lumieres';
import { climatEssai } from './cartes';
import { FILONS_ESSAI, falaise, vueEssai } from './roche-essai';

const CARTE = falaise();
const VUE = vueEssai();
const ETE = climatEssai({ ete: 1 });
function image(vue: VueRoche, px: number, py: number, l: number, h: number, e: number, o: Partial<Parameters<typeof creuxEn>[3]> = {}): Uint8ClampedArray {
  const options = { echelle: e, climat: ETE, ...o };
  const c = creuxEn(CARTE, vue, { x0: px / e, y0: py / e, x1: (px + l) / e, y1: (py + h) / e }, options);
  return c ? peindreCreuxRoche(c, px, py, l, h, e, options.climat) : new Uint8ClampedArray(l * h * 4);
}
/** Pixel au point (x, y) du monde. */
const pixel = (vue: VueRoche, x: number, y: number, o = {}): number[] => [...image(vue, Math.floor(x * 20) - 2, Math.floor(y * 20) - 2, 5, 5, 20, o).slice(48, 52)];
const clarteDe = (p: number[]): number => p[0]! + p[1]! + p[2]!;

describe('sous la roche', () => {
  it('se raccorde d’un rectangle à l’autre', () => {
    for (const e of [8, 20, 48]) for (const [x, y] of [[10, 28], [16, 21], [24, 28]] as const) {
      const [px, py] = [Math.round(x * e), Math.round(y * e)];
      const o = { nuit: 0.5, lumieres: lumieresRoche(CARTE, VUE) };
      const [grand, petit] = [image(VUE, px, py, 80, 60, e, o), image(VUE, px + 31, py + 17, 30, 25, e, o)];
      for (let j = 0; j < 25; j++) for (let i = 0; i < 30; i++) for (let c = 0; c < 4; c++) {
        const [a, b] = [(j * 30 + i) * 4, ((j + 17) * 80 + i + 31) * 4];
        if (petit[a + 3]! + grand[b + 3]! > 0) expect(Math.abs(petit[a + c]! - grand[b + c]!)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('couvre chaque case ouverte, et rien de ce qui ne l’est pas', () => {
    for (const c of [...VUE.galeries, ...VUE.demeures[0]!.cases]) expect(pixel(VUE, c.x + 0.5, c.y + 0.5)[3]).toBe(255);
    for (const [x, y] of [[13, 27], [30, 20], [10.5, 31], [40, 25], [24.5, 30.5]] as const) expect(pixel(VUE, x, y)[3]).toBe(0);
  });

  it('la case attaquée s’ouvre peu à peu, du côté déjà creusé', () => {
    const fait = (part: number): number[] => [0.12, 0.62, 0.95].map((u) => clarteDe(pixel(vueEssai(part), 18 + u, 22.5)) * (pixel(vueEssai(part), 18 + u, 22.5)[3]! > 200 ? 1 : 0));
    expect(pixel(vueEssai(0.25), 18.9, 22.5)[3]).toBe(0);
    expect(fait(0.75)[1]).toBeGreaterThan(0);
    expect(clesRoche(CARTE, vueEssai(0.3), [], 12, 18, 12, 12)).toEqual(clesRoche(CARTE, vueEssai(0.45), [], 12, 18, 12, 12));
  });

  it('la nuit, il fait noir sans lumière, et clair auprès d’un feu', () => {
    const jour = clarteDe(pixel(VUE, 25.5, 23.5));
    const nuit = clarteDe(pixel(VUE, 25.5, 23.5, { nuit: 1 }));
    const feu = lumieresRoche(CARTE, VUE, [lumiereFlamme(25.5, 22, 4, 1.2)]);
    const eclaire = clarteDe(pixel(VUE, 25.5, 23.5, { nuit: 1, lumieres: feu }));
    expect(nuit).toBeLessThan(jour * 0.35);
    expect(eclaire).toBeGreaterThan(jour * 0.7);
    // Le feu de la salle n'éclaire pas la mine.
    expect(clarteDe(pixel(VUE, 10.5, 25.5, { nuit: 1, lumieres: feu }))).toBeLessThan(jour * 0.35);
  });

  it('la neige n’entre qu’à la bouche de la mine', () => {
    const hiver = { climat: climatEssai({ hiver: 1 }, 1, 1) };
    expect(clarteDe(pixel(VUE, 10.5, 29.7, hiver))).toBeGreaterThan(clarteDe(pixel(VUE, 10.5, 29.7)) + 100);
    expect(pixel(VUE, 10.5, 25.5, hiver)).toEqual(pixel(VUE, 10.5, 25.5));
  });
});

describe('quand repeindre', () => {
  const cles = (v: VueRoche, x: number, y: number) => clesRoche(CARTE, v, FILONS_ESSAI, x, y, 12, 12);
  it('rien à dessiner loin de la roche creusée', () => {
    expect(cles(VUE, 0, 48)).toEqual({ dehors: '', dessous: '', projets: '' });
  });
  it('une case de plus ne change que ses environs, et le bon dessin', () => {
    const plus = { ...VUE, galeries: [...VUE.galeries, { x: 14, y: 18 }] };
    expect(cles(plus, 8, 14).dessous).not.toBe(cles(VUE, 8, 14).dessous);
    expect(cles(plus, 8, 14).dehors).toBe(cles(VUE, 8, 14).dehors);
    expect(cles(plus, 36, 18)).toEqual(cles(VUE, 36, 18));
  });
  it('clé égale, image égale', () => {
    const plus = { ...VUE, galeries: [...VUE.galeries, { x: 14, y: 18 }] };
    for (const [x, y] of [[0, 18], [8, 24], [20, 18]] as const) {
      if (cles(plus, x, y).dessous !== cles(VUE, x, y).dessous) continue;
      expect(image(plus, x * 8, y * 8, 96, 96, 8)).toEqual(image(VUE, x * 8, y * 8, 96, 96, 8));
    }
  });
});

describe('contours', () => {
  it('suivent une salle, coins compris, et ignorent un trou', () => {
    expect(contourCases([{ x: 1, y: 1 }, { x: 2, y: 1 }])).toEqual([{ x: 1, y: 1 }, { x: 3, y: 1 }, { x: 3, y: 2 }, { x: 1, y: 2 }]);
    const anneau = [0, 1, 2].flatMap((y) => [0, 1, 2].map((x) => ({ x, y }))).filter((c) => c.x !== 1 || c.y !== 1);
    expect(contourCases(anneau)).toHaveLength(4);
    expect(contourCases([{ x: 0, y: 0 }, { x: 1, y: 1 }])).not.toHaveLength(0);
  });
});
