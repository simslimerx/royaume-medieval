import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fabriquer, solBrillant } from '../../src/jeu/moteur/atelier';
import { clePlan, poseMaison } from '../../src/jeu/moteur/sujets';
import { type GenreMur, type PlanMurs, SANS_SOL } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';

/** Un canevas qui accepte tout : on vérifie que l'image se fabrique, pas ce qu'elle montre. */
const contexte = (l: number, h: number): unknown => {
  const o: Record<string, unknown> = {
    canvas: { width: l, height: h },
    getTransform: () => ({ a: 32, b: 0, c: 0, d: 32, e: 0, f: 0, inverse: () => ({ a: 1 / 32, b: 0, c: 0, d: 1 / 32, e: 0, f: 0 }) }),
    getImageData: (_x: number, _y: number, w: number, k: number) => ({ data: new Uint8ClampedArray(w * k * 4) }),
    createImageData: (w: number, k: number) => ({ data: new Uint8ClampedArray(w * k * 4) }),
  };
  return new Proxy(o, { get: (q, cle: string) => (cle in q ? q[cle] : /Gradient|Pattern/.test(cle) ? () => ({ addColorStop() {}, setTransform() {} }) : () => undefined), set: (q, cle: string, v) => ((q[cle] = v), true) });
};
beforeEach(() => {
  vi.stubGlobal('OffscreenCanvas', class { constructor(public width: number, public height: number) {} getContext(): unknown { return contexte(this.width, this.height); } });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });
});
afterEach(() => vi.unstubAllGlobals());

/** Une pièce, ou une pièce et sa galerie : `murs` = [coin, coin, genre]. */
function bati(coins: [number, number][], murs: [number, number, GenreMur?][]): PlanMurs {
  let n = 0;
  const id = (g: string): string => `${g}-${++n}`;
  return accorder({
    id: 'm', x: 0, y: 0, angle: 0, graine: 5, toit: 'chaume', pieces: [], ouvertures: [], salles: [],
    coins: coins.map(([x, y], i) => ({ id: `c${i}`, x, y })), murs: murs.map(([a, b, genre], i) => ({ id: `m${i}`, a: `c${a}`, b: `c${b}`, materiau: 'bois', ...(genre && { genre }) })),
  }, id, null, SANS_SOL);
}
const HALLE = bati([[0, 0], [6, 0], [6, 4], [0, 4]], [[0, 1, 'poteaux'], [1, 2, 'poteaux'], [2, 3, 'poteaux'], [3, 0, 'poteaux']]);
const GALERIE = bati([[0, 0], [6, 0], [6, 4], [0, 4], [6, 6], [0, 6]], [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4, 'poteaux'], [4, 5, 'poteaux'], [5, 3, 'poteaux']]);

describe('halles et galeries, sans sol', () => {
  it('un sol vide ne luit pas', () => expect(solBrillant(SANS_SOL)).toBe(false));

  it.each([['une halle', HALLE], ['une maison et sa galerie', GALERIE]] as const)('%s se fabrique, toit fermé ou ouvert, de jour et de nuit', (_, plan) => {
    expect(plan.pieces.some((p) => p.sol === SANS_SOL)).toBe(true);
    const pose = poseMaison(plan, plan.pieces.map(() => 0));
    const { fiche, images } = fabriquer({ type: 'fiche', cle: pose.cle, sujet: pose.sujet, palier: 32, variantes: ['jour', 'nuit'], deja: [] });
    expect(new Set(fiche!.parties.map((p) => p.couche))).toEqual(new Set(['plancher', 'mur', 'toit']));
    expect(images.length).toBeGreaterThan(0);
  });

  it('changer un mur en poteaux, ou bouger un coin, change l’image de la maison', () => {
    const cles = [GALERIE, { ...GALERIE, murs: GALERIE.murs.map((m) => (m.id === 'm0' ? { ...m, genre: 'muret' as const } : m)) }, { ...GALERIE, coins: GALERIE.coins.map((c) => (c.id === 'c4' ? { ...c, y: 7 } : c)) }].map((p) => clePlan(p).cle);
    expect(new Set(cles).size).toBe(3);
  });
});
