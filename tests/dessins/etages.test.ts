import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { clesRoche, dessinerEntreeEffondree, dessinerLampeMine, dessinerPiedEchelle, dessinerPuitsMine, dessinerRochePleine, lumieresRoche, soutenementsEtage } from '../../src/rendu/terrain';
import { type OptionsSousRoche, creuxEn, peindreCreuxRoche } from '../../src/rendu/terrain/roche';
import { climatEssai } from '../terrain/cartes';
import { FILONS_ESSAI, falaise, vueEssai } from '../terrain/roche-essai';
import { etageEssai } from './etages-essai';
import { poserFauxNavigateur, relever } from './faux-contexte';

beforeAll(() => poserFauxNavigateur((nom, valeur) => vi.stubGlobal(nom, valeur)));
afterAll(() => void vi.unstubAllGlobals());

const CARTE = falaise();
const ETE = climatEssai({ ete: 1 });
const V = etageEssai(-3);
function image(px: number, py: number, l: number, h: number, e: number, o: Partial<OptionsSousRoche> = {}, vue = V.vue): Uint8ClampedArray {
  const options = { echelle: e, climat: ETE, ...o };
  const c = creuxEn(CARTE, vue, { x0: px / e, y0: py / e, x1: (px + l) / e, y1: (py + h) / e }, options);
  return c ? peindreCreuxRoche(c, px, py, l, h, e, ETE) : new Uint8ClampedArray(l * h * 4);
}
const pixel = (x: number, y: number, o: Partial<OptionsSousRoche> = {}): number[] => [...image(Math.floor(x * 20) - 2, Math.floor(y * 20) - 2, 5, 5, 20, o).slice(48, 52)];
const clarte = (p: number[]): number => p[0]! + p[1]! + p[2]!;

describe('étages sous la montagne', () => {
  it('sans étage demandé, ou à −1, rien ne change', () => {
    const v = vueEssai();
    expect(image(180, 360, 200, 200, 20, { etage: -1 }, v)).toEqual(image(180, 360, 200, 200, 20, {}, v));
    expect(clesRoche(CARTE, v, FILONS_ESSAI, 8, 16, 12, 12, {})).toEqual(clesRoche(CARTE, v, FILONS_ESSAI, 8, 16, 12, 12));
  });
  it('la roche fonce et froidit à chaque étage', () => {
    const l = [-1, -2, -3, -4, -5].map((etage) => pixel(16.5, 22.5, { etage }));
    for (let i = 1; i < 5; i++) {
      expect(clarte(l[i]!)).toBeLessThan(clarte(l[i - 1]!));
      expect(l[i]![2]! / l[i]![0]!).toBeGreaterThan(l[i - 1]![2]! / l[i - 1]![0]!);
    }
  });
  it('une lampe éclaire de jour comme de nuit, sans traverser la roche', () => {
    const lampes = [{ x: 16.5, y: 22.3, sorte: 'lanterne' as const }];
    for (const nuit of [0, 1]) expect(clarte(pixel(16.5, 22.6, { etage: -3, lampes, nuit }))).toBeGreaterThan(clarte(pixel(16.5, 22.6, { etage: -3, nuit })) * 1.8);
    // La galerie du bas commence à moins de trois mètres, mais de l'autre côté du mur.
    expect(pixel(16.5, 25.1, { etage: -3, lampes })).toEqual(pixel(16.5, 25.1, { etage: -3 }));
  });
  it('se raccorde d’un rectangle à l’autre, lampes et estompe comprises', () => {
    for (const o of [{ etage: -3, lampes: V.lampes, puits: V.puits }, { etage: -2, estompe: true }]) {
      const [grand, petit] = [image(270, 400, 80, 60, 20, o), image(301, 417, 30, 25, 20, o)];
      let max = 0;
      for (let j = 0; j < 25; j++) for (let i = 0; i < 30; i++) for (let c = 0; c < 4; c++) {
        const [a, b] = [(j * 30 + i) * 4, ((j + 17) * 80 + i + 31) * 4];
        if (petit[a + 3]! + grand[b + 3]! > 0) max = Math.max(max, Math.abs(petit[a + c]! - grand[b + c]!));
      }
      expect(max).toBeLessThanOrEqual(1);
    }
  });
  it('l’étage du dessus est gris et très pâle', () => {
    const [r, v, b, a] = pixel(16.5, 22.5, { etage: -2, estompe: true }) as [number, number, number, number];
    expect(a).toBeLessThan(70);
    expect(a).toBeGreaterThan(25);
    expect(Math.max(r, v, b) - Math.min(r, v, b)).toBeLessThan(30);
  });
  it('la clé dit quand repeindre : étage, lampe, puits, filon entamé', () => {
    const cle = (o = {}, reste = 1): string => clesRoche(CARTE, V.vue, V.filons.map((f) => ({ ...f, reste })), 10, 17, 12, 12, o).dessous;
    const l = [cle(), cle({ etage: -2 }), cle({ etage: -3 }), cle({ etage: -3, estompe: true }), cle({ etage: -3, lampes: V.lampes }), cle({ etage: -3, puits: V.puits }), cle({ etage: -3, puits: etageEssai(-3, 0.5).puits }), cle({}, 0.5)];
    expect(new Set(l).size).toBe(l.length);
    expect(cle({}, 0.99)).toBe(cle({}, 1));
  });
  it('étais et lampes se resserrent vers le fond, et ne bougent pas quand on creuse plus loin', () => {
    const cases = V.vue.galeries;
    const l = [-1, -2, -3, -4, -5].map((e) => soutenementsEtage(cases, e));
    for (let i = 1; i < 5; i++) expect(l[i]!.etais.length).toBeGreaterThanOrEqual(l[i - 1]!.etais.length);
    expect(l[4]!.etais.length).toBeGreaterThan(l[0]!.etais.length * 1.7);
    expect(l.map((s) => s.lampes[0]?.sorte)).toEqual([undefined, 'torche', 'torche', 'lanterne', 'lanterne']);
    const place = (e: { x: number; y: number }): string => `${e.x},${e.y}`;
    const avant = soutenementsEtage(cases.slice(0, 8), -4).etais.map(place);
    expect(l[3]!.etais.map(place).slice(0, avant.length)).toEqual(avant);
    expect(soutenementsEtage(cases, -5, [{ x: 18.5, y: 18.5 }]).etais.map(place)).not.toContain('18.5,18.5');
  });
  it('chaque lampe et chaque pied d’échelle fini donne sa lumière au moteur', () => {
    const n = (o = {}): number => lumieresRoche(CARTE, V.vue, [], o).length;
    expect(n({ lampes: V.lampes, puits: V.puits }) - n()).toBe(V.lampes.length + 1);
    expect(n({ puits: etageEssai(-3, 0.5).puits })).toBe(n());
  });
});

describe('puits, lampes et éboulis', () => {
  it('se dessinent à tout avancement, dans leur mètre, toujours pareils', () => {
    for (const f of [dessinerPuitsMine, dessinerPiedEchelle]) for (const part of [0.1, 0.5, 0.9, 1]) for (const etage of [-1, -5]) {
      const un = (): ReturnType<typeof relever> => relever((c) => f(c, 0, 0, { part, etage, graine: 3 }));
      expect(un().gestes.length).toBeGreaterThan(5);
      expect(un()).toEqual(un());
      expect(Math.max(...un().points.flat().map(Math.abs))).toBeLessThan(0.85);
    }
    for (const sorte of ['torche', 'lanterne'] as const) expect(relever((c) => dessinerLampeMine(c, 0, 0, sorte)).gestes.length).toBeGreaterThan(4);
    expect(relever((c) => dessinerRochePleine(c, 4, 4, 10, 10, { echelle: 26, etage: -2 })).gestes.length).toBeGreaterThan(0);
  });
  it('l’éboulis s’use et finit par disparaître', () => {
    const n = (o = {}): number => relever((c) => dessinerEntreeEffondree(c, 0, 0, 0, { roche: 'granit', graine: 2, ...o })).gestes.length;
    expect(n({ reprise: 0.7 })).toBeLessThan(n());
    expect(n({ reprise: 1 })).toBe(0);
    expect(n({ poussiere: 1 })).toBeGreaterThan(n());
  });
});
