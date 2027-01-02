import { describe, expect, it } from 'vitest';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { type ZoneCommune, avancerCommun, bilanDesCommuns, deService, enPanne, lieuxCommuns, prixDuCommun, revenuEnPanne, tracerZone } from '../../src/simulation/communs';
import { estimeParJour } from '../../src/simulation/estime';
import { avec, brancher, ok, rect } from './joueur';

const zone = tracerZone('z1', rect(10, 10, 6, 5)) as ZoneCommune;
const lieux = [{ id: 'four', type: 'four_pain', x: 12.4, y: 11.2 }, { id: 'puits', type: 'puits', x: 15.9, y: 14.9 }, { id: 'loin', type: 'fumoir', x: 30, y: 30 }, { id: 'lit', type: 'lit_bois', x: 12, y: 12 }];

describe('la zone que l’on trace', () => {
  it('des cases entières, une fois chacune ; ni trop petite, ni trop grande', () => {
    expect(zone.cases).toHaveLength(30);
    expect((tracerZone('z', [...rect(0, 0, 2, 2), { x: 0.7, y: 0.2 }]) as ZoneCommune).cases).toHaveLength(4);
    expect(tracerZone('z', rect(0, 0, 3, 1))).toHaveProperty('raison');
    expect(tracerZone('z', rect(0, 0, 30, 20))).toHaveProperty('raison');
  });
  it('tout ce qui se partage dedans est à tous ; un lit reste à soi, un fumoir plus loin aussi', () => {
    expect(lieuxCommuns(lieux, [zone]).map((x) => x.id)).toEqual(['four', 'puits']);
    expect(lieuxCommuns(lieux, [])).toEqual([]);
  });
  it('un objet déclaré commun à la main le reste, comme avant', () => {
    brancher();
    const { e: e0, d } = avec();
    let e = ok(S.activerCultures(e0)).etat;
    e = ok(M.poserExterieur(e, { type: 'puits', point: { x: d.x + 9, y: d.y + 9 } })).etat;
    const p = e.exterieurs.find((x) => x.type === 'puits')!;
    e = ok(S.declarerCommun(e, p.id)).etat;
    expect(S.estCommun(e, p.id)).toBe(true);
    expect(lieuxCommuns(e.exterieurs, [], e.simulation!.cuisine!.communs)).toEqual([p]);
    expect(lieuxCommuns(lieux, [zone], ['loin']).map((x) => x.id)).toEqual(['four', 'puits', 'loin']);
  });
});

describe('s’en servir et l’entretenir', () => {
  it('gratuit avant la noblesse, les banalités ensuite', () => {
    expect([1, 2, 3, 4, 5, 6].map((r) => prixDuCommun(r, { banalites: 10 }))).toEqual([0, 0, 0, 0, 10, 10]);
  });
  it('à tour de rôle, chacun son tour, dans le même ordre', () => {
    const f = ['c', 'a', 'b', 'a'];
    expect(Array.from({ length: 5 }, (_, i) => deService(f, i * 6 + 1))).toEqual(['a', 'b', 'c', 'a', 'b']);
    expect(deService(f, 0)).toBe(deService([...f].reverse(), 5.9));
    expect(deService([], 3)).toBeNull();
  });
  it('sans soin, il tombe en panne au bout d’un an ; entretenu, il se remet en une semaine', () => {
    expect(enPanne(avancerCommun(1, false, 47))).toBe(false);
    expect(enPanne(avancerCommun(1, false, 48))).toBe(true);
    expect(avancerCommun(0, true, 8)).toBe(1);
  });
  it('en panne : les familles gagnent un peu moins, et l’estime baisse doucement', () => {
    expect(revenuEnPanne(0)).toBe(1);
    expect(revenuEnPanne(1)).toBeCloseTo(0.94);
    expect(revenuEnPanne(50)).toBeCloseTo(0.8);
    expect(bilanDesCommuns([1, 0.5, 0], 2, {})).toEqual({ gratuits: 2, pannes: 1 });
    expect(bilanDesCommuns([1, 0.5, 0], 5, { banalites: 10 })).toEqual({ gratuits: 0, pannes: 1 });
    expect(estimeParJour({ poids: 25, ...bilanDesCommuns([1, 1, 1], 2, {}) })).toBeGreaterThan(0);
    expect(estimeParJour({ poids: 25, ...bilanDesCommuns([0], 2, {}) })).toBeLessThan(0);
  });
});
