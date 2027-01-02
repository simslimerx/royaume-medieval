import { describe, expect, it } from 'vitest';
import { genererCarte, guesDe, guesOuverts } from '../../src/carte';
import { climatPour } from '../../src/carte/saisons';
import type { Climat } from '../../src/carte/contrat';
import { GEL_PORTEUR } from '../../src/simulation/donnees/travaux';
import { C, Champs } from '../../src/rendu/terrain/champs';
import { crueDe, empriseGue, lireLit, peindreFond } from '../../src/rendu/terrain/gue';
import { glaceEn } from '../../src/rendu/terrain/sol';
import { climatEssai } from './cartes';

const CARTE = genererCarte(3, 'moyenne');
const GUES = guesDe(CARTE);
const G = GUES[0]!;
const ETE = climatEssai({ ete: 1 });
const HIVER = climatEssai({ hiver: 1 }, 1, 1);

/** Rectangle de pixels du monde autour d'un gué. */
function fond(px: number, py: number, l: number, h: number, e: number, climat: Climat, g = G): Uint8ClampedArray {
  const vu = { x0: px / e, y0: py / e, x1: (px + l) / e, y1: (py + h) / e };
  return peindreFond(lireLit(CARTE, g, vu, { echelle: e, climat }), px, py, l, h, e, climat);
}
/** Opacité et clarté au milieu du passage. */
function milieu(climat: Climat, g = G): { r: number; a: number } {
  const e = 20;
  const im = fond(Math.round(g.x * e) - 10, Math.round(g.y * e) - 10, 20, 20, e, climat, g);
  let [r, a] = [0, 0];
  for (let i = 0; i < im.length; i += 4) {
    r += im[i]! / 400;
    a += im[i + 3]! / 400;
  }
  return { r, a };
}

describe('gués', () => {
  it('se raccordent d’un bloc à l’autre', () => {
    for (const e of [8, 20, 48]) {
      for (const climat of [ETE, climatEssai({ automne: 0.4, hiver: 0.6 }, 0.5, 0.5)]) {
        const [px, py] = [Math.round((G.x - 4) * e), Math.round((G.y - 2) * e)];
        const grand = fond(px, py, 80, 60, e, climat);
        const petit = fond(px + 31, py + 17, 30, 25, e, climat);
        for (let j = 0; j < 25; j++) for (let i = 0; i < 120; i++) {
          expect(Math.abs(petit[j * 120 + i]! - grand[(j + 17) * 320 + 124 + i]!)).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('ne débordent pas de leur emprise, et couvrent le passage d’une tête à l’autre', () => {
    for (const g of GUES) {
      const b = empriseGue(g);
      const e = 8;
      const [px, py] = [Math.floor(b.x0 * e) - 8, Math.floor(b.y0 * e) - 8];
      const [l, h] = [Math.ceil((b.x1 - b.x0) * e) + 16, Math.ceil((b.y1 - b.y0) * e) + 16];
      const im = fond(px, py, l, h, e, ETE, g);
      const a = (x: number, y: number): number => im[((Math.floor(y * e) - py) * l + Math.floor(x * e) - px) * 4 + 3]!;
      for (let i = 0; i < l; i++) expect(im[i * 4 + 3]! + im[((h - 1) * l + i) * 4 + 3]!).toBe(0);
      for (let j = 0; j < h; j++) expect(im[j * l * 4 + 3]! + im[(j * l + l - 1) * 4 + 3]!).toBe(0);
      for (let t = 0.1; t <= 0.9; t += 0.05) expect(a(g.a.x + (g.b.x - g.a.x) * t, g.a.y + (g.b.y - g.a.y) * t)).toBeGreaterThan(150);
    }
  });

  it('le haut-fond est clair l’été, noyé au dégel, caché sous la glace', () => {
    const ete = milieu(ETE);
    expect(ete.a).toBeGreaterThan(220);
    expect(ete.r).toBeGreaterThan(140);
    expect(milieu(climatEssai({ printemps: 1 }, 0, 0.3)).a).toBeLessThan(ete.a * 0.6);
    expect(milieu(HIVER).a).toBeLessThan(ete.a * 0.2);
  });

  it('suivent l’année sans saut, et l’eau est retombée dès que le gué rouvre', () => {
    let avant = milieu(climatPour(37)).a;
    let vus = 0;
    // Le chenal de la rivière se referme vite, juste avant que la glace porte : on regarde tous les quarts d'heure.
    for (let jour = 37; jour < 52; jour += 0.01) {
      const climat = climatPour(jour);
      if (guesOuverts(climat) && climat.saison === 'printemps') expect(crueDe(climat)).toBe(0);
      // Hors du gel, seules les couleurs de saison bougent, déjà continues : l'opacité est constante.
      if (climat.gel === 0) continue;
      const { a } = milieu(climat);
      expect(Math.abs(a - avant)).toBeLessThan(45);
      avant = a;
      vus++;
    }
    expect(vus).toBeGreaterThan(100);
  });

  it('dès que la glace porte, il ne reste plus d’eau libre sur la rivière', () => {
    for (const g of GUES) {
      const ch = new Champs(CARTE, g.x - 20, g.y - 20, g.x + 20, g.y + 20, 0.5);
      let pire = 1;
      for (let y = -20; y <= 20; y += 0.25) for (let x = -20; x <= 20; x += 0.25) {
        if (ch.lire(C.berge, g.x + x, g.y + y) < 0.2) continue;
        pire = Math.min(pire, glaceEn(ch, g.x + x, g.y + y, GEL_PORTEUR));
      }
      expect(pire).toBeGreaterThan(0.8);
    }
  });
});
