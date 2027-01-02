import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ObjetScene, Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerTrace } from '../src/rendu/exterieur';

/** Les cailloux d'une route de gravier, relevés au moment où elle les peint. */
let cailloux: Vec[] = [];
beforeEach(() => {
  cailloux = [];
  const toile = { getContext: () => ctx() };
  vi.stubGlobal('document', { createElement: () => toile });
  vi.stubGlobal('OffscreenCanvas', class { getContext(): unknown { return ctx(); } });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class {
    constructor() {
      return new Proxy(this, { get: (_o, cle) => (cle === 'ellipse' ? (x: number, y: number) => cailloux.push({ x, y }) : () => undefined) });
    }
  });
});
afterEach(() => vi.unstubAllGlobals());

const ctx = (): CanvasRenderingContext2D => new Proxy({ canvas: { width: 480, height: 480 }, createImageData: (l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }), getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }), getTransform: () => ({ a: 32, b: 0, c: 0, d: 32, e: 0, f: 0, inverse: () => ({ a: 1 / 32, b: 0, c: 0, d: 1 / 32, e: 0, f: 0 }) }) } as Record<string, unknown>, {
  get: (o, cle: string) => (cle in o ? o[cle] : /Gradient|Pattern/.test(cle) ? () => ({ addColorStop() {}, setTransform() {} }) : () => undefined),
  set: (o, cle: string, v) => ((o[cle] = v), true),
}) as unknown as CanvasRenderingContext2D;
const releve = (objets: ObjetScene[]): string[] => {
  cailloux = [];
  for (const o of objets) o.dessiner(ctx(), envPourHeure(13, { pxParM: 32 }));
  return cailloux.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`);
};
const RUES: Record<string, { trace: Vec[]; ferme?: boolean }> = {
  droite: { trace: [{ x: 0, y: 0 }, { x: 100, y: 0 }] },
  sinueuse: { trace: [{ x: 0, y: 0 }, { x: 30, y: 9 }, { x: 60, y: -6 }, { x: 95, y: 4 }] },
  'en anneau': { trace: [{ x: 0, y: 0 }, { x: 24, y: 0 }, { x: 24, y: 24 }, { x: 0, y: 24 }], ferme: true },
};

describe('route de gravier par tronçons', () => {
  it.each(Object.entries(RUES))('rue %s : chaque tronçon a les cailloux de la rue entière, et seulement les siens', (_nom, { trace, ferme }) => {
    const options = { graine: 5, modele: 0, ferme };
    const entiere = releve(creerTrace('route_gravier', trace, options));
    const connus = new Set(entiere);
    expect(entiere.length).toBeGreaterThan(5000);
    const vus = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const siens = releve(creerTrace('route_gravier', trace, { ...options, portion: { debut: i / 10, fin: (i + 1) / 10 } }));
      expect(siens.length).toBeLessThan(entiere.length * 0.2);
      for (const c of siens) {
        expect(connus.has(c)).toBe(true);
        vus.add(c);
      }
    }
    expect(vus.size).toBe(connus.size);
  });
});
