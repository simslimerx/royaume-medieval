import { describe, expect, it } from 'vitest';
import type { Climat } from '../../src/carte/contrat';
import { type VueEaux, carteTerrassee, clesEauxCreusees, vueDesEaux, peindreTerre, terreDe } from '../../src/rendu/terrain/eaux-creusees';
import { C, Champs, pasDuReseau } from '../../src/rendu/terrain/champs';
import { peindreSol } from '../../src/rendu/terrain/sol';
import type { eauxCreusees } from '../../src/simulation';
import { climatEssai } from './cartes';
import { trace, vallee, vueEaux } from './eaux-essai';

const CARTE = vallee();
const VUE = vueEaux(CARTE);
const VIDE: VueEaux = { canaux: [], fosses: [], remblais: [], enCours: [], front: [] };
const ETE = climatEssai({ ete: 1 });
const champs = (v: VueEaux, x: number, y: number, r = 4, e = 20): Champs => new Champs(carteTerrassee(CARTE, v), x - r, y - r, x + r, y + r, pasDuReseau(e));
const berge = (v: VueEaux, x: number, y: number): number => champs(v, x, y).lire(C.berge, x, y);
function sol(v: VueEaux | null, px: number, py: number, l: number, h: number, e: number, climat: Climat): Uint8ClampedArray {
  const carte = v ? carteTerrassee(CARTE, v) : CARTE;
  return peindreSol(new Champs(carte, px / e - 3, py / e - 3, (px + l) / e + 3, (py + h) / e + 3, pasDuReseau(e)), px, py, l, h, e, climat);
}
const terre = (v: VueEaux, px: number, py: number, l: number, h: number, e: number, climat = ETE): Uint8ClampedArray => {
  const t = terreDe(CARTE, v, { x0: px / e, y0: py / e, x1: (px + l) / e, y1: (py + h) / e }, e);
  return t ? peindreTerre(t, px, py, l, h, e, climat) : new Uint8ClampedArray(l * h * 4);
};
const opacite = (v: VueEaux, x: number, y: number): number => terre(v, Math.floor(x * 20), Math.floor(y * 20), 1, 1, 20)[3]!;

describe('le canal', () => {
  it('est en eau sur chaque case, même en biais, et nulle part à deux mètres', () => {
    for (const c of VUE.canaux) expect(berge(VUE, c.x + 0.5, c.y + 0.5)).toBeGreaterThan(0.2);
    for (const [x, y] of [[27, 14], [24, 25], [38, 36]] as const) expect(berge(VUE, x, y)).toBeLessThan(-1);
  });
  it('un biais n’a pas de marches : sa berge reste à la même distance de la ligne', () => {
    const v = { ...VIDE, canaux: trace([30, 10], [40, 20]) };
    const largeurs: number[] = [];
    const ch = new Champs(carteTerrassee(CARTE, v), 30, 10, 42, 22, 0.25);
    for (let s = 3; s <= 8; s += 0.25) {
      let u = 0;
      while (u < 2 && ch.lire(C.berge, 30.75 + s + u * 0.707, 10.25 + s - u * 0.707) > 0) u += 0.02;
      largeurs.push(u);
    }
    expect(Math.max(...largeurs) - Math.min(...largeurs)).toBeLessThan(0.3);
  });
  it('rejoint la rivière sans barrage : l’eau est continue de l’une à l’autre', () => {
    const premiere = VUE.canaux.find((c) => c.y === 14)!;
    const ch = champs(VUE, premiere.x, 14.5, 6);
    for (let x = premiere.x - 4; x <= premiere.x + 1; x += 0.1) expect(ch.lire(C.berge, x, 14.5)).toBeGreaterThan(0.1);
  });
  it('coule s’il rejoint la rivière en deux endroits, reste calme sinon', () => {
    const force = (v: VueEaux, x: number, y: number): number => {
      const ch = champs(v, x, y);
      return Math.hypot(ch.lire(C.courant2x, x, y), ch.lire(C.courant2y, x, y));
    };
    expect(force(VUE, 32.5, 29.5)).toBeGreaterThan(0.4);
    expect(force({ ...VIDE, canaux: trace([33, 28], [38, 28]) }, 35.5, 28.5)).toBeLessThan(0.05);
  });
  it('ne change rien au terrain à plus de quatre mètres', () => {
    const v = { ...VIDE, canaux: trace([30, 14], [30, 24]), remblais: [{ x: 14, y: 52 }] };
    for (const [x, y] of [[35.1, 16], [22, 18], [14, 57.2], [14, 40]] as const) {
      const [a, b] = [sol(v, Math.round(x * 16), y * 16, 40, 12, 16, ETE), sol(null, Math.round(x * 16), y * 16, 40, 12, 16, ETE)];
      for (let i = 0; i < a.length; i++) expect(Math.abs(a[i]! - b[i]!)).toBeLessThanOrEqual(1);
    }
  });
  it('gèle comme les rivières : blanc seulement quand la glace porte', () => {
    const clarte = (gel: number): number => sol(VUE, 32.4 * 20, 26 * 20, 4, 4, 20, climatEssai({ hiver: 1 }, 1, gel))[0]!;
    expect(clarte(1)).toBeGreaterThan(165);
    expect(clarte(0.74)).toBeLessThan(140);
  });
});

describe('la terre remuée', () => {
  it('se raccorde d’un rectangle à l’autre, terrain compris', () => {
    for (const e of [8, 20, 48]) for (const [x, y] of [[34, 47], [13, 51], [35, 17], [17, 13]] as const) {
      const [px, py] = [Math.round(x * e), Math.round(y * e)];
      for (const peindre of [terre, (v: VueEaux, a: number, b: number, l: number, h: number, q: number) => sol(v, a, b, l, h, q, climatEssai({ hiver: 1 }, 0.5, 0.74))]) {
        const [grand, petit] = [peindre(VUE, px, py, 80, 60, e), peindre(VUE, px + 31, py + 17, 30, 25, e)];
        for (let j = 0; j < 25; j++) for (let i = 0; i < 30; i++) {
          const [a, b] = [(j * 30 + i) * 4, ((j + 17) * 80 + i + 31) * 4];
          for (let c = petit[a + 3]! > 8 ? 0 : 3; c < 4; c++) expect(Math.abs(petit[a + c]! - grand[b + c]!)).toBeLessThanOrEqual(c < 3 && petit[a + 3]! < 60 ? 12 : 2);
        }
      }
    }
  });
  it('le fossé est creusé, son talus d’un seul côté, y compris en biais', () => {
    expect(opacite(VUE, 30.5, 48.5)).toBe(255);
    expect(opacite(VUE, 30.5, 49.6)).toBeGreaterThan(150);
    expect(opacite(VUE, 30.5, 47.2)).toBeLessThan(20);
    const [a, b] = [opacite(VUE, 40.5 - 0.75, 52.5 + 0.75), opacite(VUE, 40.5 + 0.9, 52.5 - 0.9)];
    expect(Math.max(a, b)).toBeGreaterThan(130);
    expect(Math.min(a, b)).toBeLessThan(60);
  });
  it('un remblai frais couvre l’eau, puis l’herbe le reprend entièrement', () => {
    const r = (age: number): VueEaux => ({ ...VIDE, remblais: [13, 14, 15].flatMap((x) => [51, 52, 53].map((y) => ({ x, y, age }))) });
    const v = [0, 0.5, 1].map((age) => terre(r(age), 280, 1020, 60, 60, 20).reduce((s, q, i) => (i % 4 === 3 ? s + q : s), 0) / 3600);
    expect(v[0]!).toBeGreaterThan(150);
    expect(v[1]!).toBeLessThan(v[0]!);
    expect(v[2]!).toBe(0);
    expect(berge(r(1), 14.5, 52.5)).toBeLessThan(0);
  });
  it('un chantier avance avec sa part', () => {
    const v = (part: number, genre: 'creuser' | 'remblayer', x: number): VueEaux => ({ ...VIDE, enCours: [{ x, y: 20, part, genre }] });
    const poids = (q: VueEaux, x: number): number => terre(q, (x - 1) * 20, 380, 60, 60, 20).reduce((s, w, i) => (i % 4 === 3 ? s + w : s), 0);
    expect(poids(v(0.3, 'creuser', 40), 40)).toBeGreaterThan(0);
    expect(poids(v(0.8, 'remblayer', 15), 15)).toBeGreaterThan(poids(v(0.3, 'remblayer', 15), 15));
  });
});

describe('ce que rend la simulation', () => {
  const lues = { canaux: [{ x: 1, y: 1, depuis: 1000 }], fosses: [{ x: 2, y: 1 }], remblais: [{ x: 3, y: 1 }], enCours: [], front: [{ x: 2, y: 1 }] };
  it('les dates deviennent des âges, et l’objet ne change qu’au cran suivant', () => {
    const v = vueDesEaux(lues, 1000);
    expect(v.canaux[0]).toEqual({ x: 1, y: 1, age: 0, clair: 0 });
    expect(vueDesEaux(lues, 1044)).toBe(v);
    expect(vueDesEaux(lues, 1045)).not.toBe(v);
    expect(vueDesEaux(lues, 1000 + 1440 * 30).canaux[0]).toEqual({ x: 1, y: 1, age: 1, clair: 1 });
  });
  it('se lit sans adaptateur de plus dans une vraie partie', () => {
    const vraie: typeof eauxCreusees extends (e: never) => infer R ? R : never = { canaux: [], fosses: [], remblais: [], enCours: [], front: [] };
    expect(vueDesEaux(vraie, 0).canaux).toEqual([]);
  });
  it('une case seulement prévue ne remue pas la terre', () => {
    const v: VueEaux = { ...VIDE, enCours: [{ x: 40, y: 20, part: 0, genre: 'creuser' }] };
    expect(terre(v, 780, 380, 60, 60, 20).every((q) => q === 0)).toBe(true);
    expect(clesEauxCreusees(CARTE, v, 38, 18, 6, 6)).not.toBe('');
  });
});

describe('quand repeindre', () => {
  const cle = (v: VueEaux, x: number, y: number): string => clesEauxCreusees(CARTE, v, x, y, 12, 12);
  it('rien loin de tout ; une case de plus ne change que ses environs', () => {
    expect(cle(VUE, 58, 8)).toBe('');
    const plus = { ...VUE, fosses: [...VUE.fosses, { x: 26, y: 49 }] };
    expect(cle(plus, 20, 40)).not.toBe(cle(VUE, 20, 40));
    expect(cle(plus, 12, 8)).toBe(cle(VUE, 12, 8));
  });
  it('un coup de pelle dans le même quart ne repeint rien', () => {
    expect(cle(vueEaux(CARTE, 0.55), 38, 48)).toBe(cle(vueEaux(CARTE, 0.6), 38, 48));
    expect(cle(vueEaux(CARTE, 0.55), 38, 48)).not.toBe(cle(vueEaux(CARTE, 0.8), 38, 48));
  });
});
