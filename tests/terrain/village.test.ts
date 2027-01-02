import { expect, it } from 'vitest';
import { constructible, genererCarte } from '../../src/carte';
import { fabriquerPays } from '../../src/apercu/pays';
import { batiments } from '../../src/apercu/plans-village';
import { creerVillage } from '../../src/apercu/village';
import { SOLS, MURS, TOITS } from '../../src/donnees/materiaux';
import { MEUBLES } from '../../src/donnees/meubles';
import { OUVERTURES } from '../../src/donnees/ouvertures';
import { estConvexe } from '../../src/modele/plan';

it('les quinze plans n’emploient que des fiches du jeu', () => {
  const plans = batiments();
  expect(plans).toHaveLength(15);
  for (const p of plans) {
    expect(Object.hasOwn(TOITS, p.maison.toit), p.maison.toit).toBe(true);
    for (const q of p.maison.pieces) {
      expect(estConvexe(q.contour)).toBe(true);
      expect(Object.hasOwn(SOLS, q.sol), q.sol).toBe(true);
      expect(Object.hasOwn(MURS, q.mur), q.mur).toBe(true);
    }
    for (const m of p.meubles) expect(Object.hasOwn(MEUBLES, m.type), m.type).toBe(true);
    for (const o of p.maison.ouvertures) if (o.style) expect(Object.hasOwn(OUVERTURES, o.style), o.style).toBe(true);
  }
});

it('le village tient sur chaque petite carte, au sec, sans chevauchement, toujours le même', () => {
  for (const graine of [1, 2, 3, 4, 5, 6]) {
    const c = genererCarte(graine, 'petite');
    const v = creerVillage(c);
    expect(v.maisons, `graine ${graine}`).toHaveLength(15);
    for (const [i, m] of v.maisons.entries()) {
      expect(constructible(c, m.centre.x, m.centre.y)).toBe(true);
      for (const n of v.maisons.slice(i + 1)) expect(Math.hypot(m.centre.x - n.centre.x, m.centre.y - n.centre.y)).toBeGreaterThan(m.rayon + n.rayon);
    }
    expect(creerVillage(c)).toEqual(v);
  }
});

it('la route d’exemple relie le village à la rivière quand il y en a une', () => {
  const ponts = [1, 2, 3, 4, 5, 6].map((g) => fabriquerPays(g, 'petite').route?.pont ?? null);
  expect(ponts.filter(Boolean).length).toBeGreaterThan(2);
});
