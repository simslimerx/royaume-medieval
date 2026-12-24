import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vec } from '../../src/rendu/contrat';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
/** Met la carte à cette échelle (px par mètre), autour du milieu du terrain ; de très loin, comme dans un grand pays. */
const zoomer = (t: Tel, echelle: number): void => {
  Object.assign(t.s.camera.vue, { cx: 10, cy: 10, echelle });
};
/** Un muret de (5, 8) à (15, 8). */
const avecMuret = (): Tel => {
  const t = telephone();
  t.s.hauteur = 'muret';
  t.murs([[5, 8], [15, 8]]);
  t.s.prendre(null);
  return t;
};
const premierPoint = (t: Tel, x: number, y: number): Vec => {
  t.s.trace.recommencer(t.s.main);
  t.toucher(x, y);
  return t.s.trace.chaine.points[0]!;
};

describe('l’aimant d’un tracé dépend du zoom', () => {
  const outils: [string, (t: Tel) => void][] = [
    ['mur', (t) => { t.s.hauteur = null; t.s.prendreMur(); }],
    ['muret', (t) => { t.s.hauteur = 'muret'; t.s.prendreMur(); }],
    ['poteaux', (t) => { t.s.hauteur = 'poteaux'; t.s.prendreMur(); }],
    ['clôture', (t) => { t.s.changerOutil('jardin'); t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 }); }],
    ['sol', (t) => t.s.prendreSol('gravier')],
  ];
  it.each(outils)('de loin, un tracé (%s) à 50 cm d’un muret ne s’y colle pas, ni à son bout', (_nom, prendre) => {
    const t = avecMuret();
    prendre(t);
    zoomer(t, 10);
    for (const [x, y] of [[10, 8.5], [7, 7.5], [5, 8.5], [15, 8.5]] as const) expect(premierPoint(t, x, y), `${x}, ${y}`).toMatchObject({ x, y });
    // Dessus, il s'accroche encore.
    if (t.s.main?.genre !== 'sol') expect(premierPoint(t, 10, 8.2).y).toBeCloseTo(8);
  });
  it('de près, le doigt garde ses vingt pixels', () => {
    const t = avecMuret();
    t.s.prendreMur();
    zoomer(t, 70);
    expect(premierPoint(t, 10.1, 8 + 18 / 70).y).toBeCloseTo(8);
  });
  it('de loin, on ferme encore une maison d’un doigt approximatif, et un trait de deux mètres n’est pas pris pour « Terminer »', () => {
    const t = telephone();
    t.s.prendreMur();
    zoomer(t, 10);
    for (const [x, y] of [[7, 7], [13, 7], [13, 12], [7, 12], [7.6, 7.7]] as const) t.toucher(x, y);
    expect(t.s.partie.etat.maisons).toHaveLength(1);
    const u = telephone();
    u.s.prendreMur();
    zoomer(u, 10);
    u.toucher(7, 7);
    u.toucher(8.2, 7);
    expect(u.s.trace.coins).toBe(2);
  });
});
