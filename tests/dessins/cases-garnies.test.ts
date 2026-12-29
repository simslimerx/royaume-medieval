import { describe, expect, it } from 'vitest';
import { garnirCase } from '../../src/rendu/chantiers/recoltes';

/** Un canevas qui ne retient que les places : chaque chose rangée dans une case commence par un `translate` au premier niveau. */
function places(ressource: string, part: number, l: number, h: number): { x: number; y: number }[] {
  const res: { x: number; y: number }[] = [];
  let niveau = 0;
  const rien = (): unknown => new Proxy({}, { get: () => () => undefined });
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (o, k) => k === 'save' ? () => void niveau++ : k === 'restore' ? () => void niveau-- : k === 'translate' ? (x: number, y: number) => { if (niveau === 1) res.push({ x, y }); } : k in o ? o[k as string] : k === 'getTransform' ? () => ({ a: 60, b: 0, c: 0, d: 60, e: 0, f: 0 }) : /^create|^measure/.test(String(k)) ? rien : () => undefined,
    set: (o, k, v) => { o[k as string] = v; return true; },
  });
  garnirCase(ctx as unknown as CanvasRenderingContext2D, ressource, part, l, h, 7);
  return res;
}
describe('sacs, paniers et pots dans une case', () => {
  // La case d'une aire de dépôt, puis celle d'un casier.
  for (const [l, h] of [[0.88, 1.24], [0.83, 0.78]] as const) it.each(['farine', 'legumes', 'poisson', 'poterie', 'fer', 'pain'])(`%s, dans ${l} sur ${h} m : bord à bord quand elle est pleine, et couverte à moitié quand elle l’est à moitié`, (r) => {
    const pleine = places(r, 1, l, h);
    const [xs, ys] = [pleine.map((p) => p.x), pleine.map((p) => p.y)];
    // Le premier et le dernier touchent les bords, à un demi-récipient près.
    for (const [v, t] of [[xs, l], [ys, h]] as const) {
      expect(Math.min(...v)).toBeLessThan(-t / 2 + 0.21);
      expect(Math.max(...v)).toBeGreaterThan(t / 2 - 0.21);
    }
    const moitie = places(r, 0.5, l, h);
    expect(moitie.length / pleine.length).toBeCloseTo(0.5, 0.7);
    // Le fond d'abord, sur toute la largeur ; rien devant.
    expect(Math.max(...moitie.map((p) => p.y))).toBeLessThan(0.15);
    expect(Math.max(...moitie.map((p) => p.x)) - Math.min(...moitie.map((p) => p.x))).toBeGreaterThan(l * 0.5);
    // Presque vide : étalé au fond, pas dans un coin.
    const peu = places(r, 0.125, l, h);
    expect(Math.abs(peu.reduce((n, p) => n + p.x, 0) / peu.length)).toBeLessThan(0.05);
    expect(places(r, 0, l, h)).toEqual([]);
  });
});
