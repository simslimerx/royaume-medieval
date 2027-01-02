import { describe, expect, it } from 'vitest';
import type { Climat } from '../../src/carte/contrat';
import { peindreAplats } from '../../src/rendu/terrain/ancien';
import { borner01, tirer } from '../../src/rendu/terrain/bruit';
import { peindreBrouillard } from '../../src/rendu/terrain/brouillard';
import { tailleDepuisMasque } from '../../src/rendu/terrain/carriere';
import { C, Champs, M, ROCHE, pasDuReseau } from '../../src/rendu/terrain/champs';
import { couverture, peindreSol } from '../../src/rendu/terrain/sol';
import { carteEssai, climatEssai, paysage } from './cartes';

const CARTE = paysage(200);
const PRINTEMPS = climatEssai({ printemps: 1 });
const HIVER = climatEssai({ hiver: 1 }, 1, 1);

type Peintre = typeof peindreSol;
/** Un rectangle de pixels du monde, comme le demande le moteur. */
function bloc(px: number, py: number, l: number, h: number, e: number, climat: Climat, peintre: Peintre = peindreSol): Uint8ClampedArray {
  const m = 3;
  return peintre(new Champs(CARTE, px / e - m, py / e - m, (px + l) / e + m, (py + h) / e + m, pasDuReseau(e)), px, py, l, h, e, climat);
}
/** Écart moyen et maximal entre deux images. */
function ecart(a: Uint8ClampedArray, b: Uint8ClampedArray): { moyen: number; max: number } {
  let [somme, max] = [0, 0];
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i]! - b[i]!);
    somme += d;
    if (d > max) max = d;
  }
  return { moyen: somme / a.length, max };
}

describe('raccords', () => {
  // Endroits où tout se rencontre : rivière, lac, forêts, massif, côte.
  for (const [nom, peintre, echelles] of [['de près', peindreSol, [5.3, 8, 20, 48]], ['de loin', peindreAplats, [1, 2, 3.7, 6]]] as const) {
    for (const e of echelles) {
      it(`${nom}, ${e} px/m : un pixel ne dépend pas du rectangle demandé`, () => {
        for (const [x, y] of [[96, 100], [70, 60], [170, 120]] as const) {
          for (const climat of [PRINTEMPS, climatEssai({ automne: 0.5, hiver: 0.5 }, 0.5, 0.5)]) {
            const [px, py] = [Math.round(x * e), Math.round(y * e)];
            const grand = bloc(px, py, 60, 40, e, climat, peintre);
            const petit = bloc(px + 23, py + 11, 30, 20, e, climat, peintre);
            for (let j = 0; j < 20; j++) {
              for (let i = 0; i < 30 * 4; i++) {
                expect(Math.abs(petit[j * 120 + i]! - grand[(j + 11) * 240 + 92 + i]!)).toBeLessThanOrEqual(1);
              }
            }
          }
        }
      });
    }
  }

  it('la même demande donne la même image', () => {
    expect(bloc(900, 1000, 40, 40, 10, HIVER)).toEqual(bloc(900, 1000, 40, 40, 10, HIVER));
  });
});

describe('saisons', () => {
  it('une petite variation du climat ne fait jamais sauter l’image', () => {
    for (let k = 0; k < 40; k++) {
      const climat = (t: number): Climat => climatEssai({ automne: 1 - t, hiver: t }, t, t);
      const [a, b] = [bloc(700, 760, 40, 40, 8, climat(k / 40)), bloc(700, 760, 40, 40, 8, climat(k / 40 + 0.002))];
      const d = ecart(a, b);
      expect(d.moyen).toBeLessThan(2.5);
      expect(d.max).toBeLessThan(20);
    }
  });

  it('la neige couvre tout, par plaques qui grandissent', () => {
    expect(couverture(0, 0)).toBe(0);
    expect(couverture(1, 1)).toBe(1);
    for (const rang of [0, 0.3, 0.7, 1]) {
      let avant = 0;
      for (let n = 0; n <= 1.0001; n += 0.05) {
        const c = couverture(Math.min(1, n), rang);
        expect(c).toBeGreaterThanOrEqual(avant);
        avant = c;
      }
    }
    expect(couverture(0.5, 0.1)).toBe(1);
    expect(couverture(0.5, 0.9)).toBe(0);
  });

  it('en plein hiver, la prairie est blanche', () => {
    const c = carteEssai(32, 3, () => ({ sol: 'plaine' }));
    const image = peindreSol(new Champs(c, 0, 0, 20, 20, 0.5), 40, 40, 60, 60, 10, HIVER);
    for (let i = 0; i < image.length; i += 4) expect(Math.min(image[i]!, image[i + 1]!, image[i + 2]!)).toBeGreaterThan(130);
  });
});

describe('champs', () => {
  it('les parts de sol font 1 sur la terre ferme, et la berge suit les cases', () => {
    const ch = new Champs(CARTE, 60, 60, 140, 140, 1);
    let [bonnes, total] = [0, 0];
    for (let y = 61.5; y < 139; y++) {
      for (let x = 61.5; x < 139; x++) {
        const d = ch.lire(C.berge, x, y);
        if (d < -0.5) {
          let s = 0;
          for (let m = 0; m <= M.gresRouge; m++) s += ch.lire(m, x, y);
          expect(s).toBeCloseTo(1, 1);
        }
        total++;
        if ((CARTE.eaux[Math.floor(y) * 200 + Math.floor(x)]! > 0) === d > 0) bonnes++;
      }
    }
    expect(bonnes / total).toBeGreaterThan(0.97);
  });

  it('hors de la carte, le bord se prolonge', () => {
    const ch = new Champs(CARTE, -8, -8, 4, 4, 0.5);
    expect([...ch.canaux.flatMap((c) => [...c])].every(Number.isFinite)).toBe(true);
  });

  it('chaque roche garde sa matière', () => {
    const c = carteEssai(40, 1, () => ({ sol: 'montagne', roche: 'gres_rouge', relief: 90 }));
    const ch = new Champs(c, 10, 10, 20, 20, 0.5);
    expect(ch.lire(M.gresRouge, 15, 15)).toBeCloseTo(1, 2);
    expect(ch.lire(ROCHE, 15, 15)).toBe(0);
  });
});

describe('brouillard', () => {
  const masque = (dedans: (x: number, y: number) => boolean) => ({ largeur: 25, hauteur: 25, lignes: Array.from({ length: 25 }, (_, y) => {
    const l: number[] = [];
    for (let x = 0; x <= 25; x++) if ((x < 25 && dedans(x, y)) !== (l.length % 2 === 1)) l.push(x);
    return l;
  }) });
  const o = { echelle: 4, graine: 5 };

  it('opaque sur l’inconnu, absent du connu', () => {
    const m = masque((x) => x < 12);
    const loin = peindreBrouillard(m, 150 * 4, 40 * 4, 40, 40, o)!;
    for (let i = 3; i < loin.length; i += 4) expect(loin[i]).toBe(255);
    expect(peindreBrouillard(m, 20 * 4, 40 * 4, 40, 40, o)).toBeNull();
  });

  it('se raccorde d’un rectangle à l’autre', () => {
    const m = masque((x, y) => Math.hypot(x - 12, y - 12) < 5);
    const grand = peindreBrouillard(m, 500, 330, 80, 60, o)!;
    const petit = peindreBrouillard(m, 520, 345, 30, 30, o)!;
    for (let j = 0; j < 30; j++) for (let i = 0; i < 120; i++) expect(Math.abs(petit[j * 120 + i]! - grand[(j + 15) * 320 + 80 + i]!)).toBeLessThanOrEqual(1);
  });
});

describe('carrière', () => {
  it('le front avance avec le masque et se raccorde', () => {
    const c = carteEssai(60, 1, () => ({ sol: 'montagne', relief: 100 }));
    const m = { largeur: 60, hauteur: 60, lignes: Array.from({ length: 60 }, (_, y) => (y >= 20 && y < 40 ? [20, 40] : [])) };
    const [a, b] = [tailleDepuisMasque(c, m, 18, 18, 10, 10), tailleDepuisMasque(c, m, 24, 22, 12, 12)];
    expect(a.front(30, 30)).toBeGreaterThan(8);
    expect(a.front(15, 30)).toBeLessThan(-3);
    expect(Math.abs(a.front(20, 30))).toBeLessThan(0.6);
    expect(a.front(26.3, 25.1)).toBeCloseTo(b.front(26.3, 25.1), 4);
    expect(a.part(20.2, 30)).toBeCloseTo(1, 5);
  });
});

it('le hasard est bien réparti', () => {
  const cases = new Array<number>(10).fill(0);
  for (let j = 0; j < 100; j++) for (let i = 0; i < 100; i++) cases[Math.floor(tirer(i, j, 3) * 10)]!++;
  for (const n of cases) expect(Math.abs(n - 1000)).toBeLessThan(130);
  expect(borner01(-2) + borner01(3)).toBe(1);
});
